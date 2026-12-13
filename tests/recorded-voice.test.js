import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'voice', 'manifest.json'), 'utf8'));
const { lines, fixed } = JSON.parse(execFileSync('node', [path.join(root, 'tools', 'extract_lines.cjs')]).toString());

// Same function as clipHash() in index.html.
const clipHash = new Function('text', html.match(/function clipHash\(text\) \{[\s\S]*?\n\}/)[0].replace('function clipHash(text) {', '') .replace(/\n\}$/, ''));

test('JS and Python agree on the clip hash (including non-ASCII text)', () => {
  const samples = ['Hello', "Ah. A new student. Do try to keep up.", 'Café — naïve “quote”', 'The shortest war in recorded history lasted under an hour.'];
  for (const t of samples) {
    const py = execFileSync('python3', ['-c', 'import sys; sys.path.insert(0, sys.argv[1]); import render_voice as r; print(r.key_hash(sys.argv[2]))', path.join(root, 'tools'), t]).toString().trim();
    assert.equal(clipHash(t), py, t);
  }
});

test('every line the professor can speak has a recorded clip on disk', () => {
  const claims = JSON.parse(fs.readFileSync(path.join(root, 'claims.json'), 'utf8'));
  const texts = [...Object.values(lines).flat(), ...Object.values(fixed), ...claims.map(c => c.t.replace(/[.!?]+$/, '') + '.')];
  const missing = texts.filter(t => !manifest.clips[clipHash(t)] || !fs.existsSync(path.join(root, 'voice', clipHash(t) + '.mp3')));
  assert.deepEqual(missing, [], 'Run tools/render_voice.py to record these lines');
});

test('clips are small and sane', () => {
  const total = Object.values(manifest.clips).reduce((n, c) => n + c.b, 0);
  assert.ok(total < 24e6, 'voice folder should stay under 24 MB, got ' + total);
  for (const c of Object.values(manifest.clips)) assert.ok(c.d > .5 && c.d < 30, c.t + ' duration ' + c.d);
});

test('the game plays clips first and falls back to the browser voice, never silence', () => {
  assert.match(html, /VoiceProviders\.register\('auto'/);
  assert.match(html, /if \(!\(Clips\.ready && list\.every\(t => Clips\.has\(t\)\)\)\)/);
  assert.match(html, /browserFrom\(0\)/);
  assert.match(html, /A recorded line took over 7 seconds to load/);
  assert.match(html, /startWatch = setTimeout/);   // silent-browser-voice watchdog
  assert.doesNotMatch(html, /kokoro-js|huggingface/i, 'no live neural model should be loaded by the game');
});

test('speech waits for a user gesture instead of failing silently', () => {
  assert.match(html, /pendingSay = \{ text, o \}/);
  assert.doesNotMatch(html, /Tap anywhere to hear the professor/, 'the Enter splash is the only tap gate');
});

test('audio unlock and loading are reliable', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /id = 'enter'/, 'enter splash exists');
  assert.match(html, /Enter the lecture theatre/);
  assert.doesNotMatch(html, /new AC\(\)[\s\S]{0,200}ClipPlayer/, 'clips must share the Snd audio context');
  assert.match(html, /Snd\.init\(\); const c = Snd\.ctx/, 'ClipPlayer uses the shared context');
  assert.match(html, /MAX = 4/, 'clip downloads are throttled');
  assert.doesNotMatch(html, /\}, 1800\)/, 'no 1.8s fallback');
});

test('link previews, challenge links and streaks are wired', () => {
  assert.match(html, /property="og:image" content="https:\/\/[^"]+\/og\.png"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.match(html, /apple-touch-icon" href=".\/apple-touch-icon\.png"/);
  const png = fs.readFileSync(path.join(root, 'og.png'));
  assert.equal(png.readUInt32BE(16), 1200); assert.equal(png.readUInt32BE(20), 630);   // PNG header width/height
  assert.match(html, /function parseRival/);
  assert.match(html, /\^\[01x\]\{10\}\$/, 'rival grid is validated');
  assert.match(html, /const Streak = /);
});

