const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSim } = require('./sim.js');

// The page's block expects a few UI pieces that live outside it.
const S = loadSim('gravity.html', {
  before: 'let sparks=[];const ui=()=>{};',
  expose: 'get bodies(){return bodies},set bodies(v){bodies=v},step,accel,collide,load,orbitVel,add,G',
});

const SOFT2 = 9; // the 3 px softening, squared
function energy(list) {
  let k = 0, u = 0;
  for (const b of list) k += 0.5 * b.m * (b.vx ** 2 + b.vy ** 2);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      u -= S.G() * a.m * b.m / Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + SOFT2);
    }
  return k + u;
}
const momentum = l => [l.reduce((s, b) => s + b.m * b.vx, 0), l.reduce((s, b) => s + b.m * b.vy, 0)];

// Like the page: 60 frames a second, 4 leapfrog substeps per frame, merging after each.
function run(scene, secs) {
  S.load(scene);
  const e0 = energy(S.bodies);
  let worst = 0, merges = 0;
  for (let f = 0; f < secs * 60; f++) {
    for (let k = 0; k < 4; k++) {
      S.step(S.bodies, 1 / 240);
      const n = S.bodies.length;
      S.bodies = S.collide(S.bodies);
      if (S.bodies.length < n) { merges++; S.accel(S.bodies); }
    }
    worst = Math.max(worst, Math.abs(energy(S.bodies) / e0 - 1));
  }
  return { worst, merges, n: S.bodies.length };
}

for (const scene of ['solar', 'binary', 'eight']) {
  test(`${scene} scene keeps its energy for 2 minutes`, () => {
    const r = run(scene, 120);
    assert.ok(r.worst < 1e-5, `energy drifted ${(r.worst * 100).toExponential(1)}%`);
  });
}

test('solar system stays stable: no crashes, nothing lost', () => {
  const r = run('solar', 120);
  assert.equal(r.merges, 0);
  assert.equal(r.n, 7);
});

test('the moon stays with its giant planet', () => {
  S.load('solar');
  const planet = S.bodies[5], moon = S.bodies[6];
  let far = 0;
  for (let t = 0; t < 120 * 240; t++) {
    S.step(S.bodies, 1 / 240);
    far = Math.max(far, Math.hypot(moon.x - planet.x, moon.y - planet.y));
  }
  assert.ok(far < 37, `moon reached ${far.toFixed(1)} px away (Hill radius 37)`);
});

test("an orbit's period matches Kepler's third law", () => {
  S.bodies = [];
  S.add(0, 0, 0, 0, 2000);
  const r = 90, v = Math.sqrt(S.G() * 2000 / r);
  const p = S.add(r, 0, 0, v, 2);
  S.accel(S.bodies);
  let t = 0, prevY = 0;
  const cross = [];
  for (let k = 0; k < 240 * 60; k++) {
    S.step(S.bodies, 1 / 240); t += 1 / 240;
    const y = p.y - S.bodies[0].y;
    if (prevY < 0 && y >= 0) cross.push(t);
    prevY = y;
  }
  const T = cross[1] - cross[0], ideal = 2 * Math.PI * Math.sqrt(r ** 3 / (S.G() * 2002));
  assert.ok(Math.abs(T / ideal - 1) < 0.005, `period ${T.toFixed(3)} s vs ${ideal.toFixed(3)} s`);
});

for (const [m, label] of [[6, 'planet'], [900, 'star']]) {
  test(`tap-to-orbit gives a ${label} a circular orbit`, () => {
    S.bodies = [];
    S.add(0, 0, 0, 0, 2000);
    const [vx, vy] = S.orbitVel(150, 0, m);
    const b = S.add(150, 0, vx, vy, m);
    S.accel(S.bodies);
    let lo = 1e9, hi = 0;
    for (let k = 0; k < 240 * 60; k++) {
      S.step(S.bodies, 1 / 240);
      const d = Math.hypot(b.x - S.bodies[0].x, b.y - S.bodies[0].y);
      lo = Math.min(lo, d); hi = Math.max(hi, d);
    }
    assert.ok(lo > 147 && hi < 153, `distance swung ${lo.toFixed(1)}-${hi.toFixed(1)} px (circle = 150)`);
  });
}

test('merging keeps mass and momentum', () => {
  S.bodies = [];
  S.add(0, 0, 30, 0, 6);
  S.add(3, 0, -10, 5, 2);
  const p0 = momentum(S.bodies);
  S.bodies = S.collide(S.bodies);
  const p1 = momentum(S.bodies);
  assert.equal(S.bodies.length, 1);
  assert.equal(S.bodies[0].m, 8);
  assert.ok(Math.abs(p1[0] - p0[0]) < 1e-9 && Math.abs(p1[1] - p0[1]) < 1e-9);
});
