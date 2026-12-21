const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadSim } = require('./sim.js');

const P = loadSim('pendulum.html', {
  before: 'const TAU=Math.PI*2;let set={g:1,fr:0,mr:1,lr:1};',
  expose: 'set,deriv,rk4,energy,arms,tips',
});
const S = P.set, D = Math.PI / 180, h = 1 / 600;
const reset = () => Object.assign(S, { g: 1, fr: 0, mr: 1, lr: 1 });

// An independent derivation: the Lagrangian in mass-matrix form, M * [α1, α2] = F.
function independent(a1, a2, w1, w2) {
  const [l1, l2] = P.arms(), g = 9.81 * S.g, m1 = 1, m2 = S.mr, c = Math.cos(a1 - a2), s = Math.sin(a1 - a2);
  const M11 = (m1 + m2) * l1 * l1, M12 = m2 * l1 * l2 * c, M22 = m2 * l2 * l2;
  const F1 = -m2 * l1 * l2 * w2 * w2 * s - (m1 + m2) * g * l1 * Math.sin(a1);
  const F2 = m2 * l1 * l2 * w1 * w1 * s - m2 * g * l2 * Math.sin(a2);
  const det = M11 * M22 - M12 * M12;
  return [(F1 * M22 - M12 * F2) / det, (M11 * F2 - M12 * F1) / det];
}

test('equations of motion match an independent derivation', () => {
  let worst = 0;
  for (let k = 0; k < 5000; k++) {
    Object.assign(S, { mr: 0.2 + Math.random() * 4.8, lr: 0.25 + Math.random() * 3.75, g: Math.random() * 3, fr: 0 });
    const st = [Math.random() * 7 - 3.5, Math.random() * 7 - 3.5, Math.random() * 20 - 10, Math.random() * 20 - 10];
    const p = P.deriv(...st), q = independent(...st);
    worst = Math.max(worst, Math.abs(p[2] - q[0]) / (1 + Math.abs(q[0])), Math.abs(p[3] - q[1]) / (1 + Math.abs(q[1])));
  }
  reset();
  assert.ok(worst < 1e-9, `biggest difference ${worst.toExponential(1)}`);
});

for (const [name, a1, a2, w1, w2] of [['Big drop', 110, 150, 0, 0], ['Upside down', 179, 180, 0, 0], ['Wild spin', 0, 0, 0, 14]]) {
  test(`${name}: energy holds for 60 s without friction`, () => {
    reset();
    const p = { a1: a1 * D, a2: a2 * D, w1, w2 }, e0 = P.energy(p);
    let worst = 0;
    for (let i = 0; i < 60 / h; i++) { P.rk4(p, h); worst = Math.max(worst, Math.abs(P.energy(p) / e0 - 1)); }
    assert.ok(worst < 1e-6, `energy error ${(worst * 100).toExponential(1)}%`);
  });
}

for (const [sign, name] of [[1, 'in step'], [-1, 'opposite']]) {
  test(`small swings, arms ${name}: period matches the textbook normal mode`, () => {
    reset();
    const p = { a1: 0.01, a2: sign * Math.SQRT2 * 0.01, w1: 0, w2: 0 };
    let t = 0, prev = p.a1;
    const cross = [];
    while (cross.length < 3 && t < 20) { P.rk4(p, h); t += h; if (prev < 0 && p.a1 >= 0) cross.push(t); prev = p.a1; }
    const T = cross[2] - cross[1], ideal = 2 * Math.PI / Math.sqrt(9.81 * (2 - sign * Math.SQRT2));
    assert.ok(Math.abs(T / ideal - 1) < 0.002, `${T.toFixed(4)} s vs ${ideal.toFixed(4)} s`);
  });
}

test('friction only ever takes energy away', () => {
  reset(); S.fr = 0.3;
  const p = { a1: 110 * D, a2: 150 * D, w1: 0, w2: 0 };
  let prev = P.energy(p), rises = 0;
  for (let i = 0; i < 30 / h; i++) { P.rk4(p, h); const e = P.energy(p); if (e > prev + 1e-9) rises++; prev = e; }
  reset();
  assert.equal(rises, 0);
});

test('chaos: twins started closer together stay together longer', () => {
  reset();
  const splitAfter = deg => {
    const a = { a1: 110 * D, a2: 150 * D, w1: 0, w2: 0 }, b = { ...a, a2: a.a2 + deg * D };
    let t = 0;
    while (t < 120) {
      P.rk4(a, h); P.rk4(b, h); t += h;
      const [, , ax, ay] = P.tips(a), [, , bx, by] = P.tips(b);
      if (Math.hypot(ax - bx, ay - by) > 0.6) break;
    }
    return t;
  };
  const times = [1, 0.1, 0.01].map(splitAfter);
  assert.ok(times[0] < times[1] && times[1] < times[2], `split after ${times.map(t => t.toFixed(1)).join(', ')} s`);
  assert.ok(times[2] < 60, 'even 0.01° apart, they should split within a minute');
});
