// One Gemini client for every AI feature (category suggestions, report checks).
//
// Why it exists:
// - Google rejects requests from some server locations ("User location is not
//   supported", seen from Render Singapore). That error is permanent for the
//   server, so after one such failure we stop calling Gemini for a while and
//   fail fast with a clear diagnostic instead of making every user wait.
// - Netlify ends proxied requests after about 10 s, so callers pass a time
//   budget and long work runs in background jobs (see aiJobs.js).
// - Fast server errors (5xx, connection resets) get one retry; a missing or
//   unsupported model moves on to GEMINI_FALLBACK_MODEL if it is set.
// Nothing here logs keys, prompts, photos or provider messages.
const axios = require("axios");

const DEFAULT_BASE = "https://generativelanguage.googleapis.com";
const PERMANENT = new Set(["REGION_UNSUPPORTED", "KEY_INVALID", "PROJECT_ACCESS"]);
// Only fast server-side failures are retried. Timeouts and 429s are not:
// a retry would spend quota and the time budget without likely success.
const RETRYABLE_STATUS = new Set([500, 502, 503, 504]);
const NETWORK_CODES = ["ECONNABORTED", "ETIMEDOUT", "ENOTFOUND", "ECONNRESET", "ERR_NETWORK", "ERR_CANCELED"];

const state = {
  blockedUntil: 0,
  blockedReason: null,
  consecutiveFailures: 0,
  lastError: null, // { code, at }
  lastSuccessAt: null,
  lastModel: null,
};

function config() {
  const key = process.env.GEMINI_API_KEY?.trim() || "";
  const models = [process.env.GEMINI_MODEL, process.env.GEMINI_FALLBACK_MODEL]
    .map((m) => m?.trim())
    .filter((m, i, all) => m && /^[a-zA-Z0-9.-]+$/.test(m) && all.indexOf(m) === i);
  let base = DEFAULT_BASE;
  try {
    // Optional: route through a gateway/proxy in a supported region.
    const url = new URL(process.env.GEMINI_BASE_URL?.trim() || DEFAULT_BASE);
    if (url.protocol === "https:") base = url.origin + url.pathname.replace(/\/$/, "");
  } catch {
    /* keep default */
  }
  return { key, models, base };
}

/** Maps a failed request to a short, fixed diagnostic code. */
function classify(err) {
  const status = Number.isInteger(err?.response?.status) ? err.response.status : null;
  const providerError = err?.response?.data?.error;
  const message = typeof providerError?.message === "string" ? providerError.message : "";
  const reasons = Array.isArray(providerError?.details) ? providerError.details.map((d) => d?.reason) : [];
  if (status === 400 || status === 403 || status === 412) {
    if (/location.*not supported|country.*not supported|region.*not supported/i.test(message)) return "REGION_UNSUPPORTED";
    if (reasons.includes("API_KEY_INVALID") || /API key not valid|API key expired/i.test(message)) return "KEY_INVALID";
    if (/billing|free tier|permission|has not been used|disabled/i.test(message)) return "PROJECT_ACCESS";
    if (/thinking/i.test(message)) return "THINKING_CONFIG";
    if (/schema|responseMimeType|response_schema/i.test(message)) return "OUTPUT_CONFIG";
    if (/image|inline_data|inlineData|mime/i.test(message)) return "IMAGE_UNSUPPORTED";
    return "REQUEST_INVALID";
  }
  if (status === 404) return "MODEL_NOT_FOUND";
  if (status === 429) return "RATE_LIMITED";
  if (status) return `HTTP_${status}`;
  if (err?.code && NETWORK_CODES.includes(err.code)) return err.code === "ERR_CANCELED" ? "ECONNABORTED" : err.code;
  if (err?.diagnostic) return err.diagnostic;
  return "REQUEST_FAILED";
}

function aiError(code) {
  return Object.assign(new Error("AI assistance is unavailable"), { status: 503, aiDiagnostic: code });
}

