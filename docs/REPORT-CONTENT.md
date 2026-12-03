# FloodSense report content — Review 2 working version

Prepared 4 December 2026. Copy the chapter text into the teacher's Word template. Replace red placeholders with your team's actual details and change them to black. Keep the supplied institutional certificate/declaration wording; do not invent faculty names, USNs, signatures or approvals. Update the contents page after inserting screenshots. The deployment and AI sections below intentionally retain pending status until live verification.

**Project title:** FloodSense: A Web-Based Urban Flood Awareness and Community Reporting System

**Team members:** [Name and USN of each member]

**Guide:** [Actual faculty name and designation]

## 1. Introduction

### 1.1 Overview

FloodSense is a web application designed to organise neighbourhood-level information about urban flooding, waterlogging, drainage problems and potholes. The application combines a map-based exploration interface with a community reporting workflow. Users can select a supported Bengaluru neighbourhood, inspect street information and submit observations. Submitted observations remain pending until an administrator reviews them. Confirmed, unexpired reports contribute to the displayed street conditions.

The system uses React through the Next.js framework for the frontend, Express and Node.js for backend APIs, and MongoDB with Mongoose for persistent data storage. Its structure follows the MongoDB–Express–React–Node.js stack, with Next.js providing routing, rendering and a server-side API proxy. Socket.IO distributes area-specific update notifications, while periodic refreshes provide a fallback when the live connection is unavailable.

The interface preserves an Overview view, My neighbourhood view, map exploration, scenario route comparison and operations-related views. These modules have different data sources: the neighbourhood workflow uses backend records, whereas scenario-planning views use prototype data. User-supplied BBMP reference layers provide geographic context; they are not live flood measurements.

FloodSense is an academic decision-support prototype. It does not certify whether a road is safe, replace official warnings, or provide a validated flood forecast.

### 1.2 Motivation

Localised waterlogging can affect individual streets differently within the same neighbourhood. General city-level weather information does not describe every blocked drain, submerged road section or pothole. Information shared informally can also lack a clear location, time or verification status.

The project addresses this information-organisation problem by combining area selection, structured observations, timestamps and moderation. The main objectives are to make local conditions easier to inspect, separate unverified submissions from reviewed reports, retain observations in a database, and demonstrate a complete frontend–backend workflow. The project relates to Sustainable Development Goal 11, Sustainable Cities and Communities, through its focus on urban information access and resilience. Its relationship to SDG 13 is awareness-oriented; the prototype does not demonstrate a measured reduction in climate impacts.

## 2. Software Requirements

### 2.1 Hardware Requirements

Development requires a computer capable of running a code editor, a modern browser and Node.js. A practical development configuration is a multi-core processor with approximately 8 GB RAM and sufficient free disk space for dependencies and build output; this is a recommendation rather than a measured minimum. Internet access is required for GitHub, hosting, MongoDB Atlas and external API services. End users require an internet-connected computer or phone with a modern browser. No physical rain sensor, water-depth sensor or IoT device is integrated into the present implementation.

### 2.2 Software Requirements

| Technology | Purpose in FloodSense |
| --- | --- |
| HTML and CSS | Document structure and visual presentation |
| TypeScript | Types for frontend data structures and component interfaces |
| React | Reusable interface components and state-driven rendering |
| Next.js 15 | Application routing, production build and server-side proxy |
| Tailwind CSS | Consistent responsive styling |
| Leaflet | Interactive maps and geographic reference layers |
| Node.js 24 | Backend JavaScript runtime |
| Express | HTTP routes, middleware, validation and error responses |
| MongoDB Atlas | Hosted document database |
| Mongoose | Schemas, validation, indexes and database access |
| Socket.IO | Area-specific event notifications |
| Git and GitHub | Version history, issues, branches and reviewed pull requests |
| Netlify | Existing frontend hosting and deployment previews |
| Render | Hosted Express and Socket.IO backend |
| OpenWeather | Current weather integration; live response verified 4 December 2026 |
| Google Gemini API | Optional AI-assisted report categorisation; live verification pending |

