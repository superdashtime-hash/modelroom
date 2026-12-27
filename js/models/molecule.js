// VSEPR sandbox. Bonds and lone pairs are points on a sphere that push each other apart;
// the shape is whatever they settle into, not a lookup.
import * as THREE from 'three';
import { V, tube, setOpacity } from '../engine/geom.js';
import { back } from './kit.js';

const NAMES = { // bonds,lone pairs -> [shape, example, measured angle]
  '2,0': ['Linear', 'CO₂', '180°'], '3,0': ['Trigonal planar', 'BF₃', '120°'], '4,0': ['Tetrahedral', 'CH₄ (methane)', '109.5°'], '5,0': ['Trigonal bipyramidal', 'PCl₅', '90° and 120°'], '6,0': ['Octahedral', 'SF₆', '90°'],
  '2,1': ['Bent', 'SO₂', '119°'], '3,1': ['Trigonal pyramidal', 'NH₃ (ammonia)', '106.7°'], '4,1': ['Seesaw', 'SF₄', '102° and 87°'], '5,1': ['Square pyramidal', 'BrF₅', '85°'],
  '2,2': ['Bent', 'H₂O (water)', '104.5°'], '3,2': ['T-shaped', 'ClF₃', '87.5°'], '4,2': ['Square planar', 'XeF₄', '90°'], '2,3': ['Linear', 'XeF₂', '180°'],
};
export const limitLone = (b, l) => Math.min(l, 6 - b, b === 3 ? 2 : 3);
const energyStep = (P, W, rate) => {
  const F = P.map(() => V(0, 0, 0)), d = V(0, 0, 0); let E = 0;
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    d.subVectors(P[i], P[j]); const r = Math.max(.1, d.length()), w = W[i] * W[j] * (W[i] > 1 && W[j] > 1 ? W[i] : 1), f = w * (1.6 / r) ** 8; E += w / r ** 6;
    F[i].addScaledVector(d, f); F[j].addScaledVector(d, -f);
  }
  let m = 0;
  P.forEach((p, i) => { const f = F[i].addScaledVector(p, -F[i].dot(p)); m = Math.max(m, f.length()); f.clampLength(0, .12 / rate); p.addScaledVector(f, rate).normalize(); });
  return [E, m];
};
export function settle(b, l, push) {
  let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647 - .5, W = [...Array(b).fill(1), ...Array(l).fill(push)]; let best = null, bE = Infinity;
  for (let k = 0; k < 14; k++) {
    let P = W.map(() => V(r(), r(), r()).normalize()), E = Infinity, rate = .03, prev = P;
    for (let i = 0; i < 1200 && rate > 1e-7; i++) { // gradient descent; shrink the step whenever it overshoots
      const Q = P.map(p => p.clone()), [e, m] = energyStep(Q, W, rate);   // e is the energy at P, before the step
      if (e > E + 1e-12) { P = prev; rate *= .4; E = Infinity; continue; }
      E = e; prev = P; P = Q; rate = Math.min(1.5, rate * 1.15); if (m < 1e-5) break;
    }
    if (E < bE - 1e-6) { bE = E; best = P; }
  }
  return best;
}
const deg = (a, b) => a.angleTo(b) * 180 / Math.PI;