test('several lectures a day, and a bigger humour library', () => {
  assert.match(html, /function extraSet\(course\)/);
  assert.match(html, /const COURSES = /);
  assert.match(html, /bp_seen_v1/, 'tracks heard claims so extra lectures prefer fresh ones');
  assert.match(html, /Attend another lecture/);
  const { lines } = JSON.parse(execFileSync('node', [path.join(root, 'tools', 'extract_lines.cjs')], { encoding: 'utf8' }));
  const total = Object.values(lines).flat().length;
  assert.ok(total >= 350, 'humour library has grown: ' + total);
  for (const k of ['lecture2', 'lecture3', 'wrongBody', 'rightBody', 'rare', 'helloNy', 'rightNy', 'wrongNy', 'endNy']) assert.ok(lines[k] && lines[k].length >= 4, k);
  const all = Object.values(lines).flat(); assert.equal(new Set(all).size, all.length, 'no duplicate lines');
  assert.doesNotMatch(html, /line = line \+ ' ' \+ pick\(/, 'reaction lines are never glued together, so every spoken line has a recording');
});

test('clock waits while the professor reads, and the mouth follows the clip timeline', () => {
  assert.match(html, /function beginReading\(\)/);
  assert.match(html, /reading \|\| locked;/);
  assert.match(html, /onSpoken: endReading/);
  assert.match(html, /readingCap = setTimeout\(endReading, 15000\)/, 'the pause is capped so a stalled voice cannot freeze the game');
  assert.match(html, /function analyse\(buf\)/);
  assert.match(html, /getOutputTimestamp/);
});

test('offline install and career progression are wired', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), mf = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.match(sw, /cacheFirst\(req, VOICE\)/); assert.match(sw, /networkFirst\(req, SHELL\)/);
  for (const f of ['index.html', 'three.min.js', 'claims.json', 'voice/manifest.json']) assert.ok(sw.includes(`'${f}'`), 'precached ' + f);
  assert.equal(mf.display, 'standalone');
  for (const i of mf.icons) assert.ok(fs.existsSync(path.join(root, i.src)), i.src);
  assert.match(html, /rel="manifest"/); assert.match(html, /serviceWorker\.register\('sw\.js'\)/);
  assert.match(html, /const Career = /); assert.match(html, /function transcript\(\)/);
  const { lines } = JSON.parse(execFileSync('node', [path.join(root, 'tools', 'extract_lines.cjs')], { encoding: 'utf8' }));
  for (const k of ['weakZoo', 'strongAnat', 'rank1', 'rank6', 'award_firstclass', 'award_marathon', 'backStreak', 'backLong']) assert.ok(lines[k] && lines[k].length >= 2, k);
});

test('entry waits for the essential voice; audio chain is phone-friendly', () => {
  assert.match(html, /id="enterBtn" disabled/);
  assert.match(html, /Gesture\.hold\(true\)/);
  assert.match(html, /performance\.now\(\) - t0 > 25000/, 'a slow network cannot block entry forever');
  assert.match(html, /latencyHint: 'playback'/);
  assert.match(html, /hp\.type = 'highpass'/);
  assert.match(html, /analyser\.connect\(Snd\.voiceBus \|\| c\.destination\)/, 'voice clips share the limiter');
  assert.match(html, /lowerQuality\(\)/);
});

test('phone picture quality and no voice-lab link', () => {
  assert.doesNotMatch(html, /voice-lab/); assert.doesNotMatch(html, /voiceLabLink/);
  assert.match(html, /antialias: true/);
  assert.match(html, /mobileGPU \? 2 : 1\.5/, 'phones render at up to 2x');
  assert.match(html, /Math\.max\(1\.25, pr \* \.85\)/, 'adaptive quality never drops below 1.25x');
});

test('greetings are varied and remembered across visits', () => {
  assert.match(html, /bp_recent_v1/); assert.match(html, /const TAGLINES = /);
  const { lines } = JSON.parse(execFileSync('node', [path.join(root, 'tools', 'extract_lines.cjs')], { encoding: 'utf8' }));
  assert.ok(lines.hello.length >= 40 && lines.helloMorning.length >= 18 && lines.helloNight.length >= 12, 'big greeting pools');
  for (const k of ['helloMon', 'helloFri', 'helloWknd']) assert.ok(lines[k].length >= 6, k);
  assert.match(html, /helloMon.*helloFri.*helloWknd|dow === 1 \? 'helloMon'/s);
});

test('professor rig: side-parted hair, expressive face, signature gestures, thinking-time idles', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const needle of ["hairD:", "the parting", "lapel:", "hank:", "case 'challenge'", "case 'stare'", "case 'awe'",
    "folded:", "tap:", "peer:", "examine:", "JUDGING", "get state()"]) assert.ok(html.includes(needle), needle);
  assert.ok(/endReading\(\)[^}]*setMood\('challenge'/.test(html), 'challenge pose follows the claim being read');
  assert.ok(/setMood\([^;]*, 2\.8, \.5\)/.test(html), 'wrong answers get a pause before the reaction');
});

test('daily claims are played in a per-player random order but shared in the common order', () => {
  const h = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(/canon = \(m === 'daily' \|\| m === 'duel'\) \? set\.slice\(\) : null; if \(canon\) set = seededShuffle\(canon/.test(h));
  assert.ok(h.includes('const resC = canon ? canon.map(c => res[set.indexOf(c)]) : res;'));
  assert.ok(h.includes("end(score, resC, mode === 'daily'"));
});
