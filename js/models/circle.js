// The unit circle unrolled: the same turning point drawn against its angle makes a sine curve.
import { THREE, V, kit, phys, ball, arrow, line, setOpacity, tube, out } from './kit.js';
const D = Math.PI / 180, Z = 2.9 / 720;
export default async function create() {
  const { group, parts, reg } = kit(), g = new THREE.Group(); g.position.z = 1.1; group.add(g);
  const ring = []; for (let i = 0; i < 72; i++) ring.push([Math.cos(i * 5 * D), Math.sin(i * 5 * D), 0]); reg('circle', tube(ring, .012, phys('#2c3650'), { seg: 160, sides: 8, closed: true }), g);
  const ax = line(2, '#2c3650', { opacity: .5 }), ay = line(2, '#2c3650', { opacity: .5 }); ax.userData.set(t => V(-1.25 + 2.5 * t, 0, 0)); ay.userData.set(t => V(0, -1.25 + 2.5 * t, 0)); g.add(ax, ay);
  const pt = reg('point', ball(.06, phys('#1a2036')), g), hyp = reg('radius', arrow('#1a2036', .014), g), co = reg('cos', arrow('#2f6fc4', .02), g), si = reg('sin', arrow('#d1432e', .02), g), arc = line(80, '#b7791f'); g.add(arc);
  const sw = reg('wave', line(361, '#d1432e'), g), cw = reg('cosWave', line(361, '#2f6fc4'), g), hel = line(361, '#1a2036', { opacity: .4 }), link = line(2, '#d1432e', { opacity: .5 }); g.add(hel, link); let q = { a: 30, A: 1, B: 1, C: 0 };
  const dotS = ball(.045, phys('#d1432e')); g.add(dotS); let key = '', age = 0;
  return {
    group, parts, pickables: [parts.circle, pt, co, si, hyp], anchor(id, p) { const c = Math.cos(q.a * D), s = Math.sin(q.a * D); if (id === 'cos') return g.localToWorld(p.set(c / 2, 0, 0)); if (id === 'sin') return g.localToWorld(p.set(c, s / 2, 0)); if (id === 'radius') return g.localToWorld(p.set(c / 2, s / 2, 0)); if (id === 'angle') return g.localToWorld(p.set(.3 * Math.cos(q.a * D / 2), .3 * Math.sin(q.a * D / 2), 0)); if (id === 'wave') return g.localToWorld(p.set(1.3, q.A * Math.sin(q.B * 450 * D + q.C * D), -450 * Z)); return g.localToWorld(p.set(c, s, 0)); },
    update(s, dt = 0) {
      age = s.move ? age + dt : 9; for (const l of [sw, cw, hel]) l.geometry.setDrawRange(0, Math.ceil(361 * out(age / 1.8))); // the waves draw themselves once
      const o = s.params; q = { a: o.angle, A: o.amp ?? 1, B: o.freq ?? 1, C: o.shift ?? 0 }; const c = Math.cos(q.a * D), n = Math.sin(q.a * D), O = V(0, 0, 0); pt.position.set(c, n, 0); hyp.userData.set(O, V(c, n, 0)); co.userData.set(V(0, 0, .01), V(c, 0, 0)); si.userData.set(V(c, 0, .01), V(0, n, 0)); arc.userData.set(t => V(.24 * Math.cos(t * q.a * D), .24 * Math.sin(t * q.a * D), 0));
      const k = [q.A, q.B, q.C].map(v => v.toFixed(3)).join(); if (k !== key) { key = k; sw.userData.set(t => V(1.3, q.A * Math.sin((q.B * t * 720 + q.C) * D), -t * 720 * Z)); cw.userData.set(t => V(1.3, q.A * Math.cos((q.B * t * 720 + q.C) * D), -t * 720 * Z)); hel.userData.set(t => V(Math.cos(t * 720 * D), Math.sin(t * 720 * D), -t * 720 * Z)); }
      const y = q.A * Math.sin((q.B * q.a + q.C) * D); dotS.position.set(1.3, y, -q.a * Z); link.userData.set(t => (t ? dotS.position : pt.position));
      setOpacity(co, s.layers.triangle); setOpacity(si, s.layers.triangle); setOpacity(sw, s.layers.sine); setOpacity(dotS, s.layers.sine); setOpacity(link, s.layers.sine); setOpacity(cw, s.layers.cosine); setOpacity(hel, s.layers.helix);
    },
    measure() { const c = Math.cos(q.a * D), n = Math.sin(q.a * D), w = ((q.a % 360) + 360) % 360, ax = Math.abs(w % 90) < .25 || Math.abs(w % 90 - 90) < .25, t = Math.abs(c) < .003 ? null : n / c; return { deg: { label: 'Angle', value: q.a, unit: '°', digits: 0 }, rad: { label: 'In radians', value: q.a / 180, text: `${(q.a / 180).toFixed(3)}π = ${(q.a * D).toFixed(3)}` }, cos: { label: 'cos (across)', value: c, unit: '', digits: 3 }, sin: { label: 'sin (up)', value: n, unit: '', digits: 3 }, tan: { label: 'tan (slope)', value: t, text: t === null ? 'undefined' : undefined, unit: '', digits: 3 }, quad: { label: 'Quadrant', value: ax ? 0 : Math.floor(w / 90) + 1, text: ax ? 'on an axis' : ['I', 'II', 'III', 'IV'][Math.floor(w / 90)] }, period: { label: 'Period of the wave', value: 360 / q.B, unit: '°', digits: 0 }, wave: { label: 'Wave height here', value: q.A * Math.sin((q.B * q.a + q.C) * D), unit: '', digits: 3 } }; },
  };
}
