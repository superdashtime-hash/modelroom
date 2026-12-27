// Dissectible four-chamber heart. Every wall is a real closed solid (signed-distance field -> mesh),
// so the cross-section shows true wall thickness. x+ is the patient's left, z+ faces the viewer.
import * as THREE from 'three';
import { V, smooth, meshFromSDF, solid, tube, setOpacity } from '../engine/geom.js';

const RED = '#c8323c', BLUE = '#3f62b8';
const CAV = {
  lv: { c: [.38, -.42, -.02], r: [.27, .66, .30], wall: .20 },
  rv: { c: [-.36, -.34, .06], r: [.30, .56, .30], wall: .085 },
  la: { c: [.50, .56, -.12], r: [.34, .25, .30], wall: .055 },
  ra: { c: [-.52, .52, .02], r: [.34, .30, .32], wall: .055 },
};
const ell = (x, y, z, c, r, g = 0) => {
  const a = (x - c[0]) / (r[0] + g), b = (y - c[1]) / (r[1] + g), d = (z - c[2]) / (r[2] + g);
  const k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / (r[0] + g), b / (r[1] + g), d / (r[2] + g));
  return k1 < 1e-6 ? -Math.min(r[0], r[1], r[2]) - g : k0 * (k0 - 1) / k1;
};
const seg = (x, y, z, a, b, r) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - r;
};
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k / 4; };

const PATHS = {
  aorta: [[.02, .36, .05], [-.03, .62, .05], [-.05, .95, .03], [-.04, 1.18, -.02], [.06, 1.36, -.1], [.26, 1.4, -.24], [.42, 1.24, -.42], [.45, .9, -.58], [.4, .3, -.68], [.36, -.5, -.68]],
  pulm: [[-.05, .36, .35], [.03, .58, .37], [.1, .82, .29], [.24, 1.0, .1], [.5, 1.06, -.04], [.98, 1.04, -.14]],
  pulmR: [[.1, .84, .26], [.12, 1.02, .0], [.02, 1.06, -.24], [-.3, 1.03, -.29], [-.98, .98, -.26]],
  svc: [[-.55, 1.5, -.02], [-.56, 1.1, 0], [-.55, .82, .01]],
  ivc: [[-.62, -1.05, -.36], [-.64, -.5, -.38], [-.62, .0, -.36], [-.55, .4, -.14]],
  pvL1: [[1.2, .74, -.26], [.95, .68, -.22], [.68, .6, -.14]], pvL2: [[1.2, .42, -.32], [.95, .45, -.26], [.68, .52, -.16]],
  pvR1: [[-1.15, .66, -.52], [-.5, .64, -.5], [.05, .62, -.44], [.36, .58, -.2]], pvR2: [[-1.15, .4, -.52], [-.5, .44, -.5], [.05, .47, -.42], [.36, .52, -.2]],
};
const CARVE = [ // openings through the walls
  [[.46, .08, -.02], [.46, .46, -.04], .15], [[-.46, .06, .04], [-.46, .44, .03], .16],
  [[.24, -.06, .03], [.08, .2, .05], .12], [[.08, .2, .05], [.0, .62, .05], .125],
  [[-.24, -.02, .2], [-.12, .2, .33], .12], [[-.12, .2, .33], [.03, .6, .37], .12],
  [[-.55, 1.1, 0], [-.54, .6, .02], .1], [[-.62, .0, -.36], [-.54, .44, -.1], .1],
  [[1.0, .7, -.22], [.66, .6, -.14], .07], [[1.0, .45, -.27], [.66, .52, -.16], .07],
  [[.02, .62, -.45], [.4, .58, -.18], .07], [[.02, .47, -.43], [.4, .52, -.18], .07],
];
const outer = (x, y, z) => {
  let d = 9;
  for (const k in CAV) d = smin(d, ell(x, y, z, CAV[k].c, CAV[k].r, CAV[k].wall), .14);
  d = smin(d, seg(x, y, z, [-.12, .2, .33], [-.03, .42, .355], .15), .1);
  return smin(d, seg(x, y, z, [.08, .2, .05], [.0, .44, .05], .15), .1);
};
const inner = (x, y, z) => {
  let d = 9;
  for (const k in CAV) d = Math.min(d, ell(x, y, z, CAV[k].c, CAV[k].r));
  for (const [a, b, r] of CARVE) d = smin(d, seg(x, y, z, a, b, r), .04);
  return d;
};
const REGION = { // which side of the cuts each chamber keeps; the septum stays with the left ventricle
  lv: (x, y) => Math.max(y - .29, -.05 - x), rv: (x, y) => Math.max(y - .29, x + .06),
  la: (x, y) => Math.max(.30 - y, .005 - x), ra: (x, y) => Math.max(.30 - y, x + .005),
};
const APART = { lv: [.32, -.38, 0], rv: [-.4, -.32, .12], la: [.46, .3, -.1], ra: [-.5, .3, .04] };

