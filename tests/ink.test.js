const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSim } = require('./sim.js');

const { makeFluid } = loadSim('ink.html', { expose: 'makeFluid' });
const h = 6, O = o => Object.assign({ weight: 0, visc: 0, curl: 0, fade: 0, iters: 30 }, o);
const stir = (F, t) => {
  const a = t * 2.1;
  F.splat(F.nx * h / 2 + Math.cos(a) * F.nx * h * 0.25, F.ny * h / 2 + Math.sin(a) * F.ny * h * 0.25,
    -Math.sin(a) * 900, Math.cos(a) * 900, h * 3, null, 0);
};

test('water cannot be squashed: the solver removes divergence', () => {
  const F = makeFluid(200, 110, h);
  for (let t = 0; t < 120; t++) { stir(F, t / 60); F.step(1 / 60, O()); }
  const top = Math.max(...F.u.map(Math.abs), ...F.v.map(Math.abs));
  F.project(30);
  let sum = 0, n = 0;
  const { u, v, nx, ny } = F;
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = i + j * nx; sum += Math.abs(u[c + 1] - u[c] + v[c + nx] - v[c]); n++;
  }
  assert.ok(F.maxDiv() / top < 0.02, `worst cell ${(F.maxDiv() / top * 100).toFixed(2)}% of top speed`);
  assert.ok(sum / n / top < 0.001, `average ${(sum / n / top * 100).toFixed(3)}%`);
});

test('no water flows through walls', () => {
  const F = makeFluid(120, 80, h);
  for (let j = 20; j < 60; j++) F.solid(60, j, true);
  let leak = 0;
  for (let t = 0; t < 300; t++) {
    F.splat(40 * h, 40 * h, 1500, 0, h * 4, null, 0);
    F.step(1 / 60, O());
    for (let j = 20; j < 60; j++) leak = Math.max(leak, Math.abs(F.u[60 + j * F.nx]), Math.abs(F.u[61 + j * F.nx]));
  }
  assert.equal(leak, 0);
});

test('ink in a closed tank is never lost', () => {
  const F = makeFluid(160, 100, h);
  F.splat(80 * h, 50 * h, 0, 0, h * 6, [1, 1, 1], 1);
  const t0 = F.total();
  for (let t = 0; t < 600; t++) { stir(F, t / 60); F.step(1 / 60, O()); }
  assert.ok(Math.abs(F.total() / t0 - 1) < 0.001, `${(F.total() / t0 * 100).toFixed(2)}% kept`);
});

test('heavy ink sinks, neutral ink stays, light ink rises', () => {
  const moved = w => {
    const F = makeFluid(100, 160, h);
    F.splat(50 * h, 80 * h, 0, 0, h * 4, [1, 0, 0], 2);
    const cy = () => { let m = 0, y = 0; for (let j = 0; j < F.ny; j++) for (let i = 0; i < F.nx; i++) { const q = F.d[i + j * F.nx]; m += q; y += q * j; } return y / m * h; };
    const y0 = cy();
    for (let t = 0; t < 120; t++) F.step(1 / 60, O({ weight: w * 500 }));
    return cy() - y0;
  };
  const [heavy, neutral, light] = [moved(1), moved(0), moved(-1)];
  assert.ok(heavy > 100, `heavy moved ${heavy.toFixed(0)} px`);
  assert.ok(Math.abs(neutral) < 5, `neutral moved ${neutral.toFixed(0)} px`);
  assert.ok(light < -100, `light moved ${light.toFixed(0)} px`);
  assert.ok(Math.abs(heavy + light) < 10, 'sinking and rising should mirror each other');
});

for (const visc of [120, 600]) {
  test(`thickness ${visc} slows a shear wave at the exact rate`, () => {
    const nx = 400, ny = 42, F = makeFluid(nx, ny, h), Ly = (ny - 2) * h, k = Math.PI / Ly, U = 100;
    for (let j = 1; j < ny - 1; j++) for (let i = 2; i < nx - 1; i++) F.u[i + j * nx] = U * Math.cos(k * ((j + 0.5) * h - h));
    const amp = () => { let a = 0, b = 0; const i = nx / 2 | 0; for (let j = 1; j < ny - 1; j++) { const c = Math.cos(k * ((j + 0.5) * h - h)); a += F.u[i + j * nx] * c; b += c * c; } return a / b; };
    const a0 = amp(), T = 2;
    for (let t = 0; t < 60 * T; t++) F.step(1 / 60, O({ visc }));
    const got = amp() / a0, exact = Math.exp(-visc * k * k * T);
    assert.ok(Math.abs(got / exact - 1) < 0.03, `kept ${(got * 100).toFixed(1)}%, exact ${(exact * 100).toFixed(1)}%`);
  });
}