Environment variables supply deployment-specific URLs and credentials. Secret variables are not included in frontend bundles or committed to the repository.

## 3. ER Diagram

The conceptual data model contains users, sessions, areas, streets and reports. A user may own multiple sessions and submit multiple reports. Each street belongs to an area, and each report identifies its area and street. Synthetic sample reports may have no submitting user. Administrator access is represented by a role on the User record rather than by a separate Administrator collection.

Draw the following relationships in the ER diagram:

- User (1) → Session (0..many), linked by the session's user reference.
- User (0..1) → Report (0..many), linked by userId; synthetic reports can omit it.
- Area (1) → Street (0..many), linked by areaSlug.
- Area (1) → Report (0..many), linked by areaSlug.
- Street (1) → Report (0..many) for application-created community reports, linked by streetId.
- Street contains embedded pothole sample records rather than a separate Pothole collection.

MongoDB does not enforce relational foreign keys. Mongoose schemas validate record structure, and application checks ensure that a submitted street belongs to the selected area. The current database schema permits a missing streetId for legacy/sample records even though the community submission workflow requires a valid street. RequestLimit is a supporting operational collection for rate limiting and may be shown separately from the domain ER diagram.

**Figure 3.1:** Entity relationships for the FloodSense application.

## 4. Schema

| Collection | Principal fields | Constraints and purpose |
| --- | --- | --- |
| User | name, email, passwordHash, role | Unique email; salted password hash; resident/admin access |
| Session | user, tokenHash, expiresAt | Opaque token stored as a hash; expiry checked on use and supported by a TTL index |
| Area | name, slug, pincode, coordinates, zone | Unique name/slug; geographic reference for supported neighbourhoods |
| Street | areaSlug, name, coordinates, landmarkPlace, streetType, potholes | Unique areaSlug/name pair; sample environmental fields retained for scenario mode |
| Report | userId, areaSlug, streetId, streetName, reportType, description, reportedWaterDepthCm, status, source, expiresAt | Enumerated categories and statuses; description limited to 500 characters; depth limited to 0–200 cm |
| RequestLimit | _id, count, expiresAt | Hashed rate-limit key and expiry-based cleanup |

Report status is pending, confirmed or rejected. Source distinguishes community observations from synthetic examples. Reports expire for current-condition calculations after 24 hours from submission; expiry does not automatically delete the historical record. When several active confirmed reports exist for a street, the most recently submitted report supplies the current depth. A newer lower reading can therefore replace an older higher reading. In observation mode, missing or expired measurements appear as unknown rather than being presented as clear conditions.

Synthetic-only fields, including sample drainage scores, pothole dimensions and heuristic flood-time estimates, are not treated as measured observations. The stored schema includes some legacy estimation fields; their presence does not prove that an AI model generated them.

## 5. User Interface Design

The interface uses a shared dashboard layout with Overview as the initial view and My neighbourhood as the next navigation item. Consistent cards, labels and controls organise information without removing the original scenario modules. Responsive styling allows the layout to adapt to smaller screens.

My neighbourhood allows users to select an area and inspect monitored streets, weather availability, report counts and community observations. Sign-in and registration controls support authenticated submissions. The report form collects a street, observation type, description and observed water depth. My submissions displays the user's report statuses. Administrators additionally receive moderation controls. Loading, unavailable-service and error states provide feedback when a request cannot complete.

The map interface displays user-supplied reference layers for flood-prone, flood-vulnerable and low-lying locations. The conversion process produces 398 valid point features from 399 source features after excluding one invalid coordinate record. Duplicate coordinates are retained, so these counts must not be described as 398 unique hazard sites. Dataset provenance, publication date and licence still need confirmation from the original source.

