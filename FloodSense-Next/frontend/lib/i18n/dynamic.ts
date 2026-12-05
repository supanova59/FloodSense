// Text that reaches the screen at runtime rather than as a t("…") literal:
// toast and error messages, values sent by the neighbourhood service, labels
// kept in arrays, and templates for messages built by the data modules.
//
// Components show these with tx(text) or t(variable). The i18n unit test
// checks that every entry here, every t("…") literal in the code and the
// labels exported by the data modules have Kannada and Hindi translations.
// Templates use {name} for the parts that change; tx() matches them.

/** Labels kept in arrays inside components. */
const COMPONENT_LABELS = [
  // Navigation (AppShell)
  "Overview",
  "My neighbourhood",
  "Risk explorer",
  "Route intelligence",
  "Community reports",
  "City operations",
  "About this prototype",
  // First-visit guide (Intro)
  "Live or Simulation",
  "Use the switch at the top. Live scores use current rainfall and approved community reports. Simulation lets you choose a rainfall scenario and look up to an hour ahead.",
  "Read the map",
  "Each circle is a sample location scored 0–100: green is low, amber is under watch, red with a ! is high. Select one to see why it scores that way. BBMP reference layers can be switched on from the map.",
  "Report what you see",
  "Use Report a condition to share water depth or a blocked drain. Reports are unverified and never go to emergency services. In an emergency, call 112.",
  // About page
  "What FloodSense is",
  "A student prototype that explores how flood-risk information for Bengaluru could be presented to residents and city teams. It is not an emergency warning service. In an emergency, call 112.",
  "Live and Simulation",
  "The switch in the header changes the rainfall used for risk scores. Live uses Open-Meteo model rainfall for each location (the current rate and the past 3 hours); if Open-Meteo is unavailable it uses the nearest neighbourhood-service reading. Simulation lets you pick a rainfall scenario and look up to 60 minutes ahead. My neighbourhood always shows live neighbourhood data.",
  "Weather alerts",
  "Rain advisory, flood watch, flood warning and severe flood warning levels are prototype rules based on IMD rainfall categories, hourly intensity, thunderstorms and gusts. They are not official IMD, KSNDMC or BBMP warnings. Browser notifications are optional and only arrive while FloodSense is open.",
  "What is simulated",
  "Risk scores use illustrative weights and sample location assumptions. They are not probabilities or validated forecasts. Route times are relative estimates over a six-location demo network, and team assignment in City operations dispatches nobody.",
  "Languages",
  "The interface is available in English, Kannada and Hindi. Street names, landmarks, BBMP location names and people's report notes are shown as written. The Kannada and Hindi text has not yet been reviewed by native speakers.",
  "Data sources",
  "Weather data by Open-Meteo.com (CC BY 4.0): model estimates, not rain-gauge readings. Map tiles © OpenStreetMap contributors. Road lines on Route intelligence come from the public OSRM demo router (OpenStreetMap data); only the demo locations' coordinates are sent, and flood avoidance still works at the level of the six demo locations. BBMP reference layers come from team-supplied KML exports whose publication date and licence are unverified; they mark reference locations, not current flooding. Community reports are unverified. Optional category suggestions use Google Gemini.",
  // Weather table headings (WeatherPanel)
  "Location",
  "Now",
  "Temp",
  "Rain now",
  "24 h",
  "Next 6 h",
  "Alert",
  // Neighbourhood tiles and street facts (StreetMonitor)
  "Key streets",
  "Weather alert",
  "Temperature",
  "Monitored streets",
  "Flooded / impassable",
  "Rainfall",
  "Active observations",
  "Drainage score",
  "Potholes",
  "Formula ETA",
  "Periodic updates",
  "Reference mode · live weather active",
  "Connecting to neighbourhood service…",
  "Connecting alerts…",
  "Area alerts connected",
  "Reconnecting · periodic updates active",
  "Alerts unavailable · periodic updates active",
  // Report categories (ReportCategoryAssistant)
  "Flooding",
  "Pothole",
  "Drain blockage",
  "Traffic stuck",
  // Route cards (RoutesView)
  "Recommended network path",
  "Flood-aware path",
  "Shortest path",
  // Operations table headings
  "Zone",
  "Risk level",
  "Drain status",
  "Response status",
  "Action",
  // Map zoom buttons (mapLabels)
  "Zoom in",
  "Zoom out",
  // What to report (ReportsView)
  "Approximate water depth",
  "The nearest listed location",
  "Whether a storm drain looks blocked",
  "An optional photo (preview only)",
];

