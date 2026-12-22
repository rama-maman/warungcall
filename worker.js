// WarungCall on Cloudflare Workers: voice ordering via Twilio Conversation Relay.
const MENU = [
  { name: "nasi ayam geprek", price: 15000, keys: ["geprek", "ayam"] },
  { name: "nasi telur balado", price: 12000, keys: ["balado", "telur"] },
  { name: "mie goreng", price: 13000, keys: ["mie", "noodle"] },
  { name: "es teh manis", price: 5000, keys: ["teh", "tea"] },
  { name: "es jeruk", price: 6000, keys: ["jeruk", "orange"] },
  { name: "kerupuk", price: 2000, keys: ["kerupuk", "cracker"] },
];
const orders = [];
const rp = (n) => "Rp" + n.toLocaleString("id-ID");
const NUM = { satu:1, dua:2, tiga:3, empat:4, lima:5, one:1, two:2, three:3, four:4, five:5 };

function handle(session, text) {
  const t = text.toLowerCase();
  if (session.stage === "ordering") {
    const found = MENU.filter((m) => m.keys.some((k) => t.includes(k)));
    if (found.length) {
      for (const item of found) {
        let qty = 1;
        const digit = t.match(/(\d+)/);
        if (digit) qty = parseInt(digit[1], 10);
        for (const [w, n] of Object.entries(NUM)) if (t.includes(w)) qty = n;
        session.items.push({ name: item.name, price: item.price, qty });
      }
      const list = session.items.map((i) => `${i.qty} ${i.name}`).join(", ");
      return `Baik, dicatat: ${list}. Ada tambahan lain, atau sudah cukup? Anything else?`;
    }
    if (/cukup|sudah|itu saja|that's all|that is all|done|no thanks/.test(t) && session.items.length) {
      session.stage = "name";
      const total = session.items.reduce((s, i) => s + i.price * i.qty, 0);
      return `Totalnya ${rp(total)}. Atas nama siapa pesanannya? What name is the order under?`;
    }
    return "Menu hari ini ada nasi ayam geprek, nasi telur balado, mie goreng, es teh manis, es jeruk, dan kerupuk. Mau pesan yang mana?";
  }
  if (session.stage === "name") {
    session.name = text.trim();
    session.stage = "pickup";
    return `Terima kasih, ${session.name}. Mau diambil jam berapa? What time will you pick it up?`;
  }
  if (session.stage === "pickup") {
    session.pickup = text.trim();
    session.stage = "done";
    const total = session.items.reduce((s, i) => s + i.price * i.qty, 0);
    orders.push({ ...session, total, at: new Date().toISOString() });
    return `Pesanan atas nama ${session.name} siap diambil ${session.pickup}, total ${rp(total)}. Terima kasih sudah menelepon Warung Berkah. Thank you, see you soon.`;
  }
  return "Terima kasih, sampai jumpa.";
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/voice" && request.method === "POST") {
      const host = url.host;
      return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n  <Connect>\n    <ConversationRelay url="wss://${host}/relay" welcomeGreeting="Halo, selamat datang di Warung Berkah. Mau pesan apa hari ini? You can also order in English." />\n  </Connect>\n</Response>`, { headers: { "content-type": "text/xml" } });
    }
    if (url.pathname === "/orders") return Response.json(orders);
    if (url.pathname === "/relay") {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Expected websocket", { status: 426 });
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      const session = { items: [], stage: "ordering", name: null, pickup: null };
      server.addEventListener("message", (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }
        if (msg.type === "prompt" && msg.voicePrompt) {
          const reply = handle(session, msg.voicePrompt);
          server.send(JSON.stringify({ type: "text", token: reply, last: true }));
          if (session.stage === "done") server.send(JSON.stringify({ type: "end" }));
        }
      });
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response("WarungCall is running. Call the Twilio number to order.");
  },
};