export default async function create() {
  const group = new THREE.Group(), parts = {}, reg = (id, o) => { o.userData.part = id; parts[id] = o; return o; };
  const phys = (c, o = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .28, clearcoat: .8, clearcoatRoughness: .2, ...o });
  const core = reg('central', new THREE.Mesh(new THREE.SphereGeometry(.36, 48, 32), phys('#d8452f'))); core.castShadow = true; group.add(core);
  const R = 1.18, bonds = reg('bonds', new THREE.Group()), lones = reg('lone', new THREE.Group()), cage = reg('cage', new THREE.Group()), arcG = reg('angle', new THREE.Group());
  const atomMat = phys('#f7f4ec'), stick = phys('#9aa39b'), lobe = phys('#3f7f8c', { transparent: true, opacity: .62, roughness: .15 }), eMat = phys('#123b45');
  const B = Array.from({ length: 6 }, () => { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.SphereGeometry(.25, 40, 28), atomMat), c = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, R, 20).translate(0, R / 2, 0), stick); a.position.y = R; a.castShadow = c.castShadow = true; g.add(a, c); bonds.add(g); return g; });
  const LP = Array.from({ length: 3 }, () => { const g = new THREE.Group(), pr = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pr.push(new THREE.Vector2(.33 * Math.sin(Math.PI * t) ** .8 * (.45 + .55 * t), .2 + .78 * t)); } g.add(new THREE.Mesh(new THREE.LatheGeometry(pr, 36), lobe)); for (const x of [-.09, .09]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.05, 20, 14), eMat); e.position.set(x, .74, 0); g.add(e); } lones.add(g); return g; });
  const edges = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(15 * 6), 3)), new THREE.LineBasicMaterial({ color: '#4b5a52', transparent: true, opacity: .55 })); edges.frustumCulled = false; cage.add(edges);
  const arcMat = new THREE.MeshStandardMaterial({ color: '#d8452f', roughness: .5 }); let arc = new THREE.Mesh(new THREE.BufferGeometry(), arcMat); arcG.add(arc);
  group.add(bonds, lones, cage, arcG);

  let P = [], tgt = [], key = '', b = 4, l = 0, pair = [0, 1], arcKey = 0, mid = V(1, 0, 0); let t = 0; const age = Array(9).fill(0), up = V(0, 1, 0), W = [], q = new THREE.Quaternion();
  const angles = () => { const out = []; for (let i = 0; i < b; i++) for (let j = i + 1; j < b; j++) out.push([deg(P[i], P[j]), i, j]); return out.sort((x, y) => x[0] - y[0]); };
  function retarget(push) {
    const S = settle(b, l, Math.max(1.2, push)), old = P.map(p => p.clone());
    // Present the shape consistently: lone pairs up, first bond toward the viewer's right.
    const axis = V(0, 0, 0); (l ? S.slice(b) : [S[0]]).forEach(p => axis.add(p)); if (axis.length() < .2) axis.copy(S[b] || S[0]);
    q.setFromUnitVectors(axis.normalize(), up); S.forEach(p => p.applyQuaternion(q));
    const f = S.slice(0, b).find(p => Math.abs(p.y) < .95) || S[0]; q.setFromAxisAngle(up, Math.atan2(f.z, f.x) - .35); S.forEach(p => p.applyQuaternion(q));
    P = S.map((p, i) => (old[i] && i < b === i < old.b ? old[i] : p.clone().add(V(.2, .1, .15)).normalize())); P.b = b; tgt = S;
  }
  return {
    group, parts, pickables: [core, bonds, lones, arcG],
    anchor(id, p) {
      if (id === 'lone') return p.copy(P[b] || up).multiplyScalar(.98);
      if (id === 'bonds') return p.copy(P[0] || up).multiplyScalar(R + .2);
      if (id === 'angle') return p.copy(mid).multiplyScalar(.8);
      if (id === 'cage') return p.copy(P[0] || up).add(P[Math.min(2, P.length - 1)] || up).multiplyScalar(R / 2);
      return p.set(0, 0, .36);
    },
    update(s, dt = 0) {
      const mv = s.move; t = mv ? t + dt : 0; [...B, ...LP].forEach((g, i) => { const on = i < 6 ? i < Math.round(s.params.bonds) : i - 6 < limitLone(Math.round(s.params.bonds), Math.round(s.params.lone)); age[i] = !mv ? 9 : on ? age[i] + dt : 0; });
      b = Math.round(s.params.bonds); l = limitLone(b, Math.round(s.params.lone));
      const push = s.params.push, k = `${b},${l}`;
      if (k !== key) { key = k; retarget(push); W.length = 0; }
      const w = [...Array(b).fill(1), ...Array(l).fill(push)];
      for (let i = 0; i < 12; i++) energyStep(tgt, w, .02);           // the slider bends the settled shape live
      P.forEach((p, i) => p.lerp(tgt[i], .14).normalize());
      B.forEach((g, i) => { g.visible = i < b; if (g.visible) { const k = Math.max(.01, back(age[i] / .5 - i * .1)); g.quaternion.setFromUnitVectors(up, P[i]); g.scale.set(k, k * (mv ? 1 + .022 * Math.sin(t * 7 + i * 2) : 1), k); } }); // bonds grow in, then vibrate
      LP.forEach((g, i) => { g.visible = i < l; if (g.visible) { g.quaternion.setFromUnitVectors(up, P[b + i]); g.scale.setScalar((.82 + (push - 1) * .3) * Math.max(.01, back(age[6 + i] / .5)) * (mv ? 1 + .025 * Math.sin(t * 2.2 + i) : 1)); } });
      const e = edges.geometry.attributes.position; let n = 0;
      const all = []; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) all.push([deg(P[i], P[j]), i, j]);
      for (const [a, i, j] of all) if (a < 135) { e.setXYZ(n++, P[i].x * R, P[i].y * R, P[i].z * R); e.setXYZ(n++, P[j].x * R, P[j].y * R, P[j].z * R); }
      edges.geometry.setDrawRange(0, n); e.needsUpdate = true;
      const A = angles()[0]; pair = [A[1], A[2]]; const u = P[pair[0]], v = P[pair[1]], h = u.x + v.y * 3 + v.z * 7 + u.y * 11;
      if (Math.abs(h - arcKey) > .002) {
        arcKey = h; arc.geometry.dispose(); const pts = [], ax = V(0, 0, 0).crossVectors(u, v); if (ax.length() < .05) ax.set(0, 0, 1).cross(u); ax.normalize();
        for (let i = 0; i <= 20; i++) pts.push(u.clone().applyAxisAngle(ax, A[0] * Math.PI / 180 * i / 20).multiplyScalar(.66)); mid.copy(pts[10]).normalize();
        arc.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, .02, 10);
      }
      setOpacity(bonds, s.layers.atoms); setOpacity(lones, s.layers.lone); setOpacity(cage, s.layers.cage); setOpacity(arcG, s.layers.angle);
    },
    measure() {
      const N = NAMES[`${b},${l}`] || ['—', '—', '—'], A = angles();
      return {
        shape: { label: 'Shape', value: 0, text: N[0] }, angle: { label: 'Smallest bond angle', value: A[0]?.[0], unit: '°', digits: 1 },
        example: { label: 'Real example', value: 0, text: `${N[1]}, measured ${N[2]}` },
        domains: { label: 'Electron groups', value: b + l, unit: '', digits: 0 }, bonds: { label: 'Bonds', value: b, unit: '', digits: 0 }, lone: { label: 'Lone pairs', value: l, unit: '', digits: 0 },
      };
    },
  };
}