function river() {
  const nx = 170, ny = 85, H = 8, F = makeFluid(nx, ny, H), U = 260, R = 7, ci = 41, cj = 43;
  F.edges(true); F.inflow = U;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if ((i - ci) ** 2 + (j - cj) ** 2 <= R * R + 0.5) { F.s[i + j * nx] = 0; F.fix[i + j * nx] = 1; }
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx; i++) { const c = i + j * nx; if (F.s[c] && (F.s[c - 1] || i === 1)) F.u[c] = U; }
  F.project(200);
  return { F, nx, ny, H, U, R, ci, cj };
}

test('river: as much water flows out as flows in', () => {
  const { F, nx, ny } = river();
  let worst = 0;
  for (let t = 0; t < 600; t++) {
    F.step(1 / 60, O({ curl: 8 }));
    let qin = 0, qout = 0;
    for (let j = 1; j < ny - 1; j++) { qin += F.u[1 + j * nx]; qout += F.u[nx - 1 + j * nx]; }
    worst = Math.max(worst, Math.abs(qout - qin) / qin);
  }
  assert.ok(worst < 0.05, `mismatch up to ${(worst * 100).toFixed(1)}%`);
});

test('river: the rock sheds swirls at the real-world rate (Strouhal about 0.2)', () => {
  const { F, nx, U, R, ci, cj, H } = river();
  const D = (2 * R + 1) * H, probe = ci + Math.round(3 * D / H) + cj * nx, sig = [];
  for (let t = 0; t < 60 * 30; t++) { F.step(1 / 60, O({ curl: 8 })); if (t > 60 * 10) sig.push(F.v[probe]); }
  const cross = [];
  for (let k = 1; k < sig.length; k++) if (sig[k - 1] < 0 && sig[k] >= 0) cross.push(k);
  assert.ok(cross.length > 3, 'no swirls were shed');
  const period = (cross[cross.length - 1] - cross[0]) / (cross.length - 1) / 60, St = D / (period * U);
  assert.ok(St > 0.17 && St < 0.25, `Strouhal ${St.toFixed(3)}`);
});

test('heavy ink resting on the floor leaves the water still', () => {
  const nx = 120, ny = 80, F = makeFluid(nx, ny, h);
  for (let j = 60; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const c = i + j * nx; F.d[c] = 1; F.r[c] = 1; }
  let top = 0;
  for (let t = 0; t < 300; t++) {
    F.step(1 / 60, O({ weight: 500, curl: 8 }));
    for (let c = 0; c < F.n; c++) top = Math.max(top, Math.abs(F.u[c]), Math.abs(F.v[c]));
  }
  assert.ok(top < 10, `water moved at up to ${top.toFixed(1)} px/s`);
});

test('the whirlpool stays near the middle of the tank', () => {
  const nx = 170, ny = 85, H = 8, F = makeFluid(nx, ny, H), cx = nx * H / 2, cy = ny * H / 2;
  const m = Math.min(nx - 2, ny - 2) * H, rc = m * 0.16, G = 2 * Math.PI * rc * 520 * Math.min(1, m / 550) / 0.638;
  const vt = r => r < 1e-6 ? 0 : G / (2 * Math.PI * r) * (1 - Math.exp(-(r * r) / (rc * rc)));
  for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const c = i + j * nx;
    let x = i * H - cx, y = (j + 0.5) * H - cy, r = Math.hypot(x, y);
    if (F.s[c - 1]) F.u[c] = -vt(r) * y / (r || 1);
    x = (i + 0.5) * H - cx; y = j * H - cy; r = Math.hypot(x, y);
    if (F.s[c - nx]) F.v[c] = vt(r) * x / (r || 1);
  }
  F.project(200);
  const centre = () => {
    let best = 0, bx = 0, by = 0;
    for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) {
      const c = i + j * nx, w = (F.v[c + 1] - F.v[c - 1]) - (F.u[c + nx] - F.u[c - nx]);
      if (w > best) { best = w; bx = i; by = j; }
    }
    return [bx * H, by * H];
  };
  const [x0, y0] = centre();
  let far = 0;
  for (let t = 0; t < 300; t++) {
    F.step(1 / 60, O({ curl: 8 }));
    if (t % 30 === 29) { const [x, y] = centre(); far = Math.max(far, Math.hypot(x - x0, y - y0)); }
  }
  assert.ok(far < rc * 0.5, `centre wandered ${far.toFixed(0)} px (core radius ${rc.toFixed(0)} px)`);
});
