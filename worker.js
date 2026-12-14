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
    if (url.pathname.startsWith("/api/league")) return handleLeague(request, env, url);
    if (url.pathname === "/api/ping") return handlePing(request, env);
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
  return { "Access-Control-Allow-Origin": ok ? o : FB_ORIGINS[0], "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Vary": "Origin" };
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

/* ---------- anonymous play counts ----------
   The game sends tiny background pings (open / start / finish). A ping holds a random device id made on the player's
   device (not linked to a name, phone number or account), the game mode, the score and the country Cloudflare sees.
   It is stored in D1 and shown on /inbox. Failures are ignored by the game, so play is never interrupted. */
const PING_EVENTS = new Set(["open", "start", "finish"]), PING_MODES = new Set(["daily", "duel", "extra", "practice"]);
const tableReady = new WeakSet(), leagueReady = new WeakSet();   // per database handle, so a fresh database always gets its tables
async function ensureTable(env) {
  if (tableReady.has(env.DB)) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS events (ts INTEGER NOT NULL, dev TEXT NOT NULL, ev TEXT NOT NULL, mode TEXT, score INTEGER, course TEXT, country TEXT)").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS events_ts ON events (ts)").run();
  tableReady.add(env.DB);
}
async function handlePing(request, env) {
  const cors = fbCors(request);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST" || !env.DB) return new Response(null, { status: 204, headers: cors });
  let b; try { b = JSON.parse(await request.text()); } catch { return new Response(null, { status: 204, headers: cors }); }
  if (!b || !PING_EVENTS.has(b.e) || typeof b.d !== "string" || !/^[a-z0-9-]{8,40}$/.test(b.d)) return new Response(null, { status: 204, headers: cors });
  const mode = PING_MODES.has(b.m) ? b.m : null, score = Number.isInteger(b.s) && b.s >= 0 && b.s <= 10 ? b.s : null;
  const course = typeof b.c === "string" ? b.c.replace(/[^A-Za-z ]/g, "").slice(0, 24) || null : null;
  const country = request.cf && typeof request.cf.country === "string" ? request.cf.country : null;
  try { await ensureTable(env); await env.DB.prepare("INSERT INTO events (ts, dev, ev, mode, score, course, country) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(Date.now(), b.d, b.e, mode, b.e === "finish" ? score : null, course, country).run(); } catch {}
  return new Response(null, { status: 204, headers: cors });
}
const DAY_SQL = "strftime('%Y-%m-%d', ts / 1000, 'unixepoch')";
async function statsHtml(env, now = Date.now()) {
  if (!env.DB) return "<p>Play counts are not set up (no D1 database bound).</p>";
  await ensureTable(env);
  const q = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results || [];
  const one = async (sql, ...a) => (await q(sql, ...a))[0] || {};
  const t0 = now - (now % 86400000), w0 = t0 - 6 * 86400000;
  const [all, today, week, live, again, evAll, evToday, daily, modes, countries, hours] = await Promise.all([
    one("SELECT COUNT(DISTINCT dev) n FROM events"), one("SELECT COUNT(DISTINCT dev) n FROM events WHERE ts >= ?", t0), one("SELECT COUNT(DISTINCT dev) n FROM events WHERE ts >= ?", w0),
    one("SELECT COUNT(DISTINCT dev) n FROM events WHERE ts >= ?", now - 5 * 60000),
    one(`SELECT COUNT(*) n FROM (SELECT dev FROM events GROUP BY dev HAVING COUNT(DISTINCT ${DAY_SQL}) > 1)`),
    one("SELECT SUM(ev = 'open') opens, SUM(ev = 'start') starts, SUM(ev = 'finish') finishes FROM events"),
    one("SELECT SUM(ev = 'open') opens, SUM(ev = 'start') starts, SUM(ev = 'finish') finishes FROM events WHERE ts >= ?", t0),
    q(`SELECT ${DAY_SQL} d, COUNT(DISTINCT dev) players, SUM(ev = 'start') starts, SUM(ev = 'finish') finishes, ROUND(AVG(CASE WHEN ev = 'finish' THEN score END), 1) avg FROM events WHERE ts >= ? GROUP BY d ORDER BY d DESC`, now - 13 * 86400000),
    q("SELECT mode, COUNT(*) n, ROUND(AVG(score), 1) avg FROM events WHERE ev = 'finish' GROUP BY mode ORDER BY n DESC"),
    q("SELECT COALESCE(country, '?') c, COUNT(DISTINCT dev) n FROM events GROUP BY c ORDER BY n DESC LIMIT 8"),
    q("SELECT CAST(strftime('%H', ts / 1000, 'unixepoch') AS INTEGER) h, COUNT(*) n FROM events WHERE ev = 'start' AND ts >= ? GROUP BY h ORDER BY n DESC LIMIT 3", w0)
  ]);
  const n = v => Number(v || 0), tile = (v, l, cls = "") => `<div class="tile ${cls}"><b>${v}</b><span>${l}</span></div>`;
  const tbl = (head, rows) => rows.length ? `<div class="card"><table><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr>${rows.join("")}</table></div>` : `<div class="card" style="color:var(--mut)">Nothing yet.</div>`;
  const td = (...c) => "<tr>" + c.map(x => `<td>${x}</td>`).join("") + "</tr>";
  let names; try { names = new Intl.DisplayNames(["en"], { type: "region" }); } catch { names = null; }
  const flag = c => /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map(ch => 127397 + ch.charCodeAt(0))) : "🌍";
  const cname = c => { try { return (names && /^[A-Z]{2}$/.test(c) && names.of(c)) || c; } catch { return c; } };
  const byDay = new Map(daily.map(r => [r.d, r])), bars = [];
  for (let k = 13; k >= 0; k--) { const d = new Date(now - k * 86400000).toISOString().slice(0, 10), r = byDay.get(d), v = r ? n(r.players) : 0; bars.push({ d, v }); }
  const max = Math.max(1, ...bars.map(x => x.v));
  const chart = `<div class="card"><div class="bars">${bars.map(x => `<div class="bar" title="${x.d}: ${x.v} devices"><em>${x.v || ""}</em><i style="height:${Math.round(x.v / max * 86)}%"></i><small>${x.d.slice(8)}</small></div>`).join("")}</div></div>`;
  const modeName = { daily: "Daily lecture", extra: "Extra lecture", duel: "Challenge", practice: "Practice" };
  return `<div class="row"><div><h1>Professor's office</h1><p class="sub">Who has been to class. All anonymous.</p></div></div>
<div class="tiles">${tile(n(live.n), "playing in the last 5 minutes", "live")}${tile(n(today.n), "devices today")}${tile(n(week.n), "devices, last 7 days")}${tile(n(all.n), "devices ever")}${tile(n(again.n), "came back another day")}</div>
<h2>Lectures</h2>
<div class="tiles">${tile(n(evToday.starts), "started today")}${tile(n(evToday.finishes), "finished today")}${tile(n(evAll.starts), "started, all time")}${tile(n(evAll.finishes), "finished, all time")}${tile(n(evAll.opens), "opens, all time")}</div>
<h2>Devices per day (UTC)</h2>${chart}
<h2>Finished lectures by type</h2>${tbl(["Type", "Finished", "Avg score"], modes.map(r => td(esc(modeName[r.mode] || r.mode || "?"), n(r.n), r.avg == null ? "-" : r.avg)))}
<h2>Where they are (country)</h2>${tbl(["Country", "Devices"], countries.map(r => td(`${flag(r.c)} ${esc(cname(r.c))}`, n(r.n))))}
<p class="note">Busiest hours, last 7 days (UTC; Malawi is UTC+2): ${hours.map(r => String(r.h).padStart(2, "0") + ":00").join(", ") || "none yet"}.<br>Devices are counted by a random id stored on each phone. No names or accounts, so this shows how many people, never who. One person on two phones counts twice; clearing browser data makes a new device. Country comes from the network, so a VPN or some mobile carriers can show the wrong one.</p>`;
}

/* ---------- campus league (opt-in) ----------
   Players who join pick a nickname and a department. Only the daily lecture counts (everyone has the same ten claims):
   points = the sum of daily scores for the week (Monday to Sunday, UTC). Scores are sanity-checked on the server
   (one per device per day, 0 to 10, a daily lecture must have been started at least 20 seconds earlier) but the
   claims are still in the browser, so this is bragging-rights grade, not tamper-proof. */
const LAUNCH_MS = Date.UTC(2026, 11, 12), DAY_MS = 864e5;
const DEPTS = ["Medicine", "Dentistry", "Pharmacy", "Medical Laboratory Sciences", "Biomedical Sciences", "Physiotherapy", "Occupational Therapy", "Nutrition and Dietetics", "Nursing and Midwifery", "Health Management", "Other"];
const BAD = ["fuck", "shit", "bitch", "dick", "cock", "pussy", "whore", "slut", "rape", "nazi", "nigg", "cunt", "porn", "sex", "kill", "admin", "professor"];
const utcDay = (now = Date.now()) => Math.floor((now - LAUNCH_MS) / DAY_MS);
const weekOf = day => { const d = new Date(LAUNCH_MS + day * DAY_MS); return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY_MS).toISOString().slice(0, 10); };
async function ensureLeague(env) {
  if (leagueReady.has(env.DB)) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS league_players (dev TEXT PRIMARY KEY, nick TEXT NOT NULL, nick_lc TEXT NOT NULL UNIQUE, dept TEXT NOT NULL, ts INTEGER NOT NULL)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS league_scores (dev TEXT NOT NULL, day INTEGER NOT NULL, week TEXT NOT NULL, score INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY (dev, day))").run();
  await ensureTable(env); leagueReady.add(env.DB);
}
const cleanNick = s => typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "";
const nickOk = n => /^[A-Za-z0-9][A-Za-z0-9 _.-]{1,15}$/.test(n) && !BAD.some(b => n.toLowerCase().replace(/[^a-z]/g, "").includes(b));
async function handleLeague(request, env, url) {
  const cors = fbCors(request);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (!env.DB) return json({ error: "League is not set up" }, 503, cors);
  await ensureLeague(env);
  const q = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results || [];
  const now = Date.now(), today = utcDay(now), week = weekOf(today);
  const sub = url.pathname.replace(/^\/api\/league\/?/, "");
  const devOf = v => typeof v === "string" && /^[a-z0-9-]{8,40}$/.test(v) ? v : null;
  if (request.method === "POST") {
    let b; try { b = await request.json(); } catch { return json({ error: "Bad request" }, 400, cors); }
    const dev = devOf(b.d); if (!dev) return json({ error: "Bad request" }, 400, cors);
    if (sub === "join") {
      const nick = cleanNick(b.nick), dept = DEPTS.includes(b.dept) ? b.dept : null;
      if (!nickOk(nick)) return json({ error: "nick" }, 400, cors);
      if (!dept) return json({ error: "dept" }, 400, cors);
      if ((await q("SELECT COUNT(*) n FROM league_players"))[0].n >= 5000) return json({ error: "full" }, 503, cors);
      const mine = await q("SELECT nick FROM league_players WHERE dev = ?", dev);
      if (mine.length) { await env.DB.prepare("UPDATE league_players SET dept = ? WHERE dev = ?").bind(dept, dev).run(); return json({ ok: true, nick: mine[0].nick }, 200, cors); }
      try { await env.DB.prepare("INSERT INTO league_players (dev, nick, nick_lc, dept, ts) VALUES (?, ?, ?, ?, ?)").bind(dev, nick, nick.toLowerCase(), dept, now).run(); }
      catch { return json({ error: "taken" }, 409, cors); }
      return json({ ok: true, nick }, 200, cors);
    }
    if (sub === "score") {
      const score = b.score, day = b.day;
      if (!Number.isInteger(score) || score < 0 || score > 10 || day !== today) return json({ error: "Not accepted" }, 400, cors);
      if (!(await q("SELECT 1 x FROM league_players WHERE dev = ?", dev)).length) return json({ error: "Join first" }, 403, cors);
      const dayStart = LAUNCH_MS + today * DAY_MS;
      const started = await q("SELECT 1 x FROM events WHERE dev = ? AND ev = 'start' AND mode = 'daily' AND ts >= ? AND ts <= ? LIMIT 1", dev, dayStart, now - 20000);
      if (!started.length) return json({ error: "Not accepted" }, 400, cors);
      await env.DB.prepare("INSERT OR IGNORE INTO league_scores (dev, day, week, score, ts) VALUES (?, ?, ?, ?, ?)").bind(dev, today, week, score, now).run();
      return json({ ok: true }, 200, cors);
    }
    return json({ error: "Not found" }, 404, cors);
  }
  if (request.method !== "GET") return json({ error: "Not allowed" }, 405, cors);
  const dev = devOf(url.searchParams.get("d"));
  const top = await q("SELECT p.nick, p.dept, SUM(s.score) pts, COUNT(*) days FROM league_scores s JOIN league_players p ON p.dev = s.dev WHERE s.week = ? GROUP BY s.dev ORDER BY pts DESC, days ASC, MIN(s.ts) ASC LIMIT 20", week);
  const depts = await q("SELECT p.dept, COUNT(DISTINCT s.dev) players, ROUND(1.0 * SUM(s.score) / COUNT(DISTINCT s.dev), 1) avg FROM league_scores s JOIN league_players p ON p.dev = s.dev WHERE s.week = ? GROUP BY p.dept ORDER BY avg DESC, players DESC", week);
  const past = await q("SELECT s.week, p.nick, p.dept, SUM(s.score) pts FROM league_scores s JOIN league_players p ON p.dev = s.dev WHERE s.week < ? GROUP BY s.week, s.dev ORDER BY s.week DESC, pts DESC, COUNT(*) ASC, MIN(s.ts) ASC", week);
  const hall = [], seen = new Set(); for (const r of past) { if (seen.has(r.week)) continue; seen.add(r.week); hall.push(r); if (hall.length >= 8) break; }
  let me = null;
  if (dev) {
    const p = (await q("SELECT nick, dept FROM league_players WHERE dev = ?", dev))[0];
    if (p) {
      const row = (await q("SELECT SUM(score) pts, COUNT(*) days FROM league_scores WHERE dev = ? AND week = ?", dev, week))[0] || {}, pts = Number(row.pts || 0);
      const todayRow = (await q("SELECT score FROM league_scores WHERE dev = ? AND day = ?", dev, today))[0];
      const rank = pts > 0 ? Number((await q("SELECT COUNT(*) + 1 r FROM (SELECT dev, SUM(score) pts FROM league_scores WHERE week = ? GROUP BY dev) WHERE pts > ?", week, pts))[0].r) : null;
      me = { nick: p.nick, dept: p.dept, pts, days: Number(row.days || 0), rank, today: todayRow ? todayRow.score : null };
    }
  }
  const total = Number((await q("SELECT COUNT(DISTINCT dev) n FROM league_scores WHERE week = ?", week))[0].n);
  return json({ week, day: today, depts: DEPTS, total, top: top.map(r => ({ nick: r.nick, dept: r.dept, pts: Number(r.pts), days: Number(r.days) })), deptRank: depts.map(r => ({ dept: r.dept, players: Number(r.players), avg: Number(r.avg) })), hall: hall.map(r => ({ week: r.week, nick: r.nick, dept: r.dept, pts: Number(r.pts) })), me }, 200, { ...cors, "Cache-Control": "no-store" });
}