Scenario reports are explicitly labelled as browser-session data. They are distinct from the database-backed neighbourhood reporting workflow. Optional AI assistance proposes a category and requires user acceptance; it does not silently change or submit the report.

Insert actual screenshots with these captions:

1. Figure 5.1: Overview dashboard and navigation.
2. Figure 5.2: My neighbourhood with selected area and street information.
3. Figure 5.3: Map displaying BBMP reference layers.
4. Figure 5.4: Resident report form and pending submission.
5. Figure 5.5: Administrator moderation and confirmed observation.

## 6. Integration of AI

**Current status: integration code and API-key/model configuration are complete; a successful live AI suggestion and hosted accept/dismiss check remain pending.**

FloodSense includes an optional AI-assisted categorisation workflow for written street observations. An authenticated user can request a category suggestion from Google Gemini through the backend. Only the description is sent for classification; the interface informs the user before the request and advises against including personal information. The backend requests structured JSON with a category from a fixed set: flooding, pothole, drain blockage, traffic stuck or unsure.

The response is validated on the server. Unexpected categories, incomplete responses and provider errors are rejected. The interface presents a valid suggestion for the user to accept or dismiss. Users can always select a category manually, including when no API key is configured. AI requests have an authenticated per-user rate limit and a bounded provider timeout. Provider credentials remain on the backend.

This feature supports text organisation rather than flood prediction. It does not estimate depth, decide whether a road is safe, verify an observation or automatically approve a report. Administrator moderation remains a separate step. The project has not trained a machine-learning model on the BBMP dataset. Existing flood-time calculations are illustrative rules and must not be described as validated predictive AI.

Automated checks with simulated provider responses cover output validation, missing configuration and safe failure behaviour. They do not establish live model quality or classification accuracy. After activating the API, test representative descriptions, ambiguous text and unavailable-service behaviour, and record the actual results.

**Pending evidence:** Figure 6.1, real AI category suggestion; Figure 6.2, user-confirmed category; a small table of actual input descriptions, expected categories and observed suggestions. Do not insert invented accuracy percentages.

## 7. Back-End Design

The backend is organised into routes, controllers, services, security middleware and Mongoose models. Express routes expose health, authentication, area, weather, report and AI operations. Controllers enforce input rules and coordinate database access. Services isolate external weather requests and optional AI categorisation.

The normal request path is Browser → Next.js same-origin proxy → Express API → MongoDB. The browser receives an HttpOnly session cookie, while the proxy forwards the opaque session token to the backend. Passwords are salted and hashed using scrypt. MongoDB stores the session token hash rather than its raw value. Session expiry and the user's current role are checked before protected actions. Public registration always creates a resident account; administrator promotion requires an explicit maintainer operation.

Report creation validates the selected area and street, category, description and numeric depth. New community reports remain pending. Administrators can confirm or reject eligible reports. Only active confirmed observations affect street conditions. The backend rejects cross-area submissions and restricts simulation controls to explicitly enabled administrator demonstrations.

Socket.IO places clients in the selected area's room and broadcasts area-specific updates. Invalid socket event payloads are rejected. Periodic frontend refreshes provide a recovery mechanism if an event connection fails or an update is missed. Event delivery itself is instance-local; a multi-instance deployment would require a shared event adapter. Database-backed reports remain the authoritative source.

Weather responses are cached briefly and concurrent requests for the same area are combined to reduce repeated provider calls. Successful responses preserve the provider's observation timestamp. When live weather is unavailable, observation mode reports unavailability; synthetic mode uses explicitly labelled sample weather.

Security measures include bounded JSON bodies, input validation, database-backed request limits, origin checks for browser mutations, role checks, non-cacheable API responses and sanitised server-error messages. Email verification, password recovery and a production-grade security assessment are outside the completed scope.