// Blood path knots: u = 0..1 atrium, 1 = inlet valve, 1..2 ventricle, 2 = outlet valve, 2..4 artery.
const RIGHT = [[-1, -.55, 1.5, -.02], [0, -.54, .85, .02], [.4, -.6, .5, .05], [1, -.46, .22, .04], [1.35, -.46, -.3, .1], [1.6, -.34, -.6, .12], [1.8, -.24, -.1, .18], [2, -.05, .38, .35], [2.35, .06, .72, .35], [2.7, .24, 1.0, .1], [3.2, .55, 1.06, -.05], [4, .98, 1.04, -.14]];
const LEFT = [[-1, 1.2, .74, -.26], [0, .85, .64, -.18], [.45, .52, .58, -.12], [1, .46, .24, -.02], [1.35, .48, -.35, -.02], [1.6, .38, -.8, 0], [1.8, .24, -.2, .02], [2, .02, .38, .05], [2.35, -.05, .85, .04], [2.7, -.02, 1.24, -.05], [3.1, .3, 1.38, -.27], [3.5, .45, .9, -.58], [4, .37, -.3, -.68]];

export const contraction = ph => smooth(ph, 0, .26) * (1 - smooth(ph, .36, .56));
const atrial = ph => smooth(ph, .8, .9) * (1 - smooth(ph, .94, 1));
const outletOpen = ph => smooth(ph, .03, .09) * (1 - smooth(ph, .33, .39));
const inletOpen = ph => Math.max(smooth(ph, .43, .52) * (1 - smooth(ph, .96, 1)), 0);

let cache; // the meshes take a moment to compute, so keep them for the session
function walls() {
  if (cache) return cache;
  cache = {};
  const box = { lv: [[-.2, -1.35, -.65], [1, .45, .65]], rv: [[-.9, -1.15, -.5], [.1, .45, .65]], la: [[-.1, .1, -.65], [1, 1.05, .4]], ra: [[-1.05, .1, -.5], [.15, 1.05, .62]] };
  for (const k in box) cache[k] = meshFromSDF((x, y, z) => Math.max(outer(x, y, z), -inner(x, y, z), REGION[k](x, y)), ...box[k], k === 'lv' ? 74 : 62);
  return cache;
}

function valve(n, r, color) {
  const g = new THREE.Group(), mat = new THREE.MeshPhysicalMaterial({ color, roughness: .45, side: THREE.DoubleSide, clearcoat: .3 });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(r, r * .1, 12, 48).rotateX(Math.PI / 2), mat));
  const flaps = [];
  for (let i = 0; i < n; i++) {
    const w = 2 * Math.PI / n, pos = [], idx = [], A = 14, R = 7;
    for (let a = 0; a <= A; a++) for (let q = 0; q <= R; q++) {
      const th = (a / A - .5) * w * .98, f = q / R, edge = Math.cos(th) ;
      const x = r * (1 - f) * Math.cos(th) , z = r * (1 - f) * Math.sin(th);
      pos.push(x - r * Math.cos(w / 2) * (n > 2 ? 1 : 0), -.35 * r * Math.sin(f * Math.PI * .5) * (.6 + .4 * edge), z);
    }
    for (let a = 0; a < A; a++) for (let q = 0; q < R; q++) { const o = a * (R + 1) + q; idx.push(o, o + 1, o + R + 1, o + 1, o + R + 2, o + R + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat), hinge = new THREE.Group(), turn = new THREE.Group();
    hinge.position.x = r * Math.cos(w / 2) * (n > 2 ? 1 : 0); hinge.add(m); turn.add(hinge); turn.rotation.y = i * w; g.add(turn); flaps.push(hinge);
  }
  g.userData.open = v => flaps.forEach(f => { f.rotation.z = (n > 2 ? .95 : 1.0) * v; f.scale.x = 1 - .45 * v; });
  return g;
}