const esc = s => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CSS = `:root{--bg:#17100f;--card:#221915;--line:rgba(216,179,107,.28);--gold:#d8b36b;--cream:#f3e6c4;--mut:#bba47b}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(1200px 500px at 50% -10%,#2b1d14,#17100f 60%);color:var(--cream);font:16px/1.5 Georgia,'Times New Roman',serif;padding:20px 16px 60px}
.wrap{max-width:720px;margin:0 auto}h1{font-size:1.9rem;color:var(--gold);margin:.2em 0 0;letter-spacing:.01em}.sub{color:var(--mut);margin:0 0 18px;font-style:italic}
h2{font-size:.78rem;letter-spacing:.18em;text-transform:uppercase;color:var(--mut);font-weight:normal;margin:28px 0 10px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.tile{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px}
.tile b{display:block;font-size:2rem;line-height:1.1;color:var(--gold)}.tile span{color:var(--mut);font-size:.86rem}.tile.live b{color:#8fd19e}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px}
.bars{display:flex;align-items:flex-end;gap:5px;height:120px;padding-top:8px}.bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%;min-width:0}
.bar i{display:block;width:100%;background:linear-gradient(#e8cf92,#c79f58);border-radius:5px 5px 0 0;min-height:2px}.bar small{font-size:.62rem;color:var(--mut);margin-top:4px}.bar em{font-style:normal;font-size:.7rem;color:var(--cream)}
table{width:100%;border-collapse:collapse}th{text-align:left;font-weight:normal;color:var(--mut);font-size:.8rem;padding:6px 8px;border-bottom:1px solid var(--line)}td{padding:8px;border-bottom:1px solid rgba(216,179,107,.12)}tr:last-child td{border-bottom:0}td:not(:first-child),th:not(:first-child){text-align:right}
.msg{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin:10px 0}.msg small{color:var(--mut)}.msg p{margin:.5em 0 .7em;white-space:pre-wrap;font-size:1.05rem}
button{font:inherit;background:transparent;color:var(--gold);border:1px solid var(--line);border-radius:10px;padding:8px 14px;cursor:pointer}button.main{background:linear-gradient(#e8cf92,#c79f58);color:#2a1b0e;border:0;font-weight:bold}
input{font:inherit;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:rgba(0,0,0,.35);color:var(--cream);width:100%;margin:12px 0}
.note{color:var(--mut);font-size:.85rem;margin-top:22px}.row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}`;
const page = body => new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Professor's office</title><style>${CSS}</style><body><div class="wrap">${body}</div>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

