# WarungCall

A voice AI hotline for Indonesian warungs and small food stalls. Customers call a phone number, order in Indonesian or English, and the agent confirms the menu items, quantities, name, and pickup time, then records the order for the stall owner.

Built for the Twilio Voice AI Hackathon (Track 1: The Voice AI Agent) with Twilio Conversation Relay.

## Why

Millions of Indonesian warungs run on phone calls and WhatsApp. They have no ordering system, no app, and no staff to answer during the lunch rush. WarungCall answers every call, takes the order politely in the caller's language, and never puts anyone on hold.

## How it works

1. Caller dials the Twilio number.
2. Twilio Conversation Relay streams speech to the server over WebSocket and speaks the agent's replies.
3. The agent greets, takes the order item by item, reads it back for confirmation, and asks for a name and pickup time.
4. Confirmed orders are stored and listed for the owner.

## Run

```bash
npm install
cp .env.example .env   # add your Twilio and LLM keys
npm start
```

Point your Twilio number's voice webhook at `POST /voice`.

## License

MIT
