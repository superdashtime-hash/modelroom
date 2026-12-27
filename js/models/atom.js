// Build an atom from protons, neutrons and electrons; element, charge and mass follow.
import { THREE, V, kit, phys, ball, setOpacity, line } from './kit.js';
const EL = 'Hydrogen H,Helium He,Lithium Li,Beryllium Be,Boron B,Carbon C,Nitrogen N,Oxygen O,Fluorine F,Neon Ne,Sodium Na,Magnesium Mg,Aluminum Al,Silicon Si,Phosphorus P,Sulfur S,Chlorine Cl,Argon Ar,Potassium K,Calcium Ca'.split(',').map(s => s.split(' ')), CAP = [2, 8, 8, 2];
const STABLE = { 1: [0, 1], 2: [1, 2], 3: [3, 4], 4: [5], 5: [5, 6], 6: [6, 7], 7: [7, 8], 8: [8, 9, 10], 9: [10], 10: [10, 11, 12], 11: [12], 12: [12, 13, 14], 13: [14], 14: [14, 15, 16], 15: [16], 16: [16, 17, 18, 20], 17: [18, 20], 18: [18, 20, 22], 19: [20, 22], 20: [20, 22] };
export const shells = e => CAP.map(c => { const k = Math.min(c, e); e -= k; return k; });
export default async function create({ stage }) {
  const { group, parts, reg } = kit(), nuc = new THREE.Group(); group.add(nuc);
  const pr = reg('protons', new THREE.Group(), nuc), ne = reg('neutrons', new THREE.Group(), nuc), pm = phys('#d8432f'), nm = phys('#8d95a3'), em = phys('#2d6fd0'), geo = new THREE.SphereGeometry(.1, 28, 20);
  const mk = (g, m) => Array.from({ length: 22 }, () => { const b = new THREE.Mesh(geo, m); b.castShadow = true; g.add(b); return b; }), PP = mk(pr, pm), NN = mk(ne, nm);
  const el = reg('electrons', new THREE.Group()), E = Array.from({ length: 20 }, () => { const b = ball(.052, em, null, 20); el.add(b); return b; }), sh = reg('shells', new THREE.Group()), rad = i => .72 + i * .36; for (let i = 0; i < 4; i++) { const l = line(120, '#4a5563', { opacity: .75 }); l.userData.set(t => V(rad(i) * Math.cos(t * 6.2832), 0, rad(i) * Math.sin(t * 6.2832))); sh.add(l); }
  let q = { p: 6, n: 6, e: 6 }, t = 0, last = [0, 0]; group.rotation.x = .5;
  const names = ['neutral', 'positive ion', 'negative ion'];
  return {
    group, parts, pickables: [pr, ne, el], anchor(id, p) { const k = { protons: PP[0], neutrons: NN[0], electrons: E[0] }[id]; if (k) return k.visible ? k.getWorldPosition(p) : false; const s = shells(q.e).filter(Boolean).length; return group.localToWorld(p.set(0, 0, id === 'valence' ? rad(Math.max(0, s - 1)) : -rad(0))); },
    update(s, dt) {
      q = { p: Math.round(s.params.protons), n: Math.round(s.params.neutrons), e: Math.round(s.params.electrons) }; t += dt * (stage.reduced ? 0 : .5); const N = q.p + q.n, R = .115 * Math.cbrt(N) * .95; let a = 0, b = 0;
      for (let i = 0; i < N; i++) { const isP = b * q.p >= a * q.n ? a < q.p : b >= q.n, f = N < 2 ? 0 : 1, rr = R * Math.cbrt((i + .5) / N) * f, y = 1 - 2 * ((i * .7549 + .3) % 1), h = Math.sqrt(1 - y * y), g = i * .5698 * 6.2832, m = isP ? PP[a++] : NN[b++]; m.position.set(rr * h * Math.cos(g), rr * y, rr * h * Math.sin(g)); }
      PP.forEach((m, i) => { m.visible = i < q.p; }); NN.forEach((m, i) => { m.visible = i < q.n; });
      const S = shells(q.e); let k = 0; S.forEach((c, i) => { sh.children[i].visible = c > 0; for (let j = 0; j < c; j++) { const g = j / c * 6.2832 + t * (1 - i * .18) * (i % 2 ? -1 : 1) + i; E[k++].position.set(rad(i) * Math.cos(g), 0, rad(i) * Math.sin(g)); } }); E.forEach((m, i) => { m.visible = i < q.e; });
      setOpacity(nuc, s.layers.nucleus); setOpacity(el, s.layers.electrons); setOpacity(sh, s.layers.electrons);
    },
    measure() {
      const c = q.p - q.e, S = shells(q.e), o = S.filter(Boolean), v = o.length ? o.at(-1) : 0, ok = (STABLE[q.p] || []).includes(q.n), full = q.e === 2 || (o.length > 1 && o.length < 4 && v === 8);
      return { element: { label: 'Element', value: q.p, text: EL[q.p - 1].join(' ') }, mass: { label: 'Mass number', value: q.p + q.n, unit: '', digits: 0 }, charge: { label: 'Charge', value: c, text: c === 0 ? '0 (neutral)' : `${Math.abs(c)}${c > 0 ? '+' : '−'} (${c > 0 ? names[1] : names[2]})` }, isotope: { label: 'Isotope', value: q.n, text: `${EL[q.p - 1][0]}-${q.p + q.n}` }, stable: { label: 'Nucleus', value: ok ? 1 : 0, text: ok ? 'stable' : 'not a stable isotope' }, shells: { label: 'Electrons in shells', value: 0, text: o.join(', ') || 'none' }, valence: { label: 'Outer electrons', value: v, unit: '', digits: 0 }, full: { label: 'Outer shell', value: full ? 1 : 0, text: full ? 'full' : 'not full' }, neutrons: { label: 'Neutrons', value: q.n, unit: '', digits: 0 } };
    },
  };
}
