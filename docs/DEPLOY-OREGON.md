# Deploying the backend outside Singapore (AI, alerts and rewards)

Google's Gemini API rejects requests from some server locations with
`User location is not supported` (seen from Render's Singapore region). The
backend now detects this (`REGION_UNSUPPORTED`), stops calling Gemini for 10
minutes and keeps working with rule-based checks, but AI suggestions and photo
checks only work from a supported region.

## 1. Create the new Render service (Oregon)

Render cannot move an existing service, so create a new one:

1. Render → New → Web Service → this repository.
2. Region: **Oregon (US West)** (Ohio or Frankfurt also work).
3. Root directory `FloodSense-Next/backend-streets`, build `npm ci`, start `npm start`.
4. Copy every environment variable from the old service, then set or add:

| Variable | Value |
| --- | --- |
| `CLIENT_URL` | `https://floodsenseweb.netlify.app,https://*--floodsenseweb.netlify.app` (the second entry lets Netlify deploy previews use sockets) |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | as before; the model must accept images for photo checks |
| `GEMINI_FALLBACK_MODEL` | optional second model |
| `PUBLIC_BACKEND_URL` | the new `https://…onrender.com` address (for unsubscribe links) |
| `EMAIL_PROVIDER`, `EMAIL_FROM`, `BREVO_API_KEY` | see "Email alerts" below |

5. MongoDB Atlas → Network Access: add the new service's outbound IP ranges
   (Render → service → Connect → Outbound).

## 2. Point Netlify at it

Netlify → Site configuration → Environment variables, for **all deploy
contexts** (Production and Deploy Previews):

- `BACKEND_URL` = new Render URL
- `NEXT_PUBLIC_STREET_SOCKET_URL` = new Render URL

`NEXT_PUBLIC_*` values are baked in at build time: trigger a new deploy after
changing them.

## 3. Check it

- `https://<render-url>/api/ai/status` should show `"state": "ok"` after the
  first AI request. `"blocked"` with `REGION_UNSUPPORTED` means the region is
  still rejected.
- In My neighbourhood, a moderator's pending reports show the verdict panel;
  "AI review by …" means Gemini answered.

## Email alerts

Render's free plan blocks outbound SMTP (ports 25, 465, 587), so Gmail SMTP
cannot work there. Use an HTTPS email API instead:

- **Brevo** (free tier, about 300 emails/day): create an API key, verify the
  sender address, then set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`,
  `EMAIL_FROM="FloodSense <your-verified-sender>"`.
- **Resend**: needs a verified domain; `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`.
- **Gmail SMTP** works on a paid Render instance or locally:
  `EMAIL_PROVIDER=smtp`, `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`,
  `SMTP_USER`, `SMTP_PASS` (a 16-character app password).

A moderator can test end to end from My neighbourhood → Email weather alerts →
"Push and email me".

## Keeping alerts running

A free Render instance sleeps after about 15 minutes without traffic and the
weather watcher does not run while it sleeps. Use an uptime monitor (for
example UptimeRobot or cron-job.org) to request `/api/health` every 10
minutes, or use a paid instance.

## Timeouts

Netlify ends proxied requests after about 10 seconds. AI endpoints now answer
within ~7 seconds; slower Gemini calls continue as background jobs the browser
polls (`/api/ai/jobs/:id`), and report checks run after the report is saved.
