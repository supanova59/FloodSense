# FloodSense — Next.js Frontend

A **frontend-only** prototype built with Next.js (App Router), React, Tailwind CSS, TypeScript, and Leaflet / OpenStreetMap tiles.

Live production: https://floodsenseweb.netlify.app (reflects merged `main`; frontend improvements on a PR appear only after merge or in its preview).

See [the engineering and review guide](../../docs/FRONTEND-REVIEW.md) for architecture, proposed database relationships, API contract, rubric evidence, limitations and a demo/QA script.

## Get started

Prerequisites: Node.js 20.9+ and an internet connection for installing dependencies and map tiles.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. GitHub Actions runs these on pull requests. Node 22 LTS is used by CI.

## New in this version

- **Navigator** (`/navigate`): source-to-destination directions (OSRM roads, Nominatim place search) scored by water on the road: depths reported by residents and confirmed by moderators, or estimates from Open-Meteo rainfall at BBMP flood-prone points. Routes are re-checked every 2 minutes and whenever a weather alert changes; while navigating (GPS or simulated drive) it re-plans when you leave the route and pops up a comparison when a drier route is clearly better. "Simulate heavy rain on my route" demonstrates rerouting.
- **Real-time alerts**: the backend checks every area every 10 minutes and pushes level changes over Socket.IO to every open page; signed-in residents can get email alerts (Brevo/Resend HTTPS API, or SMTP on paid hosting). Moderators can send a labelled test alert.
- **AI report checks**: every report gets an advisory credibility score with reasons (rainfall, depth, spam, agreement with other reports, contributor history, and a Gemini text + photo review when configured). Moderators see suspicious reports first.
- **Rewards** (`/rewards`): 10 points per moderator-confirmed report (+5 with AI photo evidence); every 3 verified reports unlock a reward whose value rises with tier (Bronze ₹50 → Platinum ₹150); NCMC top-up, Zomato and Amazon Pay vouchers are **simulated**.
- **Gemini pipeline**: one client with time budgets under Netlify's limit, background jobs, fallback model, and a breaker for region/key errors. See `../../docs/DEPLOY-OREGON.md`.

## What works

- **Live weather (new):** current temperature, feels-like, humidity, wind/gusts, rain rate, past 3 h / 24 h totals and a 6-hour rain outlook for every monitored location from [Open-Meteo](https://open-meteo.com) (free, no API key, fetched from the browser every 10 minutes). "Live weather" is the default rainfall source for risk scores, routes and the CSV export; the planning scenarios remain selectable.
- **Weather alerts (new):** rain advisory / flood watch / flood warning / severe flood warning per location (`lib/weather.ts`, thresholds based on IMD rainfall categories plus hourly intensity, thunderstorms and gusts). Shown as a page banner and a header bell; users can opt in to browser notifications, which fire once per escalation (warnings repeat after 3 h).
- **My neighbourhood reference mode (new):** when the street backend is asleep or not connected (502/503/timeout), the view no longer dead-ends. It shows bundled area and street data (`lib/neighbourhood.ts`), live weather and alerts, weather-based street outlooks, BBMP flood-prone/low-lying/vulnerable locations within 2.5 km, emergency and civic helplines, and safety tips, while reconnecting in the background.
- Responsive app shell and five views: Overview, Risk explorer, Route intelligence, Community reports, City operations.
- Real Leaflet map with OpenStreetMap standard tiles, clickable markers and map interactions.
- Supplied BBMP reference point layers — 70 flood-prone, 128 low-lying and 200 flood-vulnerable locations — with on/off toggles, hover names and popups showing ward/zone. Source KML is in `data/bbmp/`; run `npm run data:build` to regenerate `public/data/*.geojson` after updating it. One low-lying record with no coordinates is skipped.
- Rainfall scenario selector and 0–60 min forecast slider updating location risk scores.
- Expandable risk contribution breakdown from the exact scoring function, severity thresholds, and explanatory route comparison.
- Six illustrative Bengaluru locations, demo risk score breakdowns, locally generated risk rankings.
- Two illustrative network paths with simulated estimates (NOT real map-based routing).
- Community reports form and filters; new reports persist within this browser tab/session via sessionStorage.
- Native keyboard-accessible report dialog, timestamps, sample/community labels, validated local photo preview, explicit storage errors, refresh and confirmed reset.
- Keyboard location controls, map failure feedback/retry, and reduced-motion-aware feedback animations.
- Operations action simulation; nothing is dispatched.
- Export a CSV of the current modeled risk scores.
- Proposed API contract JSON preview for future backend work.

## Important

Water-level samples, flood-risk, rainfall and route estimates are **simulated**. Community observations are unverified. Weather comes from Open-Meteo model data, not physical sensors or rain gauges; alerts are prototype rules, not official IMD/KSNDMC warnings. Do not use results for safety decisions. Images are previewed locally only — they are not uploaded, persisted, or AI-processed. Assigning a demonstration team changes response status only; it does not reduce environmental risk.

## Where to plug in a backend later

- `lib/demo.ts`: domain types (`Zone`, `Report`, `Scenario`), sample datasets, simulation/risk functions, and graph pathfinding.
- `lib/reports.ts`: typed report repository, validated session storage, and an optional HTTP adapter. Leave `NEXT_PUBLIC_API_BASE_URL` unset for demo mode; set it to the agreed API prefix to opt into HTTP mode, then rebuild. No server is included and no privileged credential belongs in this public variable.
- `components/Dashboard.tsx`: application state and handlers, with loading/error/retry feedback. It calls the repository instead of accessing storage directly.
- `components/ReportDialog.tsx`: report form, validation, native modal focus handling, local image preview and async submission.
- `components/RiskMap.tsx`: Leaflet presentation component; accepts typed zones, risks, selection and route props.

The implemented HTTP adapter contract (server not implemented):

```
GET  {NEXT_PUBLIC_API_BASE_URL}/reports -> Report[]
POST {NEXT_PUBLIC_API_BASE_URL}/reports -> saved Report
```

Payloads, timestamp units, credential/CORS expectations and proposed schema are specified in the engineering guide. Requests never silently fall back to session storage after service failure. Future expansion may add:

```
GET    /api/v1/zones
GET    /api/v1/forecast?minutes=30
GET    /api/v1/reports
POST   /api/v1/reports
POST   /api/v1/routes/assess
GET    /api/v1/operations
WS     /ws/v1/telemetry
```

To connect live data, replace the deterministic `score()` outputs and sample reports with validated, timestamped backend data. Keep demo/live labeling distinct and add proper authentication/authorization for operations before real use.

## Project structure

```
app/
  layout.tsx           # App metadata and global styles
  page.tsx             # Main entry
  globals.css          # Tailwind and shared component utilities
components/
  Dashboard.tsx        # Five views and demo interactions
  RiskMap.tsx          # Client-only Leaflet map
lib/
  demo.ts              # Typed sample data, risks, paths
  bbmp.ts              # BBMP layer config, GeoJSON loader/validator
data/bbmp/             # Source BBMP KML exports
public/data/           # Generated GeoJSON served to the map
scripts/
  kml-to-geojson.mjs   # KML -> GeoJSON converter (npm run data:build)
```
