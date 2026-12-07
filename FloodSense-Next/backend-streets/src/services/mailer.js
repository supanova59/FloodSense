// Email delivery for weather alerts.
//
// Render's free web services block outbound SMTP (ports 25, 465, 587), so the
// default is an HTTPS email API, which works on any host:
//   EMAIL_PROVIDER=brevo   BREVO_API_KEY=...   (free tier: 300 emails/day)
//   EMAIL_PROVIDER=resend  RESEND_API_KEY=...  (needs a verified domain)
// SMTP (for example Gmail with an app password) works on paid Render plans,
// other hosts or locally:
//   EMAIL_PROVIDER=smtp SMTP_HOST=smtp.gmail.com SMTP_PORT=465
//   SMTP_USER=you@gmail.com SMTP_PASS=<16-character app password>
// Always set EMAIL_FROM, e.g. "FloodSense <alerts@example.com>" (for Gmail it
// must be the Gmail address). With no provider configured, emails are skipped.
const axios = require("axios");
const net = require("net");
const tls = require("tls");

function parseFrom(value) {
  const m = String(value || "").match(/^\s*(?:"?([^"<]*?)"?\s*)?<([^<>\s]+@[^<>\s]+)>\s*$|^\s*([^<>\s]+@[^<>\s]+)\s*$/);
  if (!m) return null;
  return { name: (m[1] || "FloodSense").trim(), email: m[2] || m[3] };
}

function provider() {
  const p = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
  const from = parseFrom(process.env.EMAIL_FROM);
  if (!from) return { id: "none", reason: "EMAIL_FROM not set" };
  if (p === "brevo" && process.env.BREVO_API_KEY) return { id: "brevo", from };
  if (p === "resend" && process.env.RESEND_API_KEY) return { id: "resend", from };
  if (p === "smtp" && process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) return { id: "smtp", from };
  return { id: "none", reason: p ? `${p} is missing credentials` : "EMAIL_PROVIDER not set" };
}

const header = (v) => String(v).replace(/[\r\n]+/g, " ").slice(0, 200);

// ---------- Minimal SMTP client (implicit TLS on 465, or plain for tests) ----------
function smtpSend({ host, port, secure, user, pass, from, to, subject, text, html, timeoutMs = 15000, connect }) {
  return new Promise((resolve, reject) => {
    const socket = connect
      ? connect()
      : secure
        ? tls.connect({ host, port, servername: host })
        : net.connect({ host, port });
    socket.setTimeout(timeoutMs, () => socket.destroy(Object.assign(new Error("SMTP timeout"), { code: "ETIMEDOUT" })));
    let buffer = "";
    let waiting = null;
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => {
      buffer += chunk;
      // A reply is complete when its last line has "NNN " (space after code).
      const lines = buffer.split("\r\n");
      const done = lines.slice(0, -1).find((l) => /^\d{3} /.test(l));
      if (done && waiting) {
        const reply = buffer;
        buffer = "";
        const w = waiting;
        waiting = null;
        w(reply);
      }
    });
    socket.on("error", reject);
    const expect = (codes) =>
      new Promise((ok, fail) => {
        waiting = (reply) => {
          const code = Number(reply.match(/(\d{3}) [^\r\n]*\r\n$/)?.[1] || reply.slice(0, 3));
          codes.includes(code) ? ok(reply) : fail(Object.assign(new Error(`SMTP ${code}`), { code: `SMTP_${code}` }));
        };
      });
    const send = (line, codes) => {
      const p = expect(codes);
      socket.write(`${line}\r\n`);
      return p;
    };
    const b64 = (v) => Buffer.from(v).toString("base64");
    const boundary = `fs-${Date.now().toString(36)}`;
    const message = [
      `From: ${header(from.name)} <${from.email}>`,
      `To: <${to}>`,
      `Subject: =?UTF-8?B?${b64(header(subject))}?=`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      b64(text).replace(/.{76}/g, "$&\r\n"),
      `--${boundary}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      b64(html).replace(/.{76}/g, "$&\r\n"),
      `--${boundary}--`,
    ].join("\r\n");
    (async () => {
      await expect([220]);
      await send(`EHLO floodsense`, [250]);
      await send("AUTH LOGIN", [334]);
      await send(b64(user), [334]);
      await send(b64(pass), [235]);
      await send(`MAIL FROM:<${from.email}>`, [250]);
      await send(`RCPT TO:<${to}>`, [250, 251]);
      await send("DATA", [354]);
      // Dot-stuffing per RFC 5321.
      await send(`${message.replace(/\r\n\./g, "\r\n..")}\r\n.`, [250]);
      socket.write("QUIT\r\n");
      socket.end();
      resolve({ id: "smtp" });
    })().catch((e) => {
      socket.destroy();
      reject(e);
    });
  });
}

/** Sends one email. Resolves {sent:false} when no provider is configured. */
async function sendEmail({ to, subject, text, html }) {
  if (typeof to !== "string" || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)) throw new Error("Invalid recipient");
  const p = provider();
  if (p.id === "none") return { sent: false, reason: p.reason };
  try {
    if (p.id === "brevo") {
      await axios.post(
        "https://api.brevo.com/v3/smtp/email",
        { sender: p.from, to: [{ email: to }], subject: header(subject), textContent: text, htmlContent: html },
        { headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json" }, timeout: 10000, maxRedirects: 0 },
      );
    } else if (p.id === "resend") {
      await axios.post(
        "https://api.resend.com/emails",
        { from: `${p.from.name} <${p.from.email}>`, to: [to], subject: header(subject), text, html },
        { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, timeout: 10000, maxRedirects: 0 },
      );
    } else {
      const port = Number(process.env.SMTP_PORT || 465);
      await smtpSend({
        host: process.env.SMTP_HOST,
        port,
        secure: port === 465,
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
        from: p.from,
        to,
        subject,
        text,
        html,
      });
    }
    return { sent: true, provider: p.id };
  } catch (err) {
    const status = Number.isInteger(err.response?.status) ? err.response.status : null;
    console.warn("[Mailer]", JSON.stringify({ provider: p.id, status, code: typeof err.code === "string" ? err.code.slice(0, 20) : null }));
    return { sent: false, reason: status ? `HTTP_${status}` : err.code || "SEND_FAILED" };
  }
}

module.exports = { sendEmail, provider, smtpSend, parseFrom };
