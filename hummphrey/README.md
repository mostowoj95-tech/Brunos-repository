# HuMMphrey – MPP chat assistant for ecofact.com

HuMMphrey is a chat bubble on the [MPP page](https://www.ecofact.com/monitoring-peer-policies/). It answers questions about Monitoring Peer Policies from a knowledge file you maintain, takes access requests for new users, and passes anything that needs a person to the MPP team through **Microsoft Teams and email**.

```
Visitor on ecofact.com ──► hummphrey.js (chat bubble, loaded by WordPress)
                                │  POST /api/chat
                                ▼
                     Cloudflare Worker (this folder)
                     • holds the Anthropic API key
                     • rate limit, allowed-sites check
                     • Claude + knowledge/mpp.md
                                │  access request / enquiry
                                ▼
                     Power Automate flow ──► Teams channel card
                                         └─► email to the MPP inbox
```

Nothing is stored by HuMMphrey itself. Conversations live in the visitor's browser tab only. Only hand-offs (name, organisation, email, role, message and chat transcript) leave the system, to Teams and your inbox.

## What you need

| Item | Who | Notes |
|---|---|---|
| Cloudflare account (free plan is enough) | you / IT | hosts the Worker |
| Anthropic API key | you | [console.anthropic.com](https://console.anthropic.com) → API keys. Set a monthly spend limit there. |
| Power Automate with Teams + Outlook | you / IT | part of most Microsoft 365 plans |
| WordPress admin on ecofact.com | web team | to add one script tag |

## 1. Fill in the knowledge

`knowledge/mpp.md` is filled from the 2026 MPP deck, the 26Q4 product sheet and the 2027 call agenda. Update it whenever these change, e.g. the agenda each year or new guest speakers. Prices are deliberately left out: HuMMphrey passes pricing questions to the team. Write it as you would brief a new colleague. Leave out anything confidential, because visitors can ask about anything in the file.

## 2. Set up the hand-off flow (Teams + email)

In Power Automate → **Create** → **Instant cloud flow** → trigger **When an HTTP request is received** (in newer tenants: *When a Teams webhook request is received*, or *When a HTTP request is received* under *Request*). Set "Who can trigger the flow" to **Anyone**. The URL contains its own secret.

1. **Trigger** – paste this as the request body JSON schema (or use "Use sample payload" with a test call):
   ```json
   {"type":"object","properties":{"kind":{"type":"string"},"reference":{"type":"string"},"title":{"type":"string"},"name":{"type":"string"},"organisation":{"type":"string"},"email":{"type":"string"},"role":{"type":"string"},"notes":{"type":"string"},"category":{"type":"string"},"summary":{"type":"string"},"message":{"type":"string"},"page":{"type":"string"},"transcript":{"type":"string"},"checklist":{"type":"string"},"received":{"type":"string"},"card":{"type":"object"}}}
   ```
2. **Microsoft Teams → Post card in a chat or channel**: Post as *Flow bot*, Post in *Channel*, pick the MPP team and channel. For **Adaptive Card**, use the expression `string(triggerBody()?['card'])`.
3. **Office 365 Outlook → Send an email (V2)**: To = the MPP inbox, Subject = `title` + ` (` + `reference` + `)`, Body = name, organisation, email, role, notes or message, `checklist` (the set-up steps from the MPP Handbook, filled only for access requests) and the transcript. Optionally set *Reply To* = `email`, so the team can reply directly.
4. Save. Copy the trigger's **HTTP URL**: that is `HANDOFF_WEBHOOK_URL`.

## 3. Deploy the Worker

```bash
cd hummphrey
npm install
npx wrangler login                                   # opens Cloudflare in the browser
npx wrangler secret put ANTHROPIC_API_KEY            # paste the key
npx wrangler secret put HANDOFF_WEBHOOK_URL          # paste the Power Automate URL
npm run deploy
```

The deploy prints the address, e.g. `https://hummphrey.<your-account>.workers.dev`. Open `…/demo.html` there to try HuMMphrey before it goes on the website. The demo page's own address is always allowed.

Settings in `wrangler.toml`:

- `ALLOWED_ORIGINS` – websites allowed to use the chat API. Add a staging site here if you test on one.
- `MODEL` – `claude-opus-5-5` (best quality). For lower cost, try `claude-sonnet-5-5` or `claude-haiku-5-5` and compare answers before switching.
- `[[ratelimits]]` – 15 messages per minute per visitor IP.

To use your own domain (e.g. `chat.ecofact.com`): Cloudflare dashboard → Workers → hummphrey → Settings → Domains & Routes. This needs the domain's DNS on Cloudflare; otherwise keep the `workers.dev` address.

## 4. Add HuMMphrey to the MPP page (WordPress)

Install the free **WPCode** plugin (or use your theme's header/footer scripts setting). Add a new *HTML snippet*, location **Site Wide Footer**, and limit it to the MPP page with *Smart Conditional Logic* → *Page URL* *contains* `monitoring-peer-policies`:

```html
<script src="https://hummphrey.<your-account>.workers.dev/hummphrey.js" defer
        data-color="#3d7881"
        data-privacy-url="https://www.ecofact.com/privacy-policy/"></script>
```

- `data-color` – button and header colour. Defaults to ECOFACT dark teal (#3D7881); only set it to override.
- `data-privacy-url` – link shown under the chat. Use your real privacy-policy address.
- `data-position="left"` – put the bubble bottom-left instead.

The widget uses German automatically on German pages (`<html lang="de">`) or for German-language browsers.

If the site uses a caching or security plugin with a Content-Security-Policy, allow the Worker's address in `script-src` and `connect-src`.

## 5. Before going live

- **Privacy notice.** Mention HuMMphrey in the privacy policy: chats are processed by Anthropic (USA) as a processor, and hand-offs go to Microsoft 365. Check with whoever handles data protection (GDPR/revDSG). The widget sets no cookies; the chat is kept in `sessionStorage` until the tab closes.
- **Anthropic data settings.** Review data retention for your API organisation in the Anthropic Console.
- **Spend limit.** Set one in the Anthropic Console. Each answer costs roughly 1–3 US cents with Opus.
- **Test the hand-off.** Ask HuMMphrey for access with a test name, and check the Teams card and email arrive.

## Changing things later

| Change | How |
|---|---|
| Answers / facts | edit `knowledge/mpp.md`, then `npm run deploy` |
| Tone or rules | edit `src/prompt.ts`, then `npm run deploy` |
| Look, greeting, suggestion buttons | edit `public/hummphrey.js`, then `npm run deploy` |
| Where hand-offs go | change the Power Automate flow, no deploy needed |

Logs: `npx wrangler tail` shows live errors.

## Tests

`npm test` starts the Worker locally against a mock Claude API and a mock webhook. It checks a normal answer, an access request reaching the webhook, rejection of other websites, and malformed input. `npm run typecheck` checks the TypeScript.
