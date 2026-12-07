import { NextRequest, NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookieName = "floodsense_session";
const hintCookie = "floodsense_signed_in";
async function proxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path } = await context.params;
  if (!path.every((p) => /^[a-zA-Z0-9-]+$/.test(p)))
    return NextResponse.json({ message: "Invalid endpoint" }, { status: 400 });
  const endpoint = path.join("/");
  const writable = req.method !== "GET";
  // Next may normalize its internal URL to localhost; use the actual request host.
  const expectedOrigin = `${req.nextUrl.protocol}//${req.headers.get("host")}`;
  if (writable && req.headers.get("origin") !== expectedOrigin)
    return NextResponse.json(
      { message: "Same-origin request required" },
      { status: 403 },
    );
  const base = process.env.BACKEND_URL;
  if (!base)
    return NextResponse.json(
      {
        message:
          "Neighbourhood service is not connected yet. Please try again later.",
      },
      { status: 503 },
    );
  try {
    const url = new URL(base);
    if (!["http:", "https:"].includes(url.protocol))
      throw new Error("Invalid backend URL");
    url.pathname = `${url.pathname.replace(/\/$/, "")}/api/${endpoint}`;
    url.search = "";
    url.hash = "";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    const token = req.cookies.get(cookieName)?.value;
    if (token) headers.Authorization = `Bearer ${token}`;
    const body = writable ? await req.text() : undefined;
    // Report submissions and checks may include one compressed photo.
    const limit =
      req.method === "POST" && ["reports", "ai/verify"].includes(endpoint)
        ? 1300 * 1024
        : 16384;
    if (body && Buffer.byteLength(body) > limit)
      return NextResponse.json(
        { message: "Request too large" },
        { status: 413 },
      );
    const upstream = await fetch(url, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      // Netlify ends function calls after about 10 seconds, so the proxy must
      // answer first. Slow AI work continues on the backend as a job that the
      // browser polls (ai/jobs/:id); the backend answers AI requests within ~7 s.
      signal: AbortSignal.timeout(9000),
    });
    const data = upstream.status === 204 ? null : await upstream.json();
    const sessionToken = data?.token;
    if (data && typeof data === "object") delete data.token;
    const response =
      upstream.status === 204
        ? new NextResponse(null, { status: 204 })
        : NextResponse.json(data, { status: upstream.status });
    response.headers.set("Cache-Control", "no-store");
    if (
      upstream.ok &&
      ["auth/login", "auth/register"].includes(endpoint) &&
      typeof sessionToken === "string"
    )
      response.cookies.set(cookieName, sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
        maxAge: 8 * 3600,
      });
    if (
      upstream.ok &&
      ["auth/login", "auth/register"].includes(endpoint) &&
      typeof sessionToken === "string"
    )
      // Non-secret hint readable by the page, so it only calls auth/me when a
      // session exists. The session itself stays in the HttpOnly cookie.
      response.cookies.set(hintCookie, "1", {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        path: "/",
        maxAge: 8 * 3600,
      });
    if (endpoint === "auth/logout" || upstream.status === 401) {
      response.cookies.delete(cookieName);
      response.cookies.delete(hintCookie);
    }
    return response;
  } catch {
    return NextResponse.json(
      { message: "Backend unreachable. Please retry later." },
      { status: 502 },
    );
  }
}
export { proxy as GET, proxy as POST, proxy as PATCH, proxy as PUT };
