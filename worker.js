const MODEL_PATH = "/onnx-community/Kokoro-82M-ONNX/resolve/main/";

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Range, Content-Type",
    "Access-Control-Expose-Headers": "Accept-Ranges, Content-Length, Content-Range, ETag",
    "Cache-Control": "public, max-age=86400"
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/hf/")) {
      let upstreamPath = url.pathname.slice(3);
      // Accept the legacy path emitted by kokoro-js 1.2.1 for voice embeddings,
      // but serve the matching file from the canonical current model repository.
      const LEGACY_MODEL_PATH = "/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/";
      if (upstreamPath.startsWith(LEGACY_MODEL_PATH)) {
        upstreamPath = MODEL_PATH + upstreamPath.slice(LEGACY_MODEL_PATH.length);
      }
      if (!upstreamPath.startsWith(MODEL_PATH)) {
        return new Response("Model proxy only serves the configured public Kokoro model.", {
          status: 404,
          headers: { "Content-Type": "text/plain; charset=utf-8", ...corsHeaders(url.origin) }
        });
      }

      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders(url.origin) });
      }
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", {
          status: 405,
          headers: { Allow: "GET, HEAD, OPTIONS", ...corsHeaders(url.origin) }
        });
      }

      const upstream = new URL("https://huggingface.co");
      upstream.pathname = upstreamPath;
      upstream.search = url.search;

      const headers = new Headers(request.headers);
      for (const name of ["host", "origin", "cookie", "authorization", "referer"]) headers.delete(name);
      const init = { method: request.method, headers, redirect: "follow" };
      if (!headers.has("range")) init.cf = { cacheEverything: true, cacheTtl: 86400 };

      try {
        const response = await fetch(upstream.toString(), init);
        const out = new Headers(response.headers);
        for (const [key, value] of Object.entries(corsHeaders(url.origin))) out.set(key, value);
        out.delete("Set-Cookie");
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: out
        });
      } catch (error) {
        return new Response(`Unable to retrieve Kokoro model asset: ${error.message}`, {
          status: 502,
          headers: { "Content-Type": "text/plain; charset=utf-8", ...corsHeaders(url.origin) }
        });
      }
    }

    if (url.pathname === "/api/feedback") return handleFeedback(request, env);
    if (url.pathname === "/inbox") return handleInbox(request, env);

    return env.ASSETS.fetch(request);
  }
};

/* ---------- anonymous feedback ----------
   Messages are stored in the FEEDBACK KV namespace. Nothing about the sender is stored: no IP, no user agent, no name.
   (A short-lived hash of the IP is kept for 60 seconds only, to stop floods, and then expires.) */
const FB_ORIGINS = ["https://joelkaudzu9-ship-it.github.io"];
function fbCors(request) {
  const o = request.headers.get("Origin");
  const ok = o && (FB_ORIGINS.includes(o) || o === new URL(request.url).origin || /^http:\/\/localhost(:\d+)?$/.test(o));
  return { "Access-Control-Allow-Origin": ok ? o : FB_ORIGINS[0], "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" };
}
const json = (obj, status, extra) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });

async function handleFeedback(request, env) {
  const cors = fbCors(request);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "POST only" }, 405, cors);
  if (!env.FEEDBACK) return json({ error: "Inbox is not set up" }, 503, cors);
  let body; try { body = await request.json(); } catch { return json({ error: "Bad request" }, 400, cors); }
  const msg = typeof body.message === "string" ? body.message.trim().slice(0, 1000) : "";
  if (body.website) return json({ ok: true }, 200, cors);            // honeypot: bots fill hidden fields; pretend success
  if (msg.length < 3) return json({ error: "Too short" }, 400, cors);
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + "|bp-rate"));
  const rk = "rl:" + [...new Uint8Array(digest)].slice(0, 8).map(b => b.toString(16).padStart(2, "0")).join("");
  if (await env.FEEDBACK.get(rk)) return json({ error: "Slow down" }, 429, cors);
  await env.FEEDBACK.put(rk, "1", { expirationTtl: 60 });
  const id = "m:" + String(Date.now()).padStart(15, "0") + ":" + crypto.randomUUID().slice(0, 6);
  await env.FEEDBACK.put(id, msg);
  return json({ ok: true }, 200, cors);
}

const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const page = body => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Inbox</title><body style="font:16px system-ui;max-width:640px;margin:24px auto;padding:0 16px;background:#17100f;color:#f3e6c4">${body}`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

async function handleInbox(request, env) {
  const form = `<h2>Suggestion box</h2><form method="post"><input type="password" name="key" placeholder="Admin key" autofocus style="padding:10px;width:70%"> <button style="padding:10px">Open</button></form>`;
  if (request.method !== "POST") return page(form);
  const data = await request.formData(); const key = String(data.get("key") || "");
  if (!env.ADMIN_KEY || key.length !== env.ADMIN_KEY.length || ![...key].every((c, i) => c === env.ADMIN_KEY[i])) return page(form + "<p>Wrong key.</p>");
  const del = data.get("delete"); if (del && String(del).startsWith("m:")) await env.FEEDBACK.delete(String(del));
  const list = await env.FEEDBACK.list({ prefix: "m:", limit: 500 });
  const items = [];
  for (const k of list.keys.slice().reverse()) {
    const text = await env.FEEDBACK.get(k.name); const ts = Number(k.name.split(":")[1]);
    items.push(`<div style="border:1px solid #5a4a2a;border-radius:10px;padding:12px;margin:12px 0"><small>${new Date(ts).toUTCString()}</small><p style="white-space:pre-wrap;margin:.5em 0">${esc(text || "")}</p><form method="post"><input type="hidden" name="key" value="${esc(key)}"><button name="delete" value="${esc(k.name)}">Delete</button></form></div>`);
  }
  return page(`<h2>${items.length} message${items.length === 1 ? "" : "s"}</h2>${items.join("") || "<p>Nothing yet.</p>"}<form method="post"><input type="hidden" name="key" value="${esc(key)}"><button>Refresh</button></form>`);
}
