// Calls to the neighbourhood service through the same-origin Next proxy
// (/api/street/*), plus polling for AI jobs that outlast one request.

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown> | null;
  constructor(message: string, status: number, data: Record<string, unknown> | null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
  init: { signal?: AbortSignal } = {},
): Promise<T> {
  const res = await fetch(`/api/street/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: init.signal,
  });
  let data: Record<string, unknown> | null = null;
  if (res.status !== 204) {
    try {
      data = await res.json();
    } catch {
      // Hosting platforms return HTML error pages on gateway timeouts.
      throw new ApiError(
        res.ok
          ? "Unexpected response from the neighbourhood service."
          : `Neighbourhood service is not responding (${res.status}).`,
        res.status,
        null,
      );
    }
  }
  if (!res.ok)
    throw new ApiError(
      typeof data?.message === "string" ? data.message : `Request failed (${res.status})`,
      res.status,
      data,
    );
  return data as T;
}

type JobReply = { status?: string; jobId?: string; message?: string };

/**
 * Sends a request that may return 202 {status:"pending", jobId} and polls
 * /ai/jobs/:id until it finishes (or `maxMs` passes).
 */
export async function apiJob<T>(
  path: string,
  body: unknown,
  { maxMs = 60000, intervalMs = 2000, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)) } = {},
): Promise<T> {
  const started = Date.now();
  let reply = await api<T & JobReply>(path, "POST", body);
  while (reply.status === "pending" && reply.jobId) {
    if (Date.now() - started > maxMs)
      throw new ApiError("AI assistance took too long. Please try again.", 504, null);
    await sleep(intervalMs);
    reply = await api<T & JobReply>(`ai/jobs/${reply.jobId}`);
  }
  return reply;
}
