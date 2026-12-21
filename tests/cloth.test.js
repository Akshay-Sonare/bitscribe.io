const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSim } = require('./sim.js');

const { makeCloth } = loadSim('cloth.html', { expose: 'makeCloth' });
const O = { g: 1, wind: 0, iters: 8, tear: 2.6 }, h = 1 / 120, G = 1400;
const run = (c, n, o = O) => { let snapped = 0; for (let k = 0; k < n; k++) snapped += c.step(h, o); return snapped; };

function curtain() {
  const C = 44, R = 30, sp = 14, c = makeCloth(C, R);
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const p = j * C + i;
    c.x[p] = c.ox[p] = 200 + i * sp; c.y[p] = c.oy[p] = 140 + j * sp;
    if (j === 0 && i % 2 === 0) c.pin[p] = 1;
  }
  c.build(); c.floor = 900; c.sp = sp;
  return c;
}
function empty() {
  const c = makeCloth(2, 1);
  c.x[0] = c.ox[0] = -500; c.x[1] = c.ox[1] = -490; c.y[0] = c.oy[0] = c.y[1] = c.oy[1] = -500;
  c.pin[0] = c.pin[1] = 1; c.build(); c.floor = 1000; c.left = 0; c.right = 2000;
  return c;
}
const ball = (x, y, r = 24, vx = 0, vy = 0) => ({ x, y, ox: x - vx * h, oy: y - vy * h, r });

test('a hanging rope takes the shape of a catenary', () => {
  const n = 41, sp = 10, L = (n - 1) * sp, D = 300, c = makeCloth(n, 1);
  for (let i = 0; i < n; i++) { c.x[i] = c.ox[i] = 100 + i * (D / (n - 1)); c.y[i] = c.oy[i] = 100; }
  c.pin[0] = c.pin[n - 1] = 1;
  c.A = Int32Array.from({ length: n - 1 }, (_, i) => i);
  c.B = Int32Array.from({ length: n - 1 }, (_, i) => i + 1);
  c.R = new Float32Array(n - 1).fill(sp);
  c.alive = new Uint8Array(n - 1).fill(1);
  c.floor = 5000;
  run(c, 4000, { g: 1, wind: 0, iters: 200, tear: Infinity });
  let lo = 1, hi = 1e5;
  for (let k = 0; k < 200; k++) { const a = (lo + hi) / 2; if (2 * a * Math.sinh(D / (2 * a)) > L) lo = a; else hi = a; }
  const a = (lo + hi) / 2, sag = a * (Math.cosh(D / (2 * a)) - 1), simSag = c.y[(n - 1) / 2] - 100;
  assert.ok(Math.abs(simSag / sag - 1) < 0.01, `sag ${simSag.toFixed(1)} vs catenary ${sag.toFixed(1)}`);
});

test('a curtain left alone settles without tearing', () => {
  const c = curtain();
  const snapped = run(c, 1200);
  let stretch = 0;
  for (let k = 0; k < c.A.length; k++) stretch += Math.hypot(c.x[c.B[k]] - c.x[c.A[k]], c.y[c.B[k]] - c.y[c.A[k]]) / c.R[k];
  assert.equal(snapped, 0);
  assert.ok(stretch / c.A.length - 1 < 0.02, `average stretch ${((stretch / c.A.length - 1) * 100).toFixed(1)}%`);
});

// Like the page: 60 frames a second, 2 physics steps each, the pointer moving at a set speed.
function drag(speed, dist, tear = 2.6) {
  const o = { ...O, wind: 0.08, tear };
  const c = curtain();
  run(c, 240, o);
  const p = 15 * 44 + 20, px = c.x[p] + 10, py = c.y[p] + 5;
  c.hold(p, px, py);
  let snapped = 0;
  for (let f = 0; f < Math.ceil(dist / speed * 60); f++) {
    c.move(px + speed / 60 * (f + 1), py + speed / 60 * (f + 1) * 0.3);
    snapped += run(c, 2, o);
  }
  return snapped + run(c, 120, o);
}

test('a normal grab and drag does not tear the cloth', () => {
  assert.equal(drag(1000, 200), 0);
  assert.equal(drag(3000, 300), 0);
});

test('a huge pull rips it, unless tearing is set to Never', () => {
  assert.ok(drag(1000, 1200) > 0);
  assert.equal(drag(1000, 1200, Infinity), 0);
});

test('a falling ball takes about as long as free fall says', () => {
  const c = empty(), b = ball(500, 100);
  c.balls.push(b);
  let t = 0;
  while (b.y + b.r < c.floor - 1e-6 && t < 5) { c.step(h, O); t += h; }
  const ideal = Math.sqrt(2 * (1000 - 24 - 100) / G);
  assert.ok(t / ideal > 0.99 && t / ideal < 1.03, `${t.toFixed(3)} s vs ${ideal.toFixed(3)} s with no air`);
});

test('balls bounce off each other instead of overlapping', () => {
  const c = empty();
  c.balls.push(ball(500, 500), ball(510, 380));
  for (let k = 0; k < 600; k++) c.step(h, O);
  const [a, b] = c.balls;
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 46, 'centres closer than two radii');
});

test('a head-on hit between equal balls passes the speed along', () => {
  const c = empty(); const o = { ...O, g: 0 };
  const a = ball(400, 500, 24, 720, 0), b = ball(600, 500, 24, 0, 0);
  c.balls.push(a, b);
  for (let k = 0; k < 60; k++) c.step(h, o);
  const va = (a.x - a.ox) / h, vb = (b.x - b.ox) / h;
  assert.ok(Math.abs(va) < 150 && vb > 600, `after: ${va.toFixed(0)} and ${vb.toFixed(0)} px/s (ideal 0 and 720)`);
});

test('a dropped ball lands on a rope instead of falling through it', () => {
  const C = 40, sp = 14, L = makeCloth(C, 1);
  for (let i = 0; i < C; i++) { L.x[i] = L.ox[i] = 200 + i * sp; L.y[i] = L.oy[i] = 750; }
  L.pin[0] = L.pin[C - 1] = 1; L.build(); L.floor = 1000; L.left = 0; L.right = 2000;
  const o = { ...O, tear: Infinity };
  run(L, 240, o);
  const b = ball(200 + 20 * sp, 50, 16);
  L.balls.push(b);
  run(L, 600, o);
  assert.ok(b.y < 990 - 16, `ball ended at y=${b.y.toFixed(0)}, the floor is 1000`);
});

test('a hammock holds ten balls without tearing', () => {
  const C = 30, R = 6, sp = 14, c = makeCloth(C, R);
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
    const p = j * C + i;
    c.x[p] = c.ox[p] = 300 + i * sp; c.y[p] = c.oy[p] = 400 + j * sp;
    if ((i === 0 || i === C - 1) && (j === 0 || j === R - 1)) c.pin[p] = 1;
  }
  c.build(); c.floor = 1000; c.left = 0; c.right = 2000;
  for (let k = 0; k < 10; k++) c.balls.push(ball(360 + (k % 5) * 60, 100 - Math.floor(k / 5) * 80, 18));
  const snapped = run(c, 1200);
  assert.equal(snapped, 0);
  assert.ok(c.balls.every(b => b.y < 990 - 18), 'a ball fell through to the floor');
});