Insert actual screenshots: Figure 7.1, backend folder organisation; Figure 7.2, sanitised MongoDB document examples; Figure 7.3, pending-to-confirmed workflow; Figure 7.4, successful automated checks. Hide credentials and personal information.

## 8. Deployment Process

The frontend is hosted on Netlify at https://floodsenseweb.netlify.app. GitHub stores the source code, issues and pull requests. Changes are developed on separate branches, reviewed and tested before release. Branch protection requires approval before merging to main, and preview deployments support review without replacing the production version.

The deployed system runs Next.js on Netlify and the Express/Socket.IO backend on Render, connected to MongoDB Atlas. The backend requires a database-specific account, an Atlas network allowlist for the hosting service's outbound ranges, and server-side environment variables. Netlify receives only the backend origin for HTTP requests and the public socket URL. MongoDB credentials and AI/weather keys remain on the backend.

**Verified status (4 December 2026):** release pull requests are merged. The hosted backend connects to Atlas; five areas and twelve reference streets are available. Production neighbourhood loading and socket connection were verified. The registered owner account and its submitted pending report were confirmed in MongoDB, and administrator access was enabled. OpenWeather returned a live Bellandur response with its observation timestamp. Live Gemini suggestions and the full administrator moderation workflow remain to be verified.

The selected free backend hosting option can sleep during inactivity and take time to restart. This is a demonstration availability limitation rather than a substitute for security controls. Before the review, the team should open the website, allow startup to finish and run the demonstrated workflow. Deployment evidence should include the actual published URL and successful checks, without exposing secret settings.

## 9. Conclusion and Future Work

FloodSense demonstrates how a responsive web interface, structured APIs, document storage and moderated community reporting can be combined for neighbourhood-level flood awareness. The implementation separates scenario data from observations, validates report inputs and retains the original exploration interface alongside the backend-driven neighbourhood view. Its main educational outcomes include full-stack integration, role-based workflows, geographic data handling and collaborative version control.

The remaining release tasks are to verify live Gemini categorisation and administrator moderation, align backend deployment with the main branch, and capture final report evidence. Future development can include verified dataset provenance, email verification and password recovery, richer moderation audit records, sustained multi-instance event delivery, accessibility evaluation and measured usability testing. A future predictive model would require suitable historical rainfall and flood measurements, documented labels, an evaluation protocol and demonstrated performance; the current reference point files alone are not sufficient.

## 10. References

1. Next.js Documentation — https://nextjs.org/docs
2. React Documentation — https://react.dev/
3. Node.js Documentation — https://nodejs.org/docs/latest-v24.x/api/
4. Express Documentation — https://expressjs.com/
5. MongoDB Atlas Documentation — https://www.mongodb.com/docs/atlas/
6. Mongoose Documentation — https://mongoosejs.com/docs/guide.html
7. Socket.IO Documentation — https://socket.io/docs/v4/
8. Leaflet Documentation — https://leafletjs.com/
9. Netlify Documentation — https://docs.netlify.com/
10. Render free-service limits and outbound network access — https://render.com/docs/free ; https://render.com/docs/outbound-ip-addresses
11. OpenWeather Current Weather Data — https://openweathermap.org/current
12. Gemini API keys and structured output — https://ai.google.dev/gemini-api/docs/api-key ; https://ai.google.dev/gemini-api/docs/structured-output
13. Team-supplied BBMP flood-prone, flood-vulnerable and low-lying KML files — original publisher URL, date and licence to be verified.

## Team completion notes — do not copy as a report chapter

- Fill personal/institutional placeholders using the teacher's template.
- Insert real screenshots; generate the ER diagram from Chapter 3.
- Keep Chapter 6 pending until live AI works; then record model identifier and actual test examples.
- Update Chapter 8 only after hosted acceptance checks pass.
- Do not claim all screens are live, a trained flood predictor exists, data is officially verified, or the system is certified safe for navigation.
- See HOSTED-COMPLETION.md for remaining deployment steps.

