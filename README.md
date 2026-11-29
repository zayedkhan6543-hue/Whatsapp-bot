# WhatsApp menu bot

A tiny WhatsApp Cloud API bot (Node 18+, no dependencies). Replies to "hi"/"menu" with a menu, and to 1/2/3 with answers. Edit `MENU` and `ANSWERS` in `server.js` to change what it says.

## Deploy on Render (free)
1. Create a GitHub repo and upload `server.js`, `package.json`, `README.md`.
2. On render.com: **New → Web Service** → connect the repo.
   - Runtime: Node · Build command: *(leave blank)* · Start command: `npm start` · Instance: Free
3. Add **Environment Variables**:
   - `VERIFY_TOKEN` = `2505a9951b730d0c52915728`
   - `WHATSAPP_TOKEN` = token from Meta → WhatsApp → Step 1. Try it out → **Generate token**
   - `PHONE_NUMBER_ID` = `1433477359857019` (test number; change if you register your own)
   - `APP_SECRET` = (optional) Meta → App settings → Basic → App secret
4. Deploy. Your URL looks like `https://your-bot.onrender.com`.

## Connect to Meta
WhatsApp → Step 2. Production setup → Configure Webhooks:
- Callback URL: `https://your-bot.onrender.com/webhook`
- Verify token: `2505a9951b730d0c52915728`
- Click **Verify and save**, then subscribe to the **messages** field.

## Notes
- The "Generate token" token expires in ~24 hours. For a permanent one, create a System User in Meta Business Settings and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`.
- While the app is in Development mode, only test numbers you've added as recipients can chat with the bot.
- Render's free tier sleeps after inactivity; the first message after a while may take ~30s.
