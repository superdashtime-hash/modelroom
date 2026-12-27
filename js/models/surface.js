// z = ax² + by² + cxy with a movable tangent plane, gradient and slice.
import * as THREE from 'three';
import { V, solid, arrow, setOpacity } from '../engine/geom.js';
import { out } from './kit.js';

const H = .34, RAD = 1.75; // vertical scale, domain radius
export default async function create({ plane }) {
  const group = new THREE.Group(), parts = {}, reg = (id, o) => { o.userData.part = id; parts[id] = o; return o; };
  const NR = 56, NT = 144, n = (NR + 1) * NT, geo = new THREE.BufferGeometry(), idx = [], pos = new Float32Array(n * 3), base = [];
  for (let i = 0; i <= NR; i++) for (let j = 0; j < NT; j++) { const r = RAD * i / NR, t = j / NT * 2 * Math.PI; base.push([r * Math.cos(t), r * Math.sin(t)]); if (i < NR) { const a = i * NT + j, b = i * NT + (j + 1) % NT; idx.push(a, a + NT, b, b, a + NT, b + NT); } }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setIndex(idx);
  const mat = new THREE.MeshPhysicalMaterial({ side: 2, roughness: .6, clearcoat: .15, clippingPlanes: [plane] }), U = { lo: { value: new THREE.Color('#1f3fa8') }, mid: { value: new THREE.Color('#f0d9b8') }, hi: { value: new THREE.Color('#c22a1c') }, lines: { value: 1 } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uLo: U.lo, uMid: U.mid, uHi: U.hi, uLines: U.lines });
    s.vertexShader = s.vertexShader.replace('void main() {', 'varying float vH;\nvoid main() {\nvH = position.y;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vH; uniform vec3 uLo, uMid, uHi; uniform float uLines;\nvoid main() {')
      .replace('#include <color_fragment>', `float k = clamp(vH / .85, -1., 1.); vec3 c = k > 0. ? mix(uMid, uHi, pow(k, .6)) : mix(uMid, uLo, pow(-k, .6));
        float q = vH / .1, w = fwidth(q); float ln = 1. - smoothstep(0., 1.4, abs(fract(q - .5) - .5) / max(w, 1e-4)); if (w > .5) ln = 0.;
        diffuseColor.rgb = mix(c, vec3(.10,.09,.18), ln * .75 * uLines);`);
  };
  const surf = reg('surface', new THREE.Mesh(geo, mat)); surf.frustumCulled = false; surf.castShadow = true; group.add(surf);

  const floor = new THREE.Group(), fl = new THREE.LineBasicMaterial({ color: '#55507a', transparent: true, opacity: .35 }), g = [];
  for (let i = -4; i <= 4; i++) { const x = i * .5, y = Math.sqrt(Math.max(0, 2 * 2 - x * x)); if (Math.abs(i) < 4) g.push(x, 0, -y, x, 0, y, -y, 0, x, y, 0, x); }
  floor.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(g, 3)), fl)); floor.position.y = -1.3; reg('floor', floor); group.add(floor);
  const axes = new THREE.Group(); for (const [d, c] of [[V(2.2, 0, 0), '#3b365c'], [V(0, 0, -2.2), '#3b365c'], [V(0, 1.6, 0), '#3b365c']]) { const a = arrow(c, .009); a.userData.set(V(0, -1.3, 0), d.y ? V(0, 2.7, 0) : d); axes.add(a); } reg('axes', axes); group.add(axes);

  const pt = reg('point', new THREE.Mesh(new THREE.SphereGeometry(.06, 32, 20), new THREE.MeshPhysicalMaterial({ color: '#1b1830', clearcoat: 1, roughness: .2 }))); group.add(pt);
  const drop = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineDashedMaterial({ color: '#1b1830', dashSize: .05, gapSize: .04 })); drop.frustumCulled = false; group.add(drop);
  const tan = reg('tangent', new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshPhysicalMaterial({ color: '#fffdf6', transparent: true, opacity: .62, side: 2, roughness: .3, depthWrite: false })));
  tan.add(new THREE.LineSegments(new THREE.EdgesGeometry(tan.geometry), new THREE.LineBasicMaterial({ color: '#1b1830' }))); group.add(tan);
  const grad = reg('gradient', arrow('#e0962a', .017)), gs = arrow('#e0962a', .011); group.add(grad); const floorGrad = gs; group.add(floorGrad);
  const SL = 120, slice = reg('slice', new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#1b1830', roughness: .5 }))); group.add(slice);

  plane.normal.set(0, 0, -1); let key = ''; const N = V(0, 0, 0), T = V(0, 0, 0), up = V(0, 0, 1);
  let S = {}, age = 0;
  return {
    group, parts, pickables: [surf, pt, tan, grad],
    anchor(id, p) {
      if (id === 'gradient') return grad.localToWorld(p.set(0, grad.children[1].position.y + .12, 0));
      if (id === 'tangent') return tan.localToWorld(p.set(.5, .5, 0));
      if (id === 'surface') { const x = -1.1, y = .7; return p.set(x, S.f(x, y) * H, -y); }
      if (id === 'slice') { const x = -.9; return p.set(x, S.f(x, S.cy) * H, -S.cy); }
      if (id === 'floor') return p.set(S.x, -1.3, -S.y);
      return pt.getWorldPosition(p);
    },
    update(s, dt = 0) {
      age = s.move ? age + dt : 9; group.scale.y = .03 + .97 * out(age / 1.4); // rises out of a flat sheet once
      const { a, b, c } = s.params; let { x, y } = s.params; const rr = Math.hypot(x, y); if (rr > RAD * .97) { x *= RAD * .97 / rr; y *= RAD * .97 / rr; }
      const f = (u, v) => a * u * u + b * v * v + c * u * v, fx = 2 * a * x + c * y, fy = 2 * b * y + c * x;
      S = { a, b, c, x, y, f, fx, fy, z: f(x, y), cy: 0 };
      const k = [a, b, c].map(q => q.toFixed(4)).join();
      if (k !== key) {
        key = k; const nn = geo.attributes.normal;
        base.forEach(([u, v], i) => { pos[i * 3] = u; pos[i * 3 + 1] = f(u, v) * H; pos[i * 3 + 2] = -v; N.set(-(2 * a * u + c * v) * H, 1, (2 * b * v + c * u) * H).normalize(); nn.setXYZ(i, N.x, N.y, N.z); });
        geo.attributes.position.needsUpdate = nn.needsUpdate = true; geo.computeBoundingSphere();
      }
      const cut = s.section > .01; // the slice moves from y = -R (nothing removed) to y = +R
      S.cy = cut ? -RAD + s.section * 2 * RAD : y; plane.constant = cut ? -S.cy : 99;
      pt.position.set(x, S.z * H, -y);
      const d = drop.geometry.attributes.position; d.setXYZ(0, x, S.z * H, -y); d.setXYZ(1, x, -1.3, -y); d.needsUpdate = true; drop.computeLineDistances();
      N.set(-fx * H, 1, fy * H).normalize(); tan.quaternion.setFromUnitVectors(up, N); tan.position.copy(pt.position).addScaledVector(N, .004);
      const m = Math.hypot(fx, fy), L = Math.min(1, m * .3); T.set(fx, m * m * H, -fy); if (m > 1e-4) T.normalize().multiplyScalar(L); else T.set(0, 0, 0);
      grad.userData.set(pt.position, T); T.set(fx, 0, -fy); if (m > 1e-4) T.normalize().multiplyScalar(L); floorGrad.userData.set(V(x, -1.295, -y), T);
      const half = Math.sqrt(Math.max(.0001, RAD * RAD - S.cy * S.cy)), pts = []; for (let i = 0; i <= SL / 3; i++) { const u = -half + 2 * half * i * 3 / SL; pts.push(V(u, f(u, S.cy) * H, -S.cy)); }
      if (s.layers.slice > .01) { const sk = k + S.cy.toFixed(3); if (slice.userData.k !== sk) { slice.userData.k = sk; slice.geometry.dispose(); slice.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, .014, 8); } }
      U.lines.value = s.layers.contours; const gv = m > 1e-3 ? s.layers.gradient : 0;
      setOpacity(surf, s.layers.surface); setOpacity(tan, s.layers.tangent); setOpacity(slice, s.layers.slice); setOpacity(grad, gv * (L > .02 ? 1 : 0)); setOpacity(floorGrad, gv * (L > .02 ? 1 : 0)); setOpacity(floor, s.layers.floor); setOpacity(axes, s.layers.floor);
    },
    measure() {
      const D = 4 * S.a * S.b - S.c * S.c, m = Math.hypot(S.fx, S.fy), sg = q => (q < 0 ? '−' : '') + Math.abs(q).toFixed(2);
      const kind = Math.abs(D) < .04 ? 'Trough or flat' : D < 0 ? 'Saddle' : S.a > 0 ? 'Bowl (minimum)' : 'Dome (maximum)';
      return {
        kind: { label: 'Shape at the center', value: D, text: kind }, height: { label: 'Height z', value: S.z, unit: '', digits: 2 },
        fx: { label: 'Slope along x', value: S.fx, unit: '', digits: 2 }, fy: { label: 'Slope along y', value: S.fy, unit: '', digits: 2 }, steep: { label: 'Steepest slope', value: m, unit: '', digits: 2 },
        disc: { label: '4ab − c²', value: D, unit: '', digits: 2 }, gradText: { label: 'Gradient', value: m, text: `(${sg(S.fx)}, ${sg(S.fy)})` },
      };
    },
  };
}
