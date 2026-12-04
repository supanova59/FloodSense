# Hosted college demonstration: remaining setup

The backend is hosted on Render and connected to Atlas; complete end-to-end acceptance still requires live Gemini and administrator moderation checks. Keep issue #10 open until the checklist below passes. The frontend remains on Netlify. Backend: https://floodsense-backend-fx8g.onrender.com. This is a public academic demonstration, not a validated flood-warning service.

## 1. Review and release

PRs #6, #7, #8 and #11 are merged. No open pull requests were found on 4 December 2026. Keep branch protection enabled for subsequent changes. Render still tracks codex/review2-completion with automatic deployment off; switch it to main after release verification.

## 2. Create the backend service

1. Sign in to https://dashboard.render.com/ using GitHub and authorize only the FloodSense repository.
2. New → Web Service → connect supanova59/FloodSense.
3. For an initial preview select `codex/review2-completion`. After approved merges, switch to `main`.
4. Root directory: `FloodSense-Next/backend-streets`.
5. Runtime: Node. Set `NODE_VERSION=24`. Build command: `npm ci --omit=dev`. Start command: `npm start`. Health check: `/api/health`.
6. Select the Free instance for the college demonstration. Do not add a paid resource without agreeing on a budget. Free instances sleep after 15 minutes idle and can take about a minute to wake. Open the app before presenting and allow time for startup. No fake keep-alive traffic is needed.
7. In the service's Connect → Outbound tab, copy all outbound IP ranges. These are not secrets. Atlas must allow those ranges, not `0.0.0.0/0`. Regional ranges are shared, so this does not replace database authentication.

## 3. Connect Atlas

1. Use Project 0 / Cluster0. Create a NEW application database user with `readWrite` on only a dedicated database such as `floodsense_college_demo`. Do not use an Atlas administrator account.
2. Add the service's outbound ranges under Atlas Network Access. Keep existing teammates' entries unless they explicitly request removal.
3. Obtain the Drivers connection string; include `/floodsense_college_demo` before its query string and URL-encode the password. Store it as Render's secret `MONGO_URI`, never in GitHub or frontend variables.
4. Set `CLIENT_URL=https://floodsenseweb.netlify.app`. Add exact trusted Netlify preview origins separated by commas when reviewing previews; avoid wildcard origins.
5. Set `DATA_MODE=synthetic` for a deliberately labelled sample demonstration database, or `observations` for community-only measurements. Set `ENABLE_DEMO_SIMULATION=false` for public access.
6. Area/street reference records must exist before reporting works. The supplied seed inserts sample records and requires synthetic mode. Run it only against the isolated demonstration database, never a real-observations database. Free Render may lack a shell: a trusted maintainer can run the one-time seed from their computer using the same ignored `.env`; this is database setup, not local hosting.
7. Register your reviewer account in the hosted app, then explicitly promote that email with `npm run admin -- reviewer@example.com` using the same database connection. Never make all signups administrators.

## 4. Connect Netlify

Set backend origin (for example the actual `https://YOUR-SERVICE.onrender.com`) in:

- `BACKEND_URL`: server-side environment variable, without `/api`.
- `NEXT_PUBLIC_STREET_SOCKET_URL`: the same origin; this URL is public and contains no credentials.

Apply these to the intended preview/production contexts and rebuild. Keep MongoDB and provider keys on the backend only. Keep `NEXT_PUBLIC_API_BASE_URL` unset: that belongs to the separate scenario report adapter. Existing Next.js build settings remain unchanged.

## 5. API keys and verification

Weather: https://home.openweathermap.org/api_keys → create a Current Weather Data key, verify email and allow activation time. Store as `OPENWEATHER_API_KEY` on Render.

AI: https://aistudio.google.com/apikey → create a project/key. Check free-tier eligibility, quota and provider data-use terms. Store as `GEMINI_API_KEY` on Render. Set `GEMINI_MODEL` to an available model identifier that supports `generateContent` structured JSON output in your project. No model is hardcoded because account access and model availability differ. Redeploy/restart after changing variables.

For a private local key check, copy backend `.env.example` to `.env` without overwriting existing values, enter the same provider settings and run `npm run check:providers`. This sends only a fixed sample description, never prints keys and exits unsuccessfully when either provider is missing/unavailable. Local checking does not host the website.

AI integration remains **pending live verification** until a real provider call and hosted workflow pass. The existing numerical flood heuristic is not a trained AI model. AI categorisation never confirms a report, estimates depth, or makes road-safety decisions.

## 6. Acceptance checklist and report evidence

- [x] Backend `/api/health` returns HTTP 200 and `ready: true`.
- [x] Areas and streets load through the Netlify app.
- [ ] Resident registers/signs in, submits a pending report and sees it in My submissions.
- [ ] A resident cannot moderate or simulate rain.
- [ ] Reviewer confirms a report; matching street updates; unrelated areas remain unchanged.
- [ ] A fresh browser/restart still shows the confirmed database-backed report.
- [ ] AI suggests an appropriate category, user accepts/dismisses; malformed/unavailable responses leave manual submission working.
- [x] Weather displays a real provider source and timestamp, or explicitly says unavailable/synthetic as appropriate.
- [ ] Socket updates work; polling recovers data when live events disconnect.
- [x] Production is checked after protected merges and Netlify deployment.
- [ ] Capture real screenshots and update report Chapter 6 and Chapter 8; do not describe pending work as completed.

See `REPORT-CONTENT.md` for copy-ready chapters. Do not include API keys, passwords, connection strings or resident email addresses in screenshots.

References: https://render.com/docs/free ; https://render.com/docs/outbound-ip-addresses ; https://ai.google.dev/gemini-api/docs/api-key ; https://ai.google.dev/gemini-api/docs/structured-output ; https://openweathermap.org/current

## Verified 4 December 2026

OpenWeather returned OpenWeatherMap Live for Bellandur (19.3 C, 88% humidity, provider timestamp 2026-12-03T21:19:17Z). The owner's registered account and pending report exist in Atlas; administrator role is enabled. Do not mark moderation or live Gemini complete until exercised through a signed-in browser. No synthetic reports or water depths were seeded into the observation database.