function record(code) {
  state.lastError = { code, at: new Date().toISOString() };
  state.consecutiveFailures += 1;
  if (PERMANENT.has(code)) {
    // Region/key/project problems won't fix themselves within seconds.
    state.blockedUntil = Date.now() + 10 * 60000;
    state.blockedReason = code;
  } else if (state.consecutiveFailures >= 5) {
    state.blockedUntil = Date.now() + 2 * 60000;
    state.blockedReason = code;
  }
  console.warn("[Gemini]", JSON.stringify({ code, failures: state.consecutiveFailures }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Keeps "thinking" short: classification and checks don't need long
 * reasoning, and full thinking can take longer than the time budget
 * (seen as ECONNABORTED). If a model rejects these settings, the call is
 * retried once without them.
 */
function thinkingFor(model) {
  if (/^gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 };
  if (/^gemini-2\.5-pro/.test(model)) return { thinkingBudget: 128 };
  if (/^gemini-3/.test(model)) return { thinkingLevel: "LOW" };
  return null;
}

/**
 * Calls generateContent and returns the parsed JSON object.
 * @param {object} o
 * @param {string} o.system   System instruction.
 * @param {object[]} o.parts  User content parts (text and optional inlineData).
 * @param {object} o.schema   Gemini responseSchema.
 * @param {number} [o.budgetMs=8000] Total time allowed, including retries.
 */
async function generateJson({ system, parts, schema, budgetMs = 8000, temperature = 0.1 }) {
  const { key, models, base } = config();
  if (!key || !models.length) throw aiError("NOT_CONFIGURED");
  if (Date.now() < state.blockedUntil) throw aiError(state.blockedReason || "UNAVAILABLE");
  const deadline = Date.now() + budgetMs;
  let lastCode = "REQUEST_FAILED";
  let thinking = true;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const remaining = deadline - Date.now();
      if (remaining < 1500) {
        const code = lastCode === "REQUEST_FAILED" ? "ECONNABORTED" : lastCode;
        record(code);
        throw aiError(code);
      }
      try {
        const { data } = await axios.post(
          `${base}/v1beta/models/${model}:generateContent`,
          {
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: "user", parts }],
            generationConfig: {
              maxOutputTokens: 2048,
              temperature,
              ...(thinking && thinkingFor(model) ? { thinkingConfig: thinkingFor(model) } : {}),
              responseMimeType: "application/json",
              responseSchema: schema,
            },
          },
          {
            timeout: remaining - 200,
            maxRedirects: 0,
            maxContentLength: 65536,
            headers: { "x-goog-api-key": key },
          },
        );
        const candidate = data?.candidates?.[0];
        if (candidate?.finishReason !== "STOP")
          throw Object.assign(new Error("incomplete"), { diagnostic: candidate?.finishReason ? `FINISH_${candidate.finishReason}` : "INVALID_OUTPUT" });
        const textOut = (candidate.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || "").join("");
        let parsed;
        try {
          parsed = JSON.parse(textOut);
        } catch {
          throw Object.assign(new Error("bad json"), { diagnostic: "INVALID_OUTPUT" });
        }
        state.consecutiveFailures = 0;
        state.lastSuccessAt = new Date().toISOString();
        state.lastModel = model;
        state.blockedUntil = 0;
        state.blockedReason = null;
        return { data: parsed, model };
      } catch (err) {
        lastCode = classify(err);
        if (PERMANENT.has(lastCode)) {
          record(lastCode);
          throw aiError(lastCode);
        }
        if (lastCode === "THINKING_CONFIG" && thinking) {
          thinking = false; // model rejects thinking settings: retry without
          continue;
        }
        if (lastCode === "MODEL_NOT_FOUND" || lastCode === "OUTPUT_CONFIG" || lastCode === "IMAGE_UNSUPPORTED") break; // try next model
        const transient = RETRYABLE_STATUS.has(err?.response?.status) || err?.code === "ECONNRESET";
        if (!transient) break;
        if (attempt === 0) await sleep(Math.min(800, Math.max(0, deadline - Date.now() - 2000)));
      }
    }
  }
  record(lastCode);
  throw aiError(lastCode);
}

/** Safe summary for /api/ai/status and logs. */
function status() {
  const { key, models, base } = config();
  const blocked = Date.now() < state.blockedUntil;
  return {
    configured: !!key && models.length > 0,
    models,
    customEndpoint: base !== DEFAULT_BASE,
    state: !key || !models.length ? "not_configured" : blocked ? "blocked" : state.lastError && !state.lastSuccessAt ? "degraded" : "ok",
    blockedReason: blocked ? state.blockedReason : null,
    retryAfterSeconds: blocked ? Math.ceil((state.blockedUntil - Date.now()) / 1000) : 0,
    lastError: state.lastError,
    lastSuccessAt: state.lastSuccessAt,
    lastModel: state.lastModel,
    hint:
      state.blockedReason === "REGION_UNSUPPORTED" || state.lastError?.code === "REGION_UNSUPPORTED"
        ? "Google rejected this server's location. Deploy the backend in a US or EU region (for example Render Oregon) or set GEMINI_BASE_URL to a gateway in a supported region."
        : null,
  };
}

/** Test helper: reset breaker state. */
function _reset() {
  Object.assign(state, { blockedUntil: 0, blockedReason: null, consecutiveFailures: 0, lastError: null, lastSuccessAt: null, lastModel: null });
}

module.exports = { generateJson, status, classify, thinkingFor, _reset, PERMANENT };
