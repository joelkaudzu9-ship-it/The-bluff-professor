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
