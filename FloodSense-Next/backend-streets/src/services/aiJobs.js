// Short-lived background jobs for AI calls. The HTTP request waits a few
// seconds; if the work is not done it returns a job id and the browser polls.
// This keeps every response well under Netlify's ~10 s proxy limit even when
// Gemini is slow. Jobs live in memory for 10 minutes (single instance).
const crypto = require("crypto");

const jobs = new Map();
const TTL = 10 * 60000;
const MAX = 500;

function prune() {
  const now = Date.now();
  for (const [id, job] of jobs) if (now - job.createdAt > TTL) jobs.delete(id);
  while (jobs.size > MAX) jobs.delete(jobs.keys().next().value);
}

function publicJob(id, job) {
  if (job.state === "done") return { status: "done", jobId: id, ...job.result };
  if (job.state === "failed")
    return { status: "failed", jobId: id, message: job.error.message, aiDiagnostic: job.error.aiDiagnostic || null };
  return { status: "pending", jobId: id };
}

/** Starts `work` and waits up to `waitMs` for it. `owner` limits who can read the result. */
async function startJob(work, { owner = null, waitMs = 7000 } = {}) {
  prune();
  const id = crypto.randomBytes(16).toString("hex");
  const job = { state: "pending", owner, createdAt: Date.now(), result: null, error: null };
  jobs.set(id, job);
  const done = Promise.resolve()
    .then(work)
    .then(
      (result) => Object.assign(job, { state: "done", result }),
      (err) =>
        Object.assign(job, {
          state: "failed",
          error: { message: err?.status && err.status < 500 ? err.message : "AI assistance is unavailable", aiDiagnostic: err?.aiDiagnostic },
        }),
    );
  await Promise.race([done, new Promise((r) => setTimeout(r, waitMs))]);
  return publicJob(id, job);
}

function getJob(id, owner = null) {
  if (typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id)) return null;
  const job = jobs.get(id);
  if (!job || (job.owner && job.owner !== owner)) return null;
  return publicJob(id, job);
}

module.exports = { startJob, getJob, _jobs: jobs };
