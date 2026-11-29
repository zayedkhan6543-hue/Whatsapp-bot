// WhatsApp Cloud API chatbot — zero dependencies (Node 18+)
// Env vars:
//   VERIFY_TOKEN     any secret word you also type into Meta's "Verify token" field
//   WHATSAPP_TOKEN   access token from Meta (WhatsApp > API Setup / a System User token)
//   PHONE_NUMBER_ID  from Meta (test number: 1433477359857019)
//   N8N_WEBHOOK_URL  optional: n8n Webhook node Production URL; every incoming Meta payload is forwarded there
//   APP_SECRET       optional: App settings > Basic > App secret (verifies requests really come from Meta)
//   PORT             set automatically by Render/Railway

const http = require("http");
const crypto = require("crypto");

const { VERIFY_TOKEN, WHATSAPP_TOKEN, PHONE_NUMBER_ID, APP_SECRET } = process.env;
const PORT = process.env.PORT || 3000;
const GRAPH = "https://graph.facebook.com/v25.0";

// ---------- Bot replies: edit these ----------
const MENU =
  "👋 Hi! I'm the chat bot test assistant.\n\n" +
  "Reply with a number:\n" +
  "1️⃣ Opening hours\n" +
  "2️⃣ Location\n" +
  "3️⃣ Talk to a human\n\n" +
  "Type *menu* anytime to see this again.";

const ANSWERS = {
  "1": "🕘 We're open Mon–Sat, 9 AM – 6 PM.",
  "2": "📍 Our address: (add your address here).",
  "3": "🙋 Thanks! A team member will reply to you shortly.",
};

function replyFor(text) {
  const t = (text || "").trim().toLowerCase();
  if (ANSWERS[t]) return ANSWERS[t];
  if (["hi", "hello", "hey", "menu", "start", "help"].includes(t)) return MENU;
  return "Sorry, I didn't get that.\n\n" + MENU;
}
// ---------------------------------------------

const PRIVACY_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Privacy Policy – Tech Colosseum WhatsApp Assistant</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6;color:#222}h1{font-size:1.6rem}h2{font-size:1.15rem;margin-top:1.6em}</style>
</head><body>
<h1>Privacy Policy</h1>
<p><em>Last updated: November 29, 2026</em></p>
<p>This policy explains how Tech Colosseum ("we", "us") handles information when you chat with our WhatsApp assistant.</p>
<h2>Information we receive</h2>
<p>When you message us on WhatsApp, we receive your WhatsApp phone number, your WhatsApp profile name, and the content of the messages you send to us.</p>
<h2>How we use it</h2>
<p>We use this information only to read and reply to your messages and to provide the information or service you ask for. We do not sell your information or use it for advertising.</p>
<h2>Sharing</h2>
<p>Messages are delivered through the WhatsApp Business Platform provided by Meta Platforms, Inc., and are processed on our hosting provider's servers. We do not share your information with anyone else except where required by law.</p>
<h2>Retention</h2>
<p>We keep messages only as long as needed to respond to you and to operate the service, after which they are deleted.</p>
<h2>Your choices</h2>
<p>You can stop messaging us at any time, and you can ask us to delete your information by sending "delete my data" to this WhatsApp number.</p>
<h2>Contact</h2>
<p>For questions about this policy, message us on the same WhatsApp number you used to chat with our assistant.</p>
</body></html>`;

async function sendText(to, body) {
  const res = await fetch(`${GRAPH}/${PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body } }),
  });
  if (!res.ok) console.error("Send failed:", res.status, await res.text());
}

async function markRead(messageId) {
  await fetch(`${GRAPH}/${PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId }),
  }).catch(() => {});
}

function validSignature(raw, header) {
  if (!APP_SECRET) return true; // skip check if not configured
  if (!header) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", APP_SECRET).update(raw).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(header);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  // Privacy policy (required by Meta to switch the app to Live)
  if (url.pathname === "/privacy" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(PRIVACY_HTML);
  }

  // Health check
  if (url.pathname === "/" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("WhatsApp bot is running");
  }

  if (url.pathname !== "/webhook") {
    res.writeHead(404);
    return res.end();
  }

  // Meta's verification handshake
  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    if (mode === "subscribe" && token && token === VERIFY_TOKEN) {
      res.writeHead(200, { "Content-Type": "text/plain" });
      return res.end(challenge);
    }
    res.writeHead(403);
    return res.end();
  }

  // Incoming messages
  if (req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", async () => {
      const raw = Buffer.concat(chunks);
      if (!validSignature(raw, req.headers["x-hub-signature-256"])) {
        res.writeHead(401);
        return res.end();
      }
      res.writeHead(200);
      res.end(); // acknowledge fast so Meta doesn't retry

      // Forward the original Meta payload to n8n (optional)
      if (process.env.N8N_WEBHOOK_URL) {
        fetch(process.env.N8N_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: raw,
        }).catch((e) => console.error("n8n forward failed:", e.message));
      }

      try {
        const body = JSON.parse(raw.toString("utf8"));
        for (const entry of body.entry || []) {
          for (const change of entry.changes || []) {
            for (const msg of change.value?.messages || []) {
              const text =
                msg.text?.body ??
                msg.interactive?.button_reply?.title ??
                msg.interactive?.list_reply?.title ??
                msg.button?.text ??
                "";
              console.log(`From ${msg.from}: ${text || `[${msg.type}]`}`);
              await markRead(msg.id);
              await sendText(msg.from, replyFor(text));
            }
          }
        }
      } catch (e) {
        console.error("Webhook error:", e);
      }
    });
    return;
  }

  res.writeHead(405);
  res.end();
});

server.listen(PORT, () => console.log(`Bot listening on port ${PORT}`));
