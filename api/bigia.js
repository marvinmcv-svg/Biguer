/* POST /api/bigia — BigIA ordering assistant. Tool-calling agent loop, streams NDJSON events.
 * Body: { messages: [{role, content}], state, channel: "text" | "voice" } */
"use strict";
const Anthropic = require("@anthropic-ai/sdk");
const T = require("./_tools.js");
const { STATIC, liveContext } = require("./_prompt.js");
const backendLib = require("./_backend.js");
const CFG = require("../js/config.js");

const MAX_ROUNDS = 6;
const hits = new Map(); // best-effort per-IP rate limit (15/min per warm instance)
function limited(ip) {
  const now = Date.now(), arr = (hits.get(ip) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(ip, arr); return arr.length > 15;
}

function toApiMessages(raw) {
  const list = (Array.isArray(raw) ? raw : []).slice(-16)
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }));
  while (list.length && list[0].role !== "user") list.shift();
  const out = [];
  list.forEach((m) => { const last = out[out.length - 1]; if (last && last.role === m.role) last.content += `\n${m.content}`; else out.push(m); });
  return out;
}

async function handler(req, res) {
  if (req.method !== "POST") { res.statusCode = 405; res.setHeader("Allow", "POST"); return res.end(JSON.stringify({ error: "method_not_allowed" })); }
  if (!process.env.ANTHROPIC_API_KEY) { res.statusCode = 503; res.setHeader("Content-Type", "application/json"); return res.end(JSON.stringify({ error: "not_configured" })); }
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "?").split(",")[0].trim();
  if (limited(ip)) { res.statusCode = 429; return res.end(JSON.stringify({ error: "rate_limited" })); }

  let body = req.body;
  if (!body || typeof body !== "object") { try { body = JSON.parse(await readBody(req)); } catch { body = {}; } }
  const channel = body.channel === "voice" ? "voice" : "text";
  const messages = toApiMessages(body.messages);
  if (!messages.length) { res.statusCode = 400; return res.end(JSON.stringify({ error: "empty" })); }

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const send = (ev) => res.write(JSON.stringify(ev) + "\n");

  const sess = T.createSession(body.state, { backend: backendLib.make(), siteUrl: process.env.SITE_URL || CFG.siteUrl, onEvent: send });
  const tokenAtStart = sess.state.stage === "awaiting_confirmation" ? sess.state.token : null;
  const lastUser = messages[messages.length - 1].role === "user" ? messages[messages.length - 1].content : "";
  const saidYes = !!tokenAtStart && T.isYes(lastUser);

  try {
    // Guard 1: confirmation is enforced by the server, before the model runs.
    if (saidYes) {
      const r = await T.runTool("place_order", { token: tokenAtStart }, sess);
      if (r.placed || r.already_placed) sess.placedThisTurn = r.id;
      else messages.push({ role: "user", content: `[sistema] No se pudo enviar el pedido: ${r.error}` });
    }

    const client = new Anthropic();
    const textModel = process.env.BIGIA_MODEL || "claude-sonnet-5-5";
    const voiceModel = process.env.BIGIA_VOICE_MODEL || "claude-haiku-5-5";
    const model = channel === "voice" ? voiceModel : textModel;
    const convo = messages.slice();
    let wroteText = "";

    for (let round = 0; round < MAX_ROUNDS; round++) {
      const params = {
        model,
        max_tokens: 4096,
        output_config: { effort: "low" }, // chat: short answers, tools do the work
        system: [
          { type: "text", text: STATIC, cache_control: { type: "ephemeral" } },
          { type: "text", text: liveContext(sess, channel) },
        ],
        tools: T.TOOLS,
        messages: convo,
      };
      // Server-side refusal fallback where the model supports it (Sonnet 5.5): routes by refusal category.
      if (/^claude-(sonnet-5-5|opus-5-5)/.test(model)) { params.betas = ["server-side-fallback-2026-07-01"]; params.fallbacks = "default"; }

      if (round > 0 && wroteText && /[.!?…)]\s*$/.test(wroteText)) { send({ type: "text", text: "\n\n" }); wroteText += "\n\n"; }
      const stream = client.beta.messages.stream(params);
      for await (const ev of stream) {
        if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") { wroteText += ev.delta.text; send({ type: "text", text: ev.delta.text }); }
      }
      const msg = await stream.finalMessage();
      if (msg.stop_reason === "refusal") { send({ type: "text", text: "Mejor te paso con una persona de BIGUER para eso 🧡" }); await T.runTool("handoff_to_human", { reason: "consulta fuera de alcance" }, sess); break; }
      const calls = msg.content.filter((b) => b.type === "tool_use");
      if (msg.stop_reason !== "tool_use" || !calls.length) break;

      convo.push({ role: "assistant", content: msg.content });
      const results = [];
      for (const c of calls) {
        let out;
        if (c.name === "place_order") {
          // Guard 2: the model may only place after an explicit yes to an unchanged token.
          const ok = saidYes && tokenAtStart && c.input && c.input.token === tokenAtStart && !sess.placedThisTurn;
          out = sess.placedThisTurn ? { already_placed: true, id: sess.placedThisTurn } : ok ? await T.runTool("place_order", c.input, sess) : { error: "Todavía no hay un sí explícito del cliente a este resumen. Mostrá el resumen y esperá su respuesta." };
          if (out.placed) sess.placedThisTurn = out.id;
        } else {
          try { out = await T.runTool(c.name, c.input, sess); } catch (e) { out = { error: "Falló la herramienta." }; console.error(e); }
        }
        results.push({ type: "tool_result", tool_use_id: c.id, content: JSON.stringify(out), ...(out && out.error ? { is_error: true } : {}) });
      }
      convo.push({ role: "user", content: results });
    }
  } catch (e) {
    console.error(JSON.stringify({ evt: "bigia_error", message: String(e && e.message || e) }));
    send({ type: "error", kind: e && e.status === 429 ? "busy" : "server" });
  }
  send({ type: "state", state: sess.state });
  res.end();
}

function readBody(req) { return new Promise((ok, ko) => { let d = ""; req.on("data", (c) => { d += c; if (d.length > 200000) req.destroy(); }); req.on("end", () => ok(d)); req.on("error", ko); }); }

module.exports = handler;
module.exports.toApiMessages = toApiMessages;
