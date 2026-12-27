// Small helpers shared by the compact models.
import * as THREE from 'three';
import { V } from '../engine/geom.js';
export { THREE, V };
export { arrow, tube, solid, setOpacity, smooth, meshFromSDF } from '../engine/geom.js';
export const phys = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .4, clearcoat: .5, clearcoatRoughness: .3, ...o });
export const mesh = (geo, mat, pos) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); m.castShadow = true; return m; };
export const ball = (r, mat, pos, s = 32) => mesh(new THREE.SphereGeometry(r, s, s * .7 | 0), mat, pos);
export function kit() { // group + part registry
  const group = new THREE.Group(), parts = {};
  return { group, parts, reg: (id, o, parent = group) => { o.userData.part = id; parts[id] = o; parent.add(o); return o; }, at: (id, p) => parts[id].getWorldPosition(p) };
}
export const rand = s => () => (s = s * 16807 % 2147483647) / 2147483647;
export const cyl = (a, b, r, mat) => { const d = b.clone().sub(a), m = mesh(new THREE.CylinderGeometry(r, r, d.length(), 16), mat); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m; };
export const line = (n, color, o = {}) => { const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)), new THREE.LineBasicMaterial({ color, transparent: true, ...o })); l.frustumCulled = false; l.raycast = () => {}; l.userData.set = f => { const a = l.geometry.attributes.position; for (let i = 0; i < n; i++) { const p = f(i / (n - 1)); a.setXYZ(i, p.x, p.y, p.z); } a.needsUpdate = true; }; return l; };
// Motion helpers. Models animate only while the stage sets `s.move`; without it they jump straight to the finished picture.
const unit = t => Math.min(1, Math.max(0, t));
export const out = t => 1 - (1 - unit(t)) ** 3;
export const back = t => { t = unit(t) - 1; return 1 + 2.2 * t ** 3 + 1.2 * t ** 2; }; // overshoots a little, then settles
// Instanced pieces that slide to where they belong; new ones drop in one after another.
export function glide(m, lift = .8) {
  const max = m.instanceMatrix.count, c = new Float32Array(max * 4), t = new Float32Array(max * 4), w = new Float32Array(max), M = new THREE.Matrix4(); let n = 0, busy = false;
  return {
    set(i, x, y, z, k = 1) { t.set([x, y, z, k], i * 4); },
    count(k) { const gap = Math.min(.035, .5 / Math.max(1, k - n)); for (let i = n; i < k; i++) { c.set([t[i * 4], t[i * 4 + 1] + lift, t[i * 4 + 2], 0], i * 4); w[i] = (i - n) * gap; } n = m.count = k; busy = true; },
    step(dt, move) {
      if (!busy) return; busy = false; const e = move ? 1 - Math.exp(-dt * 11) : 1;
      for (let i = 0; i < n; i++) {
        if (move && w[i] > 0) { w[i] -= dt; busy = true; } else for (let j = i * 4; j < i * 4 + 4; j++) { const d = t[j] - c[j]; if (!move || Math.abs(d) < .002) c[j] = t[j]; else { c[j] += d * e; busy = true; } }
        const j = i * 4, k = Math.max(c[j + 3], 1e-4); m.setMatrixAt(i, M.makeScale(k, k, k).setPosition(c[j], c[j + 1], c[j + 2]));
      }
      m.instanceMatrix.needsUpdate = true; m.boundingSphere = null;
    },
  };
}
