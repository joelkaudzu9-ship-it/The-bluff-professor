import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../worker.js';

const kv = () => { const m = new Map(); return { m, get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, delete: async k => { m.delete(k); }, list: async ({ prefix }) => ({ keys: [...m.keys()].filter(k => k.startsWith(prefix)).sort().map(name => ({ name })) }) }; };
const post = (body, ip = '1.1.1.1') => new Request('https://x.test/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://joelkaudzu9-ship-it.github.io', 'CF-Connecting-IP': ip }, body: JSON.stringify(body) });

test('feedback is stored anonymously, validated, rate limited and honeypotted', async () => {
  const env = { FEEDBACK: kv(), ADMIN_KEY: 'sesame', ASSETS: { fetch: async () => new Response('asset') } };
  let r = await worker.fetch(post({ message: '  Lovely game <b>hi</b>  ' }), env);
  assert.equal(r.status, 200); assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://joelkaudzu9-ship-it.github.io');
  const stored = [...env.FEEDBACK.m.entries()].filter(([k]) => k.startsWith('m:'));
  assert.equal(stored.length, 1); assert.equal(stored[0][1], 'Lovely game <b>hi</b>');
  assert.ok(![...env.FEEDBACK.m.values()].some(v => v.includes('1.1.1.1')), 'no IP stored');
  assert.equal((await worker.fetch(post({ message: 'again' }), env)).status, 429, 'second message in a minute is refused');
  assert.equal((await worker.fetch(post({ message: 'x' }, '2.2.2.2'), env)).status, 400, 'too short');
  assert.equal((await worker.fetch(post({ message: 'spam spam', website: 'http://spam' }, '3.3.3.3'), env)).status, 200);
  assert.equal([...env.FEEDBACK.m.keys()].filter(k => k.startsWith('m:')).length, 1, 'honeypot is dropped silently');
  assert.equal((await worker.fetch(post({ message: 'y'.repeat(5000) }, '4.4.4.4'), env)).status, 200);
  assert.equal([...env.FEEDBACK.m.values()].filter(v => v.startsWith('yyy'))[0].length, 1000, 'capped at 1000');
});

test('inbox needs the admin key and escapes messages', async () => {
  const env = { FEEDBACK: kv(), ADMIN_KEY: 'sesame', ASSETS: { fetch: async () => new Response('asset') } };
  await worker.fetch(post({ message: '<script>alert(1)</script>' }), env);
  const form = k => { const f = new FormData(); f.set('key', k); return new Request('https://x.test/inbox', { method: 'POST', body: f }); };
  assert.match(await (await worker.fetch(form('nope'), env)).text(), /Wrong key/);
  const ok = await (await worker.fetch(form('sesame'), env)).text();
  assert.ok(ok.includes('&lt;script&gt;') && !ok.includes('<script>alert'));
  assert.equal((await worker.fetch(new Request('https://x.test/index.html'), env)).status, 200, 'assets still served');
});

test('game wiring: button hidden until an endpoint exists; screen posts to it', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const n of ['const FEEDBACK_URL', 'feedbackBtn()', 'function feedbackScreen', "id=\"fbSend\"", 'Send anonymously']) assert.ok(html.includes(n), n);
  assert.ok(/github\\\.io/.test(html) && html.includes("'/api/feedback'"));
});

test('anonymous play counts: pings are validated and stats are computed (real SQL via node:sqlite)', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const sql = new DatabaseSync(':memory:');
  const DB = { prepare: q => { let args = []; const o = { bind: (...a) => { args = a; return o; }, run: async () => { sql.prepare(q).run(...args); return {}; }, all: async () => ({ results: sql.prepare(q).all(...args) }) }; return o; } };
  const env = { DB, FEEDBACK: kv(), ADMIN_KEY: 'k', ASSETS: { fetch: async () => new Response('a') } };
  const ping = (b, country = 'MW') => { const r = new Request('https://x.test/api/ping', { method: 'POST', headers: { Origin: 'https://joelkaudzu9-ship-it.github.io' }, body: typeof b === 'string' ? b : JSON.stringify(b) }); Object.defineProperty(r, 'cf', { value: { country } }); return worker.fetch(r, env); };
  const dev1 = 'aaaaaaaa-1111', dev2 = 'bbbbbbbb-2222';
  for (const r of [await ping({ e: 'open', d: dev1 }), await ping({ e: 'start', d: dev1, m: 'daily' }), await ping({ e: 'finish', d: dev1, m: 'daily', s: 7 }), await ping({ e: 'open', d: dev2 }, 'ZA'), await ping({ e: 'finish', d: dev2, m: 'extra', s: 4, c: 'Zoology' }, 'ZA')]) assert.equal(r.status, 204);
  for (const bad of ['not json', { e: 'hack', d: dev1 }, { e: 'open', d: 'x' }, { e: 'finish', d: dev1, m: 'daily', s: 99 }]) await ping(bad);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM events').get().n, 6, 'only valid pings stored (bad score stored without score)');
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM events WHERE score > 10").get().n, 0);
  const f = new FormData(); f.set('key', 'k');
  const html = await (await worker.fetch(new Request('https://x.test/inbox', { method: 'POST', body: f }), env)).text();
  assert.match(html, /<b>2<\/b><span>devices today/); assert.match(html, /Malawi/); assert.match(html, /South Africa/); assert.match(html, /Daily lecture/);
  assert.match(html, /Daily lecture<\/td><td>2<\/td><td>7<\/td>/); assert.match(html, /Extra lecture<\/td><td>1<\/td><td>4<\/td>/);
});

