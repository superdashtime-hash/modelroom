// One traveling wave seen two ways: a rope (transverse) and air (longitudinal), with an optional second wave.
import { THREE, V, kit, phys, setOpacity, arrow } from './kit.js';
const L = 3.6, N = 73;
export default async function create() {
  const { group, parts, reg } = kit(), M = new THREE.Matrix4(), mk = (id, n, r, c) => { const m = reg(id, new THREE.InstancedMesh(new THREE.SphereGeometry(r, 18, 12), phys(c), n)); m.frustumCulled = false; return m; };
  const rope = mk('rope', N, .042, '#e4572e'), two = mk('second', N, .026, '#5aa9c9'), sum = mk('sum', N, .034, '#f4ecd8'), air = mk('air', 36 * 9, .026, '#8fc7dc'), mark = reg('particle', new THREE.Mesh(new THREE.SphereGeometry(.085, 28, 18), phys('#ffd166')));
  const wl = reg('wavelength', arrow('#ffd166', .012)), am = reg('amplitude', arrow('#7fd8c4', .012)); let q = { A: .4, l: 1.2, f: 1, t: 0, B: 0, ph: 0 };
  const y1 = x => q.A * Math.sin(2 * Math.PI * (x / q.l - q.f * q.t)), y2 = x => q.B * Math.sin(2 * Math.PI * (x / q.l - q.f * q.t) + q.ph), X = i => -L / 2 + i / (N - 1) * L;
  const crest = (k = .25) => { let x = ((q.f * q.t + k) % 1) * q.l; while (x < .1) x += q.l; return x - L / 2 + (L / 2 % q.l ? 0 : 0); }, cx = k => { const base = (q.f * q.t + k) * q.l; let x = base % q.l; while (x > -L / 2 + q.l * .15) x -= q.l; while (x < -L / 2 + .15) x += q.l; return x; };
  return {
    group, parts, pickables: [rope, air, sum, two, mark], timeline: s => ({ max: 10, rate: .6 }),
    anchor(id, p) { if (id === 'crest') { const x = cx(.25) + q.l; return p.set(x > L / 2 ? x - q.l : x, .45 + q.A + .05, 0); } if (id === 'trough') { const x = cx(.75); return p.set(x, .45 - q.A - .05, 0); } if (id === 'compression') return p.set(cx(.5), -.95, .3); if (id === 'rarefaction') return p.set(cx(0), -.95, .3); if (id === 'wavelength' || id === 'amplitude') return parts[id].localToWorld(p.set(0, parts[id].children[1].position.y / 2, 0)); return parts[id].getWorldPosition(p); },
    update(s) {
      const o = s.params; q = { A: o.amp, l: o.length, f: o.freq, t: s.time, B: o.amp2 ?? 0, ph: (o.phase ?? 0) * Math.PI / 180 }; const u = V(0, 0, 0);
      for (let i = 0; i < N; i++) { const x = X(i); rope.setMatrixAt(i, M.makeTranslation(x, .45 + y1(x), 0)); two.setMatrixAt(i, M.makeTranslation(x, .45 + y2(x), -.25)); sum.setMatrixAt(i, M.makeTranslation(x, .45 + y1(x) + y2(x), .25)); }
      for (let i = 0; i < 36; i++) for (let j = 0; j < 9; j++) { const x = -L / 2 + (i + .5) / 36 * L; air.setMatrixAt(i * 9 + j, M.makeTranslation(x + .22 * q.l * q.A * Math.sin(2 * Math.PI * (x / q.l - q.f * q.t)), -.95 + (j % 3 - 1) * .17 + (i % 2) * .05, ((j / 3 | 0) - 1) * .17)); }
      for (const m of [rope, two, sum, air]) { m.instanceMatrix.needsUpdate = true; m.boundingSphere = null; }
      mark.position.set(X(30), .45 + y1(X(30)), 0); const c = cx(.25); wl.userData.set(u.set(c, .45 + q.A + .16, 0), V(q.l, 0, 0)); am.userData.set(u.set(c, .45, .06), V(0, Math.max(.001, q.A), 0));
      setOpacity(rope, s.layers.rope); setOpacity(mark, s.layers.rope); setOpacity(air, s.layers.air); const b = (s.layers.second || 0); setOpacity(two, b); setOpacity(sum, b); setOpacity(wl, s.layers.marks); setOpacity(am, s.layers.marks);
    },
    measure() { const S = Math.hypot(q.A + q.B * Math.cos(q.ph), q.B * Math.sin(q.ph)); return { clock: { label: 'Time', value: q.t, unit: 's', digits: 1 }, speed: { label: 'Wave speed', value: q.f * q.l, unit: 'm/s', digits: 2 }, period: { label: 'Period', value: 1 / q.f, unit: 's', digits: 2 }, wavelength: { label: 'Wavelength', value: q.l, unit: 'm', digits: 2 }, frequency: { label: 'Frequency', value: q.f, unit: 'Hz', digits: 2 }, total: { label: 'Combined amplitude', value: S, unit: 'm', digits: 2 } }; },
  };
}
