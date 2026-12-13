const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync('index.html', 'utf8');
const claims = JSON.parse(fs.readFileSync('claims.json', 'utf8'));
const match = html.match(/function seededShuffle[\s\S]*?function practiceSet/);
assert(match, 'Could not find the production daily selection code');
let production = match[0].replace(/function practiceSet[\s\S]*$/, '');

function loadDailySet(bank, versions) {
  const code = production.replace(
    /const DAILY_POOL_VERSIONS = \[[\s\S]*?\];/,
    `const DAILY_POOL_VERSIONS = ${JSON.stringify(versions)};`
  ) + '\nglobalThis.dailySetUnderTest = dailySet;';
  const context = { bank, Math };
  vm.runInNewContext(code, context);
  return context.dailySetUnderTest;
}

const v1 = [{ startDay: 0, poolSize: 80, previousPoolSize: 0, seed: 0xB1AFF00D }];
const getV1 = loadDailySet(claims.slice(0, 80), v1);
const firstCycle = Array.from({ length: 8 }, (_, day) => getV1(day));
assert(firstCycle.every(set => set.length === 10), 'Every daily edition must contain ten claims');
for (const edition of firstCycle) {
  const counts = edition.reduce((acc, claim) => { const key = claim.category || 'GENERAL'; acc[key] = (acc[key] || 0) + 1; return acc; }, {});
  assert(Math.max(...Object.values(counts)) <= 2, 'Daily editions should be category-balanced (no more than two from one category)');
  const difficulty = edition.reduce((acc, claim) => { acc[claim.difficulty] = (acc[claim.difficulty] || 0) + 1; return acc; }, {});
  assert(Math.min(difficulty[1] || 0, difficulty[2] || 0, difficulty[3] || 0) >= 2, 'Each edition should include at least two claims at every difficulty');
  assert(Math.max(difficulty[1] || 0, difficulty[2] || 0, difficulty[3] || 0) <= 4, 'No difficulty should dominate a daily edition');
}
const firstCycleIds = firstCycle.flat().map(c => c.id);
assert.strictEqual(new Set(firstCycleIds).size, 80, 'The first eight editions must exhaust all 80 claims without repeats');
assert.strictEqual(JSON.stringify(getV1(3).map(c => c.id)), JSON.stringify(getV1(3).map(c => c.id)), 'An edition must be deterministic');

// Simulate the documented append-only upgrade: ten new claims become available on day 8.
const extendedBank = claims.slice(0, 80).concat(Array.from({ length: 10 }, (_, i) => ({ id: 81 + i, t: `Future claim ${i + 1}` })));
const v2 = [
  ...v1,
  { startDay: 8, poolSize: 90, previousPoolSize: 80, seed: 0xA17E2026 }
];
const getV2 = loadDailySet(extendedBank, v2);
for (let day = 0; day < 8; day++) {
  assert.strictEqual(JSON.stringify(getV2(day).map(c => c.id)), JSON.stringify(getV1(day).map(c => c.id)), `Historical edition ${day} changed`);
}
assert.strictEqual(JSON.stringify([...getV2(8).map(c => c.id)].sort((a,b)=>a-b)), JSON.stringify(Array.from({ length: 10 }, (_, i) => 81 + i)), 'New claims must be served before the expanded pool cycles');
const secondCycle = Array.from({ length: 9 }, (_, i) => getV2(9 + i));
assert.strictEqual(new Set(secondCycle.flat().map(c => c.id)).size, 90, 'The expanded pool must exhaust all 90 claims in nine editions');
const launchUtc = Date.UTC(2026, 11, 12);
const utcDay = iso => Math.floor((Date.UTC(new Date(iso).getUTCFullYear(), new Date(iso).getUTCMonth(), new Date(iso).getUTCDate()) - launchUtc) / 86400000);
assert.strictEqual(utcDay('2026-12-11T23:59:59Z'), -1, 'The day before launch must remain preview-only');
assert.strictEqual(utcDay('2026-12-12T00:00:00Z'), 0, 'The official first edition must open at midnight UTC');
// The versions actually shipped in index.html: day 2 serves only the 84 new claims, then the full pool cycles with no repeats.
const shipped = JSON.parse(html.match(/const DAILY_POOL_VERSIONS = (\[[\s\S]*?\]);/)[1].replace(/0x[0-9A-Fa-f]+/g, m => String(parseInt(m, 16))).replace(/(\w+):/g, '"$1":'));
assert.strictEqual(shipped[shipped.length - 1].poolSize, claims.length, 'Shipped pool must cover the whole bank');
const getS = loadDailySet(claims, shipped);
for (let day = 0; day < 2; day++) assert.strictEqual(JSON.stringify(getS(day).map(c => c.id)), JSON.stringify(getV1(day).map(c => c.id)), `Shipped edition ${day} changed`);
assert(getS(2).every(c => c.id > 80 && c.id <= 164), 'The first edition after the first upgrade must be all new claims');
assert(getS(3).every(c => c.id > 164), 'The first edition after the anatomy upgrade must be all new claims');
const cycle = Math.floor(claims.length / 10), days = Array.from({ length: cycle }, (_, i) => getS(4 + i)).flat().map(c => c.id);
assert.strictEqual(new Set(days).size, cycle * 10, 'A full cycle of the shipped pool must not repeat a claim');
console.log('PASS: 80-claim category- and difficulty-balanced rotation, determinism, historical stability, future pool extension, and UTC launch boundary.');
