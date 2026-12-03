require("dotenv").config({ quiet: true });
const { suggestCategory } = require("../src/services/reportAssistant");
const { getAreaWeather } = require("../src/services/weatherService");
async function main() {
  // Sends only this fixed example, never a resident's data. Never prints keys.
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_MODEL) {
    try {
      const result = await suggestCategory("A large pothole is visible beside the junction.");
      console.log(`AI connection: OK; category: ${result.category}`);
    } catch { console.log("AI connection: FAILED; check model access, key and quota."); process.exitCode = 1; }
  } else { console.log("AI connection: PENDING (key/model missing)"); process.exitCode = 1; }
  process.env.DATA_MODE = "observations";
  const weather = await getAreaWeather({ slug: "bellandur", name: "Bellandur", coordinates: { lat: 12.925, lng: 77.676 } });
  if (weather.source === "OpenWeatherMap Live") console.log(`Weather connection: OK; observed at ${weather.observedAt}`);
  else { console.log("Weather connection: PENDING/FAILED; check key activation and quota."); process.exitCode = 1; }
}
main().catch(() => { console.error("Provider check failed."); process.exitCode = 1; });
