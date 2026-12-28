// One curve y = a·f(x − h) + k on a grid, with its slope and the area from 0 to x.
import { THREE, V, kit, phys, ball, line, cyl, setOpacity, out } from './kit.js';
export const F = [ // value, slope, antiderivative of f
  [u => u, () => 1, u => u * u / 2], [u => u * u, u => 2 * u, u => u ** 3 / 3], [u => u ** 3, u => 3 * u * u, u => u ** 4 / 4], [u => Math.abs(u), u => (u ? Math.sign(u) : NaN), u => u * Math.abs(u) / 2],
  [u => 2 ** u, u => 2 ** u * Math.LN2, u => 2 ** u / Math.LN2], [u => (u < 0 ? NaN : Math.sqrt(u)), u => (u <= 0 ? NaN : .5 / Math.sqrt(u)), u => (u < 0 ? NaN : u ** 1.5 * 2 / 3)]];
export const at = ({ kind, a, h, k }, x) => { const [f, d, I] = F[Math.round(kind)]; return { y: a * f(x - h) + k, slope: a * d(x - h), area: a * (I(x - h) - I(-h)) + k * x }; };
const n = v => String(+Math.abs(v).toFixed(2));
export function equation({ kind, a, h, k }) {
  kind = Math.round(kind); const A = Math.abs(a) === 1 && kind !== 4 ? (a < 0 ? '−' : '') : (a < 0 ? '−' : '') + n(a), K = k ? ` ${k < 0 ? '−' : '+'} ${n(k)}` : '', u = h ? `x ${h < 0 ? '+' : '−'} ${n(h)}` : 'x', p = h ? `(${u})` : 'x';
  if (!a) return `y = ${k < 0 ? '−' : ''}${n(k)}`; if (kind === 4) return `y = ${A === '1' ? '' : A === '−1' ? '−' : `${A} · `}2^(${u})${K}`.replace('2^(x)', '2ˣ');
  return `y = ${A}${[p, p + '²', p + '³', `|${u}|`, '', `√(${u})`][kind]}${K}`;
}
function label(t) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.font = '600 40px Figtree, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(t, 32, 34); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: '#26314a', transparent: true, depthWrite: false })); s.scale.setScalar(.3); s.raycast = () => {}; return s; }
const S = .4, Y0 = -1; // world size of one unit; the x-axis sits low so there is room for tall curves
export default async function create() {
  const { group, parts, reg } = kit(), ax = reg('axes', new THREE.Group()), dark = phys('#26314a'), lo = -5, hi = 10; let q = null, key = '', kind = -1, age = 0, m = 0;
  const pts = []; for (let i = -6; i <= 6; i++) pts.push(V(i * S, lo * S + Y0 + .8, 0), V(i * S, hi * S + Y0 - .8, 0)); for (let j = -3; j <= 8; j++) pts.push(V(-6 * S, j * S + Y0, 0), V(6 * S, j * S + Y0, 0));
  const grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#26314a', transparent: true, opacity: .16 })); grid.raycast = () => {}; group.add(grid);
  ax.add(cyl(V(-6.1 * S, Y0, 0), V(6.1 * S, Y0, 0), .014, dark), cyl(V(0, -3 * S + Y0, 0), V(0, 8.2 * S + Y0, 0), .014, dark)); for (let i = -6; i <= 6; i += 2) if (i) { const s = label(String(i).replace('-', '−')); s.position.set(i * S, Y0 - .17, .02); ax.add(s); } for (const j of [-2, 2, 4, 6, 8]) { const s = label(String(j).replace('-', '−')); s.position.set(-.2, j * S + Y0, .02); ax.add(s); }
  const N = 260, mat = phys('#c2412a'), curve = reg('curve', new THREE.Group()), dots = new THREE.InstancedMesh(new THREE.SphereGeometry(.032, 10, 8), mat, N * 4); dots.frustumCulled = false; curve.add(dots); const M = new THREE.Matrix4();
  const mk = reg('marker', ball(.085, dark.clone())), tan = line(2, '#1f5f8b'), tan2 = cyl(V(0, 0, 0), V(1, 0, 0), .018, phys('#1f5f8b')); reg('tangent', tan2); group.add(tan); tan.visible = false;
  const area = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#e0a13a', transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false })); area.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(120 * 6 * 3), 3)); area.frustumCulled = false; area.position.z = -.01; reg('area', area);
  const inY = y => y >= -3 && y <= 8.2, W = (x, y, z = 0) => V(x * S, y * S + Y0, z);
  return {
    group, parts, pickables: [mk, ax, curve], anchor(id, p) { if (id === 'origin') return p.copy(W(0, 0)); if (!q || !Number.isFinite(q.v.y) || !inY(q.v.y)) return false; return p.copy(W(q.x, q.v.y, .05)); },
    update(L, dt = 0) {
      const o = { ...L.params, kind: Math.round(L.params.kind) }; if (o.kind !== kind) { kind = o.kind; age = 0; } age = L.move ? age + dt : 9; const drawn = () => { dots.count = Math.ceil(m * out(age / 1.3)); }; mk.scale.setScalar(L.move ? 1 + .09 * Math.sin(age * 3) : 1); q = { ...o, v: at(o, o.x) }; const { y, slope } = q.v, ok = Number.isFinite(y) && inY(y); mk.visible = ok; if (ok) mk.position.copy(W(o.x, y, .02));
      const t = ok && Number.isFinite(slope) && L.layers.tangent > .02; tan2.visible = t; if (t) { const r = 1.6 / Math.hypot(1, slope); tan2.position.copy(W(o.x, y, .05)); tan2.quaternion.setFromUnitVectors(V(0, 1, 0), V(1, slope, 0).normalize()); tan2.scale.set(1, r * 2 * S * 1.6, 1); setOpacity(tan2, L.layers.tangent); }
      area.visible = L.layers.area > .02; if (area.visible) { const P = area.geometry.attributes.position, c = v => Math.max(-3, Math.min(8.2, Number.isFinite(v) ? v : 0)); for (let i = 0; i < 120; i++) { const a = o.x * i / 120, b = o.x * (i + 1) / 120, p = W(a, 0), r = W(b, 0), s = W(a, c(at(o, a).y)), u = W(b, c(at(o, b).y)); [p, r, u, p, u, s].forEach((v, j) => P.setXYZ(i * 6 + j, v.x, v.y, 0)); } P.needsUpdate = true; area.material.opacity = .55 * L.layers.area; }
      const k = [o.kind, o.a, o.h, o.k].map(v => v.toFixed(3)).join(); if (k === key) return drawn(); key = k; m = 0; let last = null;
      for (let i = 0; i <= N && m < N * 4; i++) { const x = -6 + 12 * i / N, y1 = at(o, x).y; if (Number.isFinite(y1)) { const steps = last && Math.abs(y1 - last[1]) < 30 ? Math.min(40, Math.ceil(Math.abs(y1 - last[1]) / .07)) || 1 : 1; for (let j = 1; j <= steps && m < N * 4; j++) { const f = j / steps, X = last ? last[0] + (x - last[0]) * f : x, Yy = last ? last[1] + (y1 - last[1]) * f : y1; if (inY(Yy)) dots.setMatrixAt(m++, M.makeTranslation(X * S, Yy * S + Y0, 0)); } last = [x, y1]; } else last = null; }
      drawn(); dots.instanceMatrix.needsUpdate = true; dots.boundingSphere = null;
    },
    measure() { const v = q.v, u = 'undefined here'; return { equation: { label: 'Equation', value: 0, text: equation(q) }, at: { label: 'Marker at x', value: q.x, digits: 2 }, height: { label: 'Height y', value: v.y, digits: 2, text: Number.isFinite(v.y) ? undefined : u }, slope: { label: 'Slope there', value: v.slope, digits: 2, text: Number.isFinite(v.slope) ? undefined : u }, area: { label: 'Area from 0 to x', value: v.area, digits: 2, text: Number.isFinite(v.area) ? undefined : u } }; },
  };
}