/** Values sent by the neighbourhood service. */
const SERVICE_VALUES = [
  // Street flood status
  "Clear",
  "Waterlogged",
  "Flooded",
  "Impassable",
  "Unknown",
  // Pothole danger rating
  "Minor",
  "Moderate",
  "Severe",
  "Axle breaker",
  // Report status
  "Pending",
  "Confirmed",
  "Rejected",
  // Sources
  "community",
  "synthetic",
  "confirmed",
  "unavailable",
  "scenario",
  "Synthetic weather scenario",
  "OpenWeatherMap Live",
  // Area names
  "Silk Board & BTM",
];

/** Toasts and errors (shown with tx). */
const MESSAGES = [
  "Undo",
  "Demo reports reset to the sample entries.",
  "Report for {place} saved by the report service.",
  "Report for {place} saved in this browser tab. Nothing was sent to a server.",
  "Snapshot exported as floodsense-snapshot.csv.",
  "Reports could not be loaded.",
  "Report storage is not ready. Retry loading reports.",
  "Could not save your report.",
  "Choose a JPG, PNG or WebP image under 5 MB.",
  "Sign-in failed.",
  "Select a valid location.",
  "Water depth must be between 0 and 200 cm.",
  "Check the observation fields (maximum 400 characters).",
  "The report data is not a list.",
  "A report has invalid fields.",
  "Stored reports are invalid. Reset the demo session to recover.",
  "Browser storage is full. Remove the photo and try again.",
  "Browser storage is unavailable. Enable storage and retry.",
  "Sign in to submit a report.",
  "Report service unavailable ({status}). Please retry.",
  "Write your observation first.",
  "AI unavailable. Choose manually.",
  "Description changed. Request a new suggestion.",
  "The AI could not select one category. Please choose manually.",
  "Category applied. Check the form before submitting for review.",
  "Some background map tiles could not load. Zone data remains available below.",
  "The interactive map could not load. Use the zone list below.",
  "Map layers could not update. Use the zone list below.",
  "BBMP layers could not be drawn.",
  "Could not load: {layers}.",
  "The street map could not load. Use the list below.",
  "Neighbourhood service is not connected yet. Please try again later.",
  "Backend unreachable. Please retry later.",
  "Unexpected response from the neighbourhood service.",
  "Neighbourhood service is not responding ({status}).",
  "Request failed ({status})",
  "Request failed",
  "No areas have been imported yet.",
  "Service unavailable.",
  "Weather service did not respond.",
  "Weather service unavailable ({status}).",
  "Weather response did not match the requested locations.",
  "Live weather is unavailable right now.",
];

/** Templates for alert text built by lib/weather. */
const WEATHER_TEMPLATES = [
  "{level} · {place}",
  "Very intense rain: {mm} mm/hr",
  "Heavy rain: {mm} mm/hr",
  "Moderate-to-heavy rain: {mm} mm/hr",
  "Rain: {mm} mm/hr",
  "Very heavy 24-hour total: {mm} mm",
  "Heavy 24-hour total: {mm} mm",
  "Large 24-hour total: {mm} mm",
  "Moderate 24-hour total: {mm} mm",
  "{mm} mm forecast in the next 6 hours",
  "Strong gusts up to {kmh} km/h (tree-fall risk)",
  "Low-lying, flood-prone location",
  "No rain-related action needed.",
  "Carry rain gear and expect slow traffic near low-lying junctions.",
  "Avoid underpasses and lake-side roads. Keep drains near your home clear and check before travelling.",
  "Avoid non-essential travel. Move vehicles and valuables off basement and ground level. Call BBMP 1533 for waterlogging.",
  "Stay indoors and away from flooded roads and open drains. Do not drive through water. Call 112 in an emergency.",
];

/** Street outlooks from lib/neighbourhood. */
const OUTLOOKS = [
  "Weather unavailable; street condition unknown",
  "Heavy rain advisory; street condition unverified",
  "Waterlogging possible",
  "Waterlogging possible at dips and junctions",
  "Expect slow traffic",
  "Rain advisory; flooding cannot be ruled out",
  "No weather alert; street condition unverified",
];

export const DYNAMIC_TEXT: string[] = [
  ...COMPONENT_LABELS,
  ...SERVICE_VALUES,
  ...MESSAGES,
  ...WEATHER_TEMPLATES,
  ...OUTLOOKS,
];
