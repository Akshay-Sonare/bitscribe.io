const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSim } = require('./sim.js');

const { makeSim, E, SAND, WATER, STONE, WOOD, FIRE, OIL, STEAM, PLANT, LAVA } = loadSim('sand.html', {
  expose: 'makeSim,E,SAND,WATER,STONE,WOOD,FIRE,OIL,STEAM,PLANT,LAVA',
});

function world(cols, rows) {
  const s = makeSim(cols, rows);
  s.fill = (x0, y0, x1, y1, t, l = 0) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s.put(y * cols + x, t, l); };
  s.count = t => s.T.reduce((n, v) => n + (v === t), 0);
  s.box = t => {
    let top = 1e9, bottom = -1, left = 1e9, right = -1;
    for (let i = 0; i < s.T.length; i++) if (s.T[i] === t) {
      const y = (i / cols) | 0, x = i % cols;
      top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
    }
    return { top, bottom, left, right };
  };
  s.surface = (x, t) => { let y = 0; while (y < rows && s.T[y * cols + x] !== t) y++; return y; };
  s.run = n => { for (let k = 0; k < n; k++) s.step(); };
  return s;
}

test('sand grains are never lost and pile up at a natural slope', () => {
  const s = world(120, 80);
  s.fill(55, 0, 65, 30, SAND);
  const n0 = s.count(SAND);
  s.run(600);
  assert.equal(s.count(SAND), n0);
  const heights = [];
  for (let x = 0; x < 120; x++) heights.push(80 - s.surface(x, SAND));
  const peak = Math.max(...heights), width = heights.filter(v => v > 0).length;
  const slope = Math.atan(peak / (width / 2)) * 180 / Math.PI;
  assert.ok(slope > 25 && slope < 45, `pile slope ${slope.toFixed(0)}° (dry sand is about 30-35°)`);
});

test('water levels out across a box', () => {
  const s = world(100, 60);
  s.fill(0, 0, 20, 40, WATER);
  const n0 = s.count(WATER);
  s.run(1500);
  assert.equal(s.count(WATER), n0);
  const levels = [];
  for (let x = 0; x < 100; x++) levels.push(s.surface(x, WATER));
  assert.ok(Math.max(...levels) - Math.min(...levels) <= 2, `surface rows ${Math.min(...levels)}-${Math.max(...levels)}`);
});

test('oil poured under water rises and floats on top', () => {
  const s = world(40, 60);
  s.fill(0, 30, 40, 60, OIL);
  s.fill(0, 0, 40, 30, WATER);
  s.run(3000);
  let oil = 0, water = 0, no = 0, nw = 0;
  for (let i = 0; i < s.T.length; i++) {
    const y = (i / 40) | 0;
    if (s.T[i] === OIL) { oil += y; no++; }
    if (s.T[i] === WATER) { water += y; nw++; }
  }
  assert.ok(oil / no < water / nw - 15, `oil average row ${(oil / no).toFixed(1)}, water ${(water / nw).toFixed(1)}`);
});

test('fire burns through wood', () => {
  const s = world(60, 60);
  s.fill(20, 20, 40, 58, WOOD);
  s.fill(0, 58, 60, 60, STONE);
  s.put(57 * 60 + 30, FIRE, 60);
  const w0 = s.count(WOOD);
  s.run(6000);
  assert.ok(s.count(WOOD) < w0 * 0.5, `${w0} wood cells, ${s.count(WOOD)} left`);
});

test('lava hitting water makes stone, and steam that condenses back into water', () => {
  const s = world(60, 40);
  s.fill(0, 30, 60, 40, WATER);
  s.fill(25, 0, 35, 10, LAVA);
  let steamPeak = 0;
  for (let k = 0; k < 800; k++) { s.step(); steamPeak = Math.max(steamPeak, s.count(STEAM)); }
  assert.ok(s.count(STONE) > 20, `${s.count(STONE)} stone cells`);
  assert.ok(steamPeak > 20, `steam peaked at ${steamPeak} cells`);
  assert.equal(s.count(STEAM), 0, 'all the steam should have condensed by now');
});

test('an unsupported stone block falls to the floor in one piece', () => {
  const s = world(60, 60);
  s.fill(20, 5, 30, 13, STONE);
  s.run(80);
  assert.deepEqual(s.box(STONE), { top: 52, bottom: 59, left: 20, right: 29 });
  assert.equal(s.count(STONE), 80);
});

test('stone resting on sand stays put', () => {
  const s = world(60, 60);
  s.fill(0, 50, 60, 60, SAND); s.run(100);
  s.fill(20, 40, 30, 50, STONE); s.run(100);
  assert.equal(s.box(STONE).bottom, 49);
});

test('stone sinks through water to the floor', () => {
  const s = world(60, 60);
  s.fill(0, 20, 60, 60, WATER);
  s.fill(25, 5, 35, 10, STONE);
  s.run(200);
  assert.equal(s.box(STONE).bottom, 59);
});

for (const [liquid, name, density] of [[WATER, 'water', 1], [OIL, 'oil', 0.9]]) {
  for (const tall of [10, 20]) {
    // The surface ripples, so a single float bobs a row or two either way: average four drops.
    test(`a wood block ${tall} rows tall floats in ${name} as Archimedes says`, () => {
      const unders = [];
      for (let r = 0; r < 4; r++) {
        const s = world(80, 70);
        s.fill(0, 35, 80, 70, liquid);
        s.fill(35, 2, 45, 2 + tall, WOOD);
        s.run(1500);
        const b = s.box(WOOD);
        const edges = [2, 6, 10, 14, 18, 62, 66, 70, 74, 78].map(x => s.surface(x, liquid)).sort((p, q) => p - q);
        unders.push(b.bottom - edges[5] + 1);
      }
      const under = unders.reduce((p, q) => p + q) / unders.length, expected = (0.6 / density) * tall;
      assert.ok(Math.abs(under - expected) <= 1.5, `${unders.join(', ')} rows under, Archimedes says ${expected.toFixed(1)}`);
    });
  }
}

test('cutting a tree trunk drops the top onto the stump', () => {
  const s = world(80, 80);
  s.fill(0, 70, 80, 80, SAND);
  s.fill(39, 40, 42, 70, WOOD);
  for (let y = 30; y <= 50; y++) for (let x = 30; x <= 51; x++)
    if ((x - 40.5) ** 2 + (y - 40) ** 2 <= 64 && s.T[y * 80 + x] === E) s.put(y * 80 + x, PLANT);
  s.run(20);
  const before = s.box(PLANT).top;
  for (let y = 60; y < 64; y++) for (let x = 39; x < 42; x++) s.put(y * 80 + x, E);
  s.run(120);
  assert.equal(s.box(PLANT).top, before + 4);
});

test('with "pin in place" on, stone stays in mid-air', () => {
  const s = world(60, 60);
  s.pinned = true;
  s.fill(20, 5, 30, 13, STONE);
  s.run(80);
  assert.equal(s.box(STONE).top, 5);
});

test('moving pieces never create or destroy cells', () => {
  const s = world(80, 60);
  s.fill(0, 45, 80, 60, WATER); s.fill(10, 40, 20, 44, WOOD); s.fill(40, 5, 50, 10, STONE); s.fill(60, 0, 70, 20, SAND);
  const total = () => [WATER, WOOD, STONE, SAND].map(t => s.count(t)).join('/');
  const t0 = total();
  s.run(300);
  assert.equal(total(), t0);
});
