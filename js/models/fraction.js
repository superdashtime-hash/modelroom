// Two fractions as pies and as points on one number line.
import { THREE, V, kit, phys, mesh, ball, setOpacity, out, back } from './kit.js';
const gcd = (a, b) => (b ? gcd(b, a % b) : a), slice = (n, r = .62) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.absarc(0, 0, r, Math.PI / 2 - 2 * Math.PI / n, Math.PI / 2, false); s.lineTo(0, 0); return new THREE.ExtrudeGeometry(s, { depth: .16, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 40 }); };
export default async function create() {
  const { group, parts, reg } = kit(), on = [phys('#d9542b'), phys('#2e6fb0')], off = [phys('#fff8ec'), phys('#fff8ec')], key = ['', ''], was = [[0, 0], [0, 0]];
  const G = ['first', 'second'].map((id, i) => { const g = reg(id, new THREE.Group()); g.position.y = i ? -.42 : 1; return g; });
  const nl = reg('line', new THREE.Group()), dark = phys('#33302b'); nl.position.y = -1.45; nl.add(mesh(new THREE.BoxGeometry(3.1, .035, .05), dark)); for (let i = 0; i <= 8; i++) nl.add(mesh(new THREE.BoxGeometry(.02, i % 4 ? .1 : .24, .06), dark, [-1.5 + i * 3 / 8, 0, 0]));
  const pin = [0, 1].map(i => { const b = ball(.075, on[i].clone()); nl.add(b); return b; }); let S = [1, 2, 1, 4];
  const F = (n, d) => `${n}/${d}`, low = (n, d) => { const g = gcd(n, d); return d / g === 1 ? `${n / g}` : F(n / g, d / g); };
  return {
    group, parts, pickables: [...G, nl],
    anchor(id, p) { if (id === 'line') return p.set(0, -1.45, .06); if (id === 'one') return p.set(0, -1.32, .06); if (id === 'top') return p.set(-.45, 1.25, .2); if (id === 'bottom') return p.set(-1.0, .72, .2); return p.set(1.1, id === 'first' ? 1 : -.42, .2); },
    update(s, dt = 0) {
      const q = s.params, n = [Math.round(q.a), Math.round(q.c)], d = [Math.round(q.b), Math.round(q.d)]; S = [n[0], d[0], n[1], d[1]];
      G.forEach((g, i) => {
        const N = Math.min(n[i], 2 * d[i]), k = `${N}/${d[i]}`; if (k !== key[i]) { key[i] = k; const [N0, d0] = was[i]; was[i] = [N, d[i]]; g.children.forEach(c => c.geometry.dispose()); g.clear(); const geo = slice(d[i]); for (let w = 0; w < 2; w++) for (let j = 0; j < d[i]; j++) { const m = mesh(geo, w * d[i] + j < N ? on[i] : off[i], [w ? .72 : -.72, 0, 0]); m.rotation.z = -j * 2 * Math.PI / d[i]; m.userData.mid = Math.PI / 2 - (j + .5) * 2 * Math.PI / d[i]; m.userData.w = w; const f = w * d[i] + j; m.userData.t = d0 !== d[i] ? -f * .03 : (f < N) !== (f < N0) ? 0 : 9; g.add(m); } }
        g.children.forEach(m => { const u = m.userData.t = s.move ? m.userData.t + dt : 9, e = .02 + s.explode * .16 + .14 * (1 - out(u / .5)); m.scale.setScalar(.6 + .4 * back(u / .4)); m.position.x = (m.userData.w ? .72 : -.72) + e * Math.cos(m.userData.mid); m.position.y = e * Math.sin(m.userData.mid); });
        const x = -1.5 + 1.5 * n[i] / d[i]; pin[i].position.set(s.move ? pin[i].position.x + (x - pin[i].position.x) * (1 - Math.exp(-dt * 9)) : x, i ? -.13 : .13, .05);
      });
      setOpacity(G[1], s.layers.second); setOpacity(pin[1], s.layers.second); setOpacity(nl, s.layers.line);
    },
    measure() {
      const [a, b, c, d] = S, x = a * d, y = c * b, sn = x + y, df = x - y;
      return { first: { label: 'Orange', value: a / b, text: `${F(a, b)} = ${+(a / b).toFixed(3)}` }, second: { label: 'Blue', value: c / d, text: `${F(c, d)} = ${+(c / d).toFixed(3)}` }, simple: { label: 'Orange, simplest form', value: 0, text: low(a, b) }, compare: { label: 'Compare', value: Math.sign(df), text: `${F(a, b)} ${df > 0 ? '>' : df < 0 ? '<' : '='} ${F(c, d)}` }, sum: { label: 'Added together', value: a / b + c / d, text: low(sn, b * d) }, diff: { label: 'Difference', value: Math.abs(a / b - c / d), text: df ? low(Math.abs(df), b * d) : '0' }, percent: { label: 'Orange as a percent', value: a / b * 100, unit: '%', digits: 0 } };
    },
  };
}