async function handleInbox(request, env) {
  const form = `<h1>Professor's office</h1><p class="sub">Enter your passphrase.</p><form method="post"><input type="password" name="key" placeholder="Admin key" autofocus><button class="main">Open</button></form>`;
  if (request.method !== "POST") return page(form);
  const data = await request.formData(); const key = String(data.get("key") || "");
  if (!env.ADMIN_KEY || key.length !== env.ADMIN_KEY.length || ![...key].every((c, i) => c === env.ADMIN_KEY[i])) return page(form + "<p>Wrong key.</p>");
  const del = data.get("delete"); if (del && String(del).startsWith("m:")) await env.FEEDBACK.delete(String(del));
  const list = await env.FEEDBACK.list({ prefix: "m:", limit: 500 });
  const items = [], hid = `<input type="hidden" name="key" value="${esc(key)}">`;
  for (const k of list.keys.slice().reverse()) {
    const text = await env.FEEDBACK.get(k.name); const ts = Number(k.name.split(":")[1]);
    items.push(`<div class="msg"><small>${esc(new Date(ts).toUTCString())}</small><p>${esc(text || "")}</p><form method="post">${hid}<button name="delete" value="${esc(k.name)}">Delete</button></form></div>`);
  }
  const rm = data.get("removePlayer"); if (rm && env.DB) { try { await ensureLeague(env); await env.DB.prepare("DELETE FROM league_scores WHERE dev = ?").bind(String(rm)).run(); await env.DB.prepare("DELETE FROM league_players WHERE dev = ?").bind(String(rm)).run(); } catch {} }
  let players = "";
  if (env.DB) { try { await ensureLeague(env); const rows = (await env.DB.prepare("SELECT p.dev, p.nick, p.dept, COALESCE(SUM(s.score), 0) pts FROM league_players p LEFT JOIN league_scores s ON s.dev = p.dev GROUP BY p.dev ORDER BY p.ts DESC LIMIT 100").all()).results || [];
    players = `<h2>League players · ${rows.length}</h2>` + (rows.length ? rows.map(r => `<div class="msg"><div class="row"><span><b>${esc(r.nick)}</b> · ${esc(r.dept)} · ${Number(r.pts)} pts</span><form method="post">${hid}<button name="removePlayer" value="${esc(r.dev)}">Remove</button></form></div></div>`).join("") : '<div class="card" style="color:var(--mut)">Nobody has joined yet.</div>'); } catch {} }
  const stats = await statsHtml(env).catch(() => "<h1>Professor's office</h1><p>Play counts unavailable.</p>");
  return page(`${stats}${players}<h2>Suggestion box · ${items.length} message${items.length === 1 ? "" : "s"}</h2>${items.join("") || '<div class="card" style="color:var(--mut)">Nothing yet.</div>'}<form method="post" style="margin-top:22px">${hid}<button class="main">Refresh</button></form>`);
}