export default async function create({ plane }) {
  const group = new THREE.Group(), body = new THREE.Group();
  body.rotation.z = .22; group.add(body); group.position.y = -.12;
  const clip = { clippingPlanes: [plane], clipShadows: true };
  const parts = {}, reg = (id, o) => { o.userData.part = id; parts[id] = o; return o; };
  const L = { muscle: new THREE.Group(), vessels: new THREE.Group(), valves: new THREE.Group(), blood: new THREE.Group(), nerve: new THREE.Group() };
  body.add(...Object.values(L));

  const tone = { lv: ['#b4473f', '#8e2f2c'], rv: ['#bb544a', '#933833'], la: ['#c56a5c', '#9c423b'], ra: ['#bf6156', '#963d37'] };
  const W = walls();
  for (const k in W) {
    const m = new THREE.Mesh(W[k].clone(), solid(tone[k][0], tone[k][1], clip));
    m.castShadow = m.receiveShadow = true;
    const c = V(...CAV[k].c), g = new THREE.Group(); g.position.copy(c); m.position.copy(c).negate(); g.add(m);
    g.userData.home = c; reg(k, g); L.muscle.add(g);
  }
  // Coronary arteries hug the outer wall: march each point inward until it meets the surface.
  const stick = pts => { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0))); return c.getPoints(26).map(p => { let z = .9; for (let i = 0; i < 90; i++) { const d = outer(p.x, p.y, z); if (d < .006) return V(p.x, p.y, z + .006); z -= Math.max(d * .6, .004); if (z < -.2) break; } return null; }).filter(Boolean); };
  const cor = [['lv', [[.13, .27], [.07, .1], [.03, -.2], [.05, -.55], [.16, -.95]], .02], ['lv', [[.07, .08], [.25, -.12], [.42, -.42], [.48, -.7]], .014], ['lv', [[.03, -.25], [.2, -.45], [.3, -.8]], .011], ['rv', [[-.2, .24], [-.42, .2], [-.66, .12], [-.7, -.02]], .019], ['rv', [[-.4, .2], [-.45, -.1], [-.4, -.5]], .012]];
  const corG = { lv: new THREE.Group(), rv: new THREE.Group() }, corMat = new THREE.MeshPhysicalMaterial({ color: '#e0433f', roughness: .35, clearcoat: .6, ...clip });
  for (const [k, pts, r] of cor) corG[k].add(tube(stick(pts), r, corMat, { seg: 60, sides: 10, open: false }));
  L.vessels.add(corG.lv, corG.rv); reg('coronary', corG.lv); corG.rv.userData.part = 'coronary';

  const vessel = (id, names, color, cut, r) => {
    const g = new THREE.Group(), mat = solid(color, cut, clip);
    for (const [i, n] of names.entries()) {
      const rr = Array.isArray(r) ? r[i] : r, out = tube(PATHS[n], rr, mat, { seg: 90, sides: 28 });
      const lin = new THREE.Mesh(new THREE.TubeGeometry(out.userData.curve, 90, rr * .82, 28), mat);
      lin.geometry.index.array.reverse(); { const a = lin.geometry.attributes.normal; for (let q = 0; q < a.array.length; q++) a.array[q] *= -1; }
      out.castShadow = true; g.add(out, lin);
      for (const t of [0, 1]) { // close the wall so the cut ends look like tissue
        const ring = new THREE.Mesh(new THREE.RingGeometry(rr * .82, rr, 28), new THREE.MeshStandardMaterial({ color: cut, side: 2, ...clip }));
        ring.position.copy(out.userData.curve.getPoint(t)); ring.lookAt(ring.position.clone().add(out.userData.curve.getTangent(t))); g.add(ring);
      }
    }
    L.vessels.add(reg(id, g)); return g;
  };
  vessel('aorta', ['aorta'], RED, '#8c2028', .15);
  vessel('pulmonaryArtery', ['pulm', 'pulmR'], BLUE, '#2b4588', [.142, .105]);
  vessel('venaCava', ['svc', 'ivc'], '#4a6cbf', '#2b4588', [.12, .12]);
  vessel('pulmonaryVeins', ['pvL1', 'pvL2', 'pvR1', 'pvR2'], '#d4555a', '#8c2028', .08);
  for (const [n, x] of [['a', -.02], ['b', .1], ['c', .22]]) { // branches off the arch
    const y = 1.36 + (n === 'a' ? -.02 : .03), z = -.07 - x * .7;
    parts.aorta.add(tube([[x, y, z], [x + (n === 'a' ? -.05 : .02), y + .22, z], [x + (n === 'a' ? -.12 : .06), y + .42, z]], .05, parts.aorta.children[0].material, { seg: 20, sides: 16 }));
  }

  const vdef = {
    mitral: [2, .155, [.46, .27, -.02], [0, 1, 0]], tricuspid: [3, .165, [-.46, .26, .035], [0, 1, 0]],
    aorticValve: [3, .118, [.02, .4, .05], [.15, -.98, 0]], pulmonaryValve: [3, .115, [-.05, .4, .352], [-.35, -.9, -.15]],
  };
  for (const id in vdef) {
    const [n, r, p, d] = vdef[id], g = valve(n, r, '#f3dfc4');
    g.position.set(...p); g.quaternion.setFromUnitVectors(V(0, 1, 0), V(...d).normalize()); g.userData.home = V(...p);
    if (id === 'pulmonaryValve') g.children.forEach(c => c.traverse(o => { if (o.material) o.material.clippingPlanes = [plane]; })); // sits in front, so it goes with the cut
    L.valves.add(reg(id, g));
  }

  const nerveMat = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .35, roughness: .5 });
  const sa = new THREE.Mesh(new THREE.SphereGeometry(.05, 24, 16), nerveMat('#f2c230')); sa.position.set(-.5, .84, .1);
  const av = new THREE.Mesh(new THREE.SphereGeometry(.038, 24, 16), nerveMat('#f2c230')); av.position.set(-.09, .3, .0);
  const wires = new THREE.Group(), wm = nerveMat('#f2c230'), wire = pts => { const t = tube(pts, .011, wm, { seg: 50, sides: 8 }); wires.add(t); return t.userData.curve; };
  const run = [wire([[-.5, .84, .1], [-.34, .7, .12], [-.2, .5, .08], [-.09, .3, 0]]), wire([[-.5, .84, .1], [-.1, .78, .02], [.3, .74, -.02], [.62, .7, -.06]])];
  const vent = [wire([[-.09, .3, 0], [.02, .12, .01], [.03, -.2, .02], [.08, -.7, .02], [.3, -1.12, .0], [.6, -.95, .0], [.72, -.5, 0]]), wire([[-.09, .3, 0], [-.03, .1, .02], [-.05, -.3, .04], [-.2, -.82, .08], [-.45, -.86, .08], [-.68, -.5, .08]])];
  const sparks = [...run, ...vent].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(.034, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff6c9' })); L.nerve.add(m); return m; });
  L.nerve.add(reg('saNode', sa), reg('avNode', av), reg('conduction', wires));

  const N = 420, cells = new THREE.InstancedMesh(new THREE.SphereGeometry(.026, 12, 8).scale(1, .5, 1), new THREE.MeshStandardMaterial({ roughness: .4 }), N * 2);
  cells.frustumCulled = false; L.blood.add(cells);
  const mk = K => { const c = new THREE.CatmullRomCurve3(K.map(k => V(k[1], k[2], k[3]))), n = K.length - 1; return u => { let i = 0; while (i < n - 1 && K[i + 1][0] < u) i++; const f = Math.min(1, Math.max(0, (u - K[i][0]) / (K[i + 1][0] - K[i][0]))); return c.getPoint((i + f) / n); }; };
  const side = [mk(RIGHT), mk(LEFT)], rnd = (() => { let s = 7; return () => (s = s * 16807 % 2147483647) / 2147483647; })();
  const seeds = Array.from({ length: N * 2 }, () => ({ f: rnd(), odd: rnd() < .5 ? 2 : 0, j: V(rnd() - .5, rnd() - .5, rnd() - .5), r: V(rnd(), rnd(), rnd()).normalize(), a: rnd() * 6 }));
  const cR = new THREE.Color('#b51f2b'), cB = new THREE.Color('#3c5cb4'), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1);
  seeds.forEach((_, i) => cells.setColorAt(i, i < N ? cB : cR));

  const out = V(0, 0, 0), flat = { sys: 0 };
  const anchors = {
    lv: ['lv', [.18, -.2, .22]], rv: ['rv', [-.1, -.25, .24]], la: ['la', [.06, .02, .2]], ra: ['ra', [-.06, .05, .22]], septum: ['lv', [-.33, -.1, .0]],
    mitral: ['mitral', [0, 0, .1]], tricuspid: ['tricuspid', [0, 0, .1]], aorticValve: ['aorticValve', [0, 0, 0]], pulmonaryValve: ['pulmonaryValve', [0, 0, 0]],
  };
  const fixed = { aorta: [.0, 1.28, .0], pulmonaryArtery: [.1, .82, .3], venaCava: [-.56, 1.25, .08], pulmonaryVeins: [1.02, .7, -.2], coronary: [.03, -.2, .4], saNode: [-.5, .84, .13], avNode: [-.09, .3, .03] };

  return {
    group, parts, pickables: [...Object.values(parts), corG.rv],
    anchor(id, p) {
      if (anchors[id]) return parts[anchors[id][0]].localToWorld(p.set(...anchors[id][1]));
      const o = parts[id]; return (fixed[id] ? o.parent.localToWorld(p.set(...fixed[id]).add(o.type === 'Mesh' ? out.set(0, 0, 0) : o.position)) : o.getWorldPosition(p));
    },
    timeline: s => ({ max: 2, rate: s.params.heartRate / 60 * (s.params.slowmo ?? .35) }),
    update(s) {
      const ph = s.time % 1, beat = Math.floor(s.time) % 2, c = contraction(ph), a = atrial(ph), e = s.explode, sv = s.params.strokeVolume / 110;
      plane.constant = s.section < .01 ? 99 : 1.0 - s.section * 1.65; // sweep front to back
      for (const k in W) {
        const g = parts[k]; g.position.copy(g.userData.home).add(out.set(...APART[k]).multiplyScalar(e));
        const q = k[1] === 'v' ? 1 - .13 * c * (.4 + sv) : 1 - .07 * a; g.scale.set(q, k[1] === 'v' ? 1 - .05 * c : q, q);
      }
      for (const k of ['lv', 'rv']) { corG[k].position.set(...APART[k]).multiplyScalar(e); }
      parts.aorta.position.set(0, .55 * e, -.1 * e); parts.pulmonaryArtery.position.set(.55 * e, .42 * e, 0);
      parts.venaCava.position.set(-.55 * e, .2 * e, -.1 * e); parts.pulmonaryVeins.position.set(.35 * e, .25 * e, -.45 * e);
      const io = inletOpen(ph), oo = outletOpen(ph);
      parts.mitral.userData.open(-io); parts.tricuspid.userData.open(-io); parts.aorticValve.userData.open(-oo); parts.pulmonaryValve.userData.open(-oo);
      setOpacity(L.muscle, s.layers.muscle * (1 - .74 * s.layers.nerve)); // glass muscle, so the wiring shows in place
      setOpacity(L.vessels, s.layers.vessels); setOpacity(L.valves, s.layers.valves); setOpacity(L.nerve, s.layers.nerve);
      setOpacity(L.blood, s.layers.blood * (1 - smooth(e, .05, .25)));
      if (L.blood.visible) {
        const adv = smooth(ph, .04, .36) + smooth(ph, .43, 1), jet = .55 + .45 * sv;
        seeds.forEach((d, i) => {
          const u = d.f - 1 + ((beat * 2 + d.odd) % 4) + adv, p = side[i < N ? 0 : 1](Math.max(-1, Math.min(4, u)));
          const roomy = u > .1 && u < 1.9 && Math.abs(u - 1) > .15 ? .24 : .12;
          p.addScaledVector(d.j, roomy);
          const k = smooth(u, -1, -.8) * (1 - smooth(u, 3.7, 4)) * (d.f * .999 < jet || d.f > .97 ? 1 : 0);
          cells.setMatrixAt(i, M.compose(p, Q.setFromAxisAngle(d.r, d.a + u * 5), S.setScalar(k)));
        });
        cells.instanceMatrix.needsUpdate = true;
      }
      const w = [smooth(ph, .78, .92), smooth(ph, .78, .92), ph > .5 ? smooth(ph, .94, 1.0) * .3 : .3 + .7 * smooth(ph, 0, .14)];
      sparks.forEach((m, i) => { const t = i < 2 ? w[i] : w[2]; m.visible = t > .001 && t < .999; m.position.copy((i < 2 ? run[i] : vent[i - 2]).getPoint(t)); });
      sa.scale.setScalar(1 + .5 * smooth(ph, .72, .78) * (1 - smooth(ph, .8, .88)));
    },
    measure(s) {
      const ph = s.time % 1, c = contraction(ph), sv = s.params.strokeVolume, hr = s.params.heartRate, edv = sv / .6;
      const phase = ph < .4 ? 'Systole: squeezing' : ph < .8 ? 'Diastole: filling' : 'Atria topping up';
      const word = v => (v > .5 ? 'open' : 'closed');
      return {
        output: { label: 'Cardiac output', value: sv * hr / 1000, unit: 'L/min', digits: 1 },
        volume: { label: 'Left ventricle volume', value: edv - sv * c, unit: 'mL', digits: 0 },
        beat: { label: 'Now', value: ph, text: ph < .4 ? 'squeezing' : ph < .8 ? 'filling' : 'topping up' },
        phase: { label: 'Phase', value: ph, text: phase },
        inlet: { label: 'Mitral and tricuspid', value: inletOpen(ph), text: word(inletOpen(ph)) },
        outlet: { label: 'Aortic and pulmonary', value: outletOpen(ph), text: word(outletOpen(ph)) },
        beats: { label: 'Beats per day', value: hr * 1440, unit: '', digits: 0 },
      };
    },
  };
}