test('game sends play pings in the background only', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const n of ["track('start'", "track('finish'", "setTimeout(() => track('open'", 'navigator.sendBeacon', "localStorage.getItem('bp_dev')"]) assert.ok(html.includes(n), n);
});

test('campus league: join rules, score checks, weekly board, programmes, moderation', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const sql = new DatabaseSync(':memory:');
  const DB = { prepare: q => { let args = []; const o = { bind: (...a) => { args = a; return o; }, run: async () => { sql.prepare(q).run(...args); return {}; }, all: async () => ({ results: sql.prepare(q).all(...args) }) }; return o; } };
  const env = { DB, FEEDBACK: kv(), ADMIN_KEY: 'k', ASSETS: { fetch: async () => new Response('a') } };
  const O = 'https://joelkaudzu9-ship-it.github.io';
  const call = async (path, body) => { const r = await worker.fetch(new Request('https://x.test/api/league' + path, body ? { method: 'POST', headers: { Origin: O }, body: JSON.stringify(body) } : { headers: { Origin: O } }), env); return { s: r.status, j: await r.json() }; };
  const today = Math.floor((Date.now() - Date.UTC(2026, 11, 12)) / 864e5);
  const A = 'aaaaaaaa-0001', B = 'bbbbbbbb-0002', C = 'cccccccc-0003';
  await call('', null); // creates tables
  assert.equal((await call('/join', { d: A, nick: 'The Anatomist', dept: 'Medicine' })).s, 200);
  assert.equal((await call('/join', { d: B, nick: 'the anatomist', dept: 'Dentistry' })).s, 409, 'nicknames are unique, ignoring case');
  for (const nick of ['x', 'Fuck you', '<b>hi</b>', 'a'.repeat(30), 'Professor']) assert.equal((await call('/join', { d: B, nick, dept: 'Medicine' })).s, 400, nick);
  assert.equal((await call('/join', { d: B, nick: 'Curious Mind', dept: 'Hogwarts' })).s, 400, 'unknown programme');
  assert.equal((await call('/join', { d: B, nick: 'Curious Mind', dept: 'Dentistry' })).s, 200);
  assert.equal((await call('/join', { d: C, nick: 'Skeptic', dept: 'Medicine' })).s, 200);
  const dayStart = Date.UTC(2026, 11, 12) + today * 864e5;
  const started = (d, ago = 60000) => sql.prepare("INSERT INTO events (ts, dev, ev, mode) VALUES (?, ?, 'start', 'daily')").run(Math.max(dayStart, Date.now() - ago), d);
  assert.equal((await call('/score', { d: A, day: today, score: 9 })).s, 400, 'no lecture was started');
  started(A, 60000); started(B, 60000);
  assert.equal((await call('/score', { d: A, day: today, score: 11 })).s, 400, 'impossible score');
  assert.equal((await call('/score', { d: A, day: today - 1, score: 9 })).s, 400, 'only today counts');
  assert.equal((await call('/score', { d: 'zzzzzzzz-9999', day: today, score: 9 })).s, 403, 'must join first');
  assert.equal((await call('/score', { d: A, day: today, score: 9 })).s, 200);
  assert.equal((await call('/score', { d: A, day: today, score: 10 })).s, 200);   // accepted silently but ignored
  assert.equal((await call('/score', { d: B, day: today, score: 6 })).s, 200);
  const rows = sql.prepare('SELECT score FROM league_scores WHERE dev = ?').all(A); assert.deepEqual(rows.map(r => r.score), [9], 'one score per device per day; first one stands');
  const b = (await call('?d=' + A)).j;
  assert.equal(b.top[0].nick, 'The Anatomist'); assert.equal(b.top[0].pts, 9); assert.equal(b.top[1].nick, 'Curious Mind');
  assert.equal(b.me.rank, 1); assert.equal(b.me.today, 9); assert.equal(b.deptRank[0].dept, 'Medicine'); assert.equal(b.total, 2);
  assert.ok(!JSON.stringify(b).includes(A), 'device ids never leave the server');
  const f = new FormData(); f.set('key', 'k'); f.set('removePlayer', A);
  const html = await (await worker.fetch(new Request('https://x.test/inbox', { method: 'POST', body: f }), env)).text();
  assert.ok(!html.includes('The Anatomist') && html.includes('Curious Mind'), 'moderator can remove a player and their scores');
  assert.equal((await call('?d=' + A)).j.top[0].nick, 'Curious Mind');
});

test('game wiring: league screen and quiet score submit', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const n of ['const LEAGUE_NAME', 'async function leagueScreen', 'League.submit(dayNum(), score)', 'leagueBtn()', "id=\"lgJoin\"", 'Hall of fame']) assert.ok(html.includes(n), n);
});

test('certificate: downloadable PNG of the highest rank, locked until Diploma', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const n of ['function drawCertificate', 'function downloadCertificate', 'id="certDl"', 'Reach <b>Diploma</b>', "toBlob(b =>", "'image/png'", 'Not a real qualification']) assert.ok(html.includes(n), n);
});
