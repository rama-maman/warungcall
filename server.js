// WarungCall: voice AI ordering hotline for Indonesian warungs.
// Twilio Conversation Relay connects over WebSocket; we receive transcribed
// caller speech as JSON messages and reply with text for Twilio to speak.

const express = require("express");
const http = require("http");
const { WebSocketServer } = require("ws");

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const MENU = [
  { name: "nasi ayam geprek", price: 15000 },
  { name: "nasi telur balado", price: 12000 },
  { name: "mie goreng", price: 13000 },
  { name: "es teh manis", price: 5000 },
  { name: "es jeruk", price: 6000 },
  { name: "kerupuk", price: 2000 },
];

const orders = [];

// Twilio voice webhook: hand the call to Conversation Relay.
app.post("/voice", (req, res) => {
  const host = req.headers.host;
  res.type("text/xml").send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="wss://${host}/relay" welcomeGreeting="Halo, selamat datang di Warung Berkah. Mau pesan apa hari ini? You can also order in English." />
  </Connect>
</Response>`);
});

// Owner view: today's confirmed orders.
app.get("/orders", (req, res) => res.json(orders));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/relay" });

function formatRupiah(n) {
  return "Rp" + n.toLocaleString("id-ID");
}

function newSession() {
  return { items: [], stage: "ordering", name: null, pickup: null };
}

function handleUtterance(session, text) {
  const t = text.toLowerCase();

  if (session.stage === "ordering") {
    const found = MENU.filter((m) => t.includes(m.name.split(" ").slice(-1)[0]) || t.includes(m.name));
    if (found.length) {
      for (const item of found) {
        const qtyMatch = t.match(/(\d+)\s*(?:porsi|bungkus|gelas)?\s*(?:nasi|mie|es|kerupuk)/);
        const qty = qtyMatch ? parseInt(qtyMatch[1], 10) : 1;
        session.items.push({ ...item, qty });
      }
      const list = session.items.map((i) => `${i.qty} ${i.name}`).join(", ");
      return `Baik, dicatat: ${list}. Ada tambahan lain, atau sudah cukup?`;
    }
    if (/cukup|sudah|itu saja|that's all|done/.test(t) && session.items.length) {
      session.stage = "name";
      const total = session.items.reduce((s, i) => s + i.price * i.qty, 0);
      return `Totalnya ${formatRupiah(total)}. Atas nama siapa pesanannya?`;
    }
    return "Menu hari ini ada nasi ayam geprek, nasi telur balado, mie goreng, es teh manis, dan es jeruk. Mau pesan yang mana?";
  }

  if (session.stage === "name") {
    session.name = text.trim();
    session.stage = "pickup";
    return `Terima kasih, ${session.name}. Mau diambil jam berapa?`;
  }

  if (session.stage === "pickup") {
    session.pickup = text.trim();
    session.stage = "done";
    const total = session.items.reduce((s, i) => s + i.price * i.qty, 0);
    orders.push({ ...session, total, at: new Date().toISOString() });
    return `Pesanan atas nama ${session.name} siap diambil ${session.pickup}, total ${formatRupiah(total)}. Sampai jumpa, terima kasih sudah menelepon Warung Berkah.`;
  }

  return "Terima kasih, sampai jumpa.";
}

wss.on("connection", (ws) => {
  const session = newSession();
  ws.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === "prompt" && msg.voicePrompt) {
      const reply = handleUtterance(session, msg.voicePrompt);
      ws.send(JSON.stringify({ type: "text", token: reply, last: true }));
      if (session.stage === "done") {
        ws.send(JSON.stringify({ type: "end" }));
      }
    }
  });
});

const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`WarungCall listening on ${port}`));
