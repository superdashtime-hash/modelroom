// The models must obey the science they show.
import test from 'node:test'; import assert from 'node:assert/strict';
import { elements, position } from '../js/models/orbit.js'; import { settle } from '../js/models/molecule.js';
test('orbit: Earth takes a year; √2 × circular speed escapes; energy is conserved', () => {
  const e = elements(29.785, 1); assert.ok(Math.abs(e.period - 1) < .003); assert.ok(e.e < .001);
  assert.ok(elements(e.escape + .2, 1).bound === false && elements(e.escape - .2, 1).bound);
  for (const v of [22, 36, 45]) { const o = elements(v, 1), E = t => { const h = 1e-5, a = position(o, t - h), b = position(o, t + h), p = position(o, t); return ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) / (8 * h * h) - o.mu / Math.hypot(...p); }; assert.ok(Math.abs(E(.1) / E(.37) - 1) < 1e-3, `v=${v}`); }
});
test('molecule: repulsion alone gives the textbook shapes, and water can be fitted', () => {
  const angs = (b, l, k) => { const P = settle(b, l, k), o = []; for (let i = 0; i < b; i++) for (let j = i + 1; j < b; j++) o.push(P[i].angleTo(P[j]) * 180 / Math.PI); return o.sort((x, y) => x - y); };
  for (const [b, a] of [[2, 180], [3, 120], [4, 109.47], [5, 90], [6, 90]]) assert.ok(Math.abs(angs(b, 0, 1.25)[0] - a) < 1, `${b}: ${angs(b, 0, 1.25)[0]}`);
  assert.ok(angs(2, 2, 1.8)[0] < 104.2 && angs(2, 2, 1)[0] > 109, `water ${angs(2, 2, 1.8)[0]}`);
  assert.ok(Math.abs(angs(4, 2, 1.25)[5] - 180) < 3, 'square planar'); assert.ok(angs(2, 3, 1.25)[0] > 176, 'linear with 3 lone pairs');
  assert.ok(Math.abs(angs(3, 2, 1.25)[0] - 90) < 6, 'T-shape'); 
  // The lesson promises this: fit the push to water, then predict ammonia (measured 106.7 degrees).
  let k = 1; while (angs(2, 2, k)[0] > 104.5) k += .01;
  assert.ok(Math.abs(angs(3, 1, k)[0] - 106.7) < .5, `ammonia predicted at ${angs(3, 1, k)[0]}`);
});
