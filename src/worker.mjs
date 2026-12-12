/* Cloudflare Worker entry: static files come from Workers Static Assets;
 * /api/bigia runs the same Node-style handler used on Vercel through a tiny req/res adapter.
 * Secrets (ANTHROPIC_API_KEY, SUPABASE_*) are read from Worker secrets via process.env (nodejs_compat). */
import handler from "../api/bigia.js";

function adapt(request, body) {
  const headers = {};
  request.headers.forEach((v, k) => { headers[k] = v; });
  headers["x-forwarded-for"] = request.headers.get("cf-connecting-ip") || headers["x-forwarded-for"] || "?";
  const req = { method: request.method, headers, body, socket: {} };
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter(), enc = new TextEncoder();
  let resolveHead; const head = new Promise((r) => { resolveHead = r; });
  const res = {
    statusCode: 200, _h: new Headers(), _sent: false,
    setHeader(k, v) { this._h.set(k, v); },
    _start() { if (!this._sent) { this._sent = true; resolveHead(); } },
    write(chunk) { this._start(); writer.write(typeof chunk === "string" ? enc.encode(chunk) : chunk); return true; },
    end(chunk) { if (chunk != null) this.write(chunk); this._start(); writer.close(); },
  };
  return { req, res, head, readable };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/bigia") {
      let body = {};
      if (request.method === "POST") { try { body = JSON.parse((await request.text()).slice(0, 200000)); } catch { body = {}; } }
      const { req, res, head, readable } = adapt(request, body);
      const done = Promise.resolve(handler(req, res)).catch((e) => {
        console.error(JSON.stringify({ evt: "worker_error", message: String(e && e.message || e) }));
        if (!res._sent) { res.statusCode = 500; res.end(JSON.stringify({ error: "server" })); }
      });
      ctx.waitUntil(done);
      await Promise.race([head, done]);
      return new Response(readable, { status: res.statusCode, headers: res._h });
    }
    return env.ASSETS.fetch(request);
  },
};
