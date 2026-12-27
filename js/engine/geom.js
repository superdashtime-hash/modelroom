import * as THREE from 'three';

export const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Naive surface nets: turns any signed-distance function into a closed, smooth mesh.
// Normals come from the field itself, so organic shapes shade cleanly at low resolution.
export function meshFromSDF(f, min, max, n) {
  const size = [0, 1, 2].map(i => max[i] - min[i]);
  const h = Math.max(...size) / n;
  const N = size.map(s => Math.ceil(s / h) + 2);
  const at = (i, j, k) => i + N[0] * (j + N[1] * k);
  const F = new Float32Array(N[0] * N[1] * N[2]);
  for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++)
    F[at(i, j, k)] = f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  const cell = new Int32Array(F.length).fill(-1), pos = [], nor = [], idx = [];
  const C = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, (c >> 1) & 1, c >> 2]);
  const E = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < N[2] - 1; k++) for (let j = 0; j < N[1] - 1; j++) for (let i = 0; i < N[0] - 1; i++) {
    const v = C.map(c => F[at(i + c[0], j + c[1], k + c[2])]);
    let inside = 0; for (const x of v) if (x < 0) inside++;
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) {
      const t = v[a] / (v[a] - v[b]);
      x += C[a][0] + t * (C[b][0] - C[a][0]); y += C[a][1] + t * (C[b][1] - C[a][1]); z += C[a][2] + t * (C[b][2] - C[a][2]); m++;
    }
    const p = [min[0] + (i + x / m) * h, min[1] + (j + y / m) * h, min[2] + (k + z / m) * h];
    cell[at(i, j, k)] = pos.length / 3; pos.push(...p);
    const e = h * .6;
    const g = V(f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)).normalize();
    nor.push(g.x, g.y, g.z);
  }
  const S = [1, N[0], N[0] * N[1]];
  for (let k = 1; k < N[2] - 1; k++) for (let j = 1; j < N[1] - 1; j++) for (let i = 1; i < N[0] - 1; i++) {
    const o = at(i, j, k);
    for (let ax = 0; ax < 3; ax++) {
      const s0 = F[o] < 0, s1 = F[o + S[ax]] < 0;
      if (s0 === s1) continue;
      const u = S[(ax + 1) % 3], w = S[(ax + 2) % 3];
      const q = [cell[o - u - w], cell[o - w], cell[o], cell[o - u]];
      if (q.includes(-1)) continue;
      if (s0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// A lit material whose back faces render as a flat "cut" color. On a closed mesh behind a
// clipping plane that reads as a solid cross-section, without a stencil pass.
export function solid(color, cut, opts = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: .5, clearcoat: .35, clearcoatRoughness: .4, side: THREE.DoubleSide, ...opts });
  const cap = { value: new THREE.Color(cut) };
  m.onBeforeCompile = s => {
    s.uniforms.uCut = cap;
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform vec3 uCut;\nvoid main() {')
      .replace('#include <opaque_fragment>', 'if (!gl_FrontFacing) outgoingLight = uCut + totalEmissiveRadiance * .5;\n#include <opaque_fragment>');
  };
  return m;
}

export function tube(points, r, material, { seg = 64, sides = 20, open = true, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => (p.isVector3 ? p : V(...p))), closed);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, sides, closed), material);
  mesh.userData.curve = curve;
  if (!open) for (const t of [0, 1]) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, sides, 10), material);
    c.position.copy(curve.getPoint(t)); mesh.add(c);
  }
  return mesh;
}

// Arrow whose length can change every frame without rebuilding geometry.
export function arrow(color, r = .018) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: .5, emissive: color, emissiveIntensity: .35 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 14).translate(0, .5, 0), mat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(r * 3, r * 8, 20).translate(0, r * 4, 0), mat);
  g.add(shaft, head);
  const up = V(0, 1, 0), d = V(0, 0, 0);
  g.userData.set = (from, vec) => {
    const L = vec.length(); g.visible = L > .02; if (!g.visible) return;
    g.position.copy(from); g.quaternion.setFromUnitVectors(up, d.copy(vec).divideScalar(L));
    const body = Math.max(.001, L - r * 8); shaft.scale.y = body; head.position.y = body;
  };
  g.userData.mat = mat;
  return g;
}

export function setOpacity(root, v) {
  root.visible = v > .01;
  if (!root.visible || root.userData.op === v) return;
  root.userData.op = v;
  root.traverse(o => {
    if (!o.material) return;
    const m = o.material; m.userData.base ??= m.opacity; m.userData.tr ??= m.transparent;
    m.opacity = m.userData.base * v;
    const tr = m.userData.tr || v < .99;
    if (tr !== m.transparent) { m.transparent = tr; m.needsUpdate = true; }
  });
}
