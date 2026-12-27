// Two-body orbit in real units (AU, years, solar masses), solved exactly with Kepler's equation
// so the timeline can be scrubbed in either direction without numerical drift.
import * as THREE from 'three';
import { V, arrow, setOpacity } from '../engine/geom.js';

const KMS = 4.74047, TAU = Math.PI * 2; // 1 AU/yr in km/s
export function elements(speed, mass, r0 = 1) {
  const mu = TAU * TAU * mass, v = speed / KMS;
  let es = v * v * r0 / mu - 1;                    // signed: negative when launched at the far point
  if (Math.abs(es - 1) < .004) es = es < 1 ? .996 : 1.004; // step over the exact parabola
  const a = r0 / (1 - es), n = Math.sqrt(mu / Math.abs(a) ** 3);
  return { mu, es, e: Math.abs(es), a, n, bound: es < 1, period: es < 1 ? TAU / n : Infinity, circular: Math.sqrt(mu / r0) * KMS, escape: Math.sqrt(2 * mu / r0) * KMS };
}
export function position(o, t) {
  const { es, a, n } = o; let M = n * t, x, y;
  if (o.bound) {
    M = ((M + Math.PI) % TAU + TAU) % TAU - Math.PI;
    let E = M; for (let i = 0; i < 40; i++) { const d = (E - es * Math.sin(E) - M) / (1 - es * Math.cos(E)); E -= Math.max(-1, Math.min(1, d)); if (Math.abs(d) < 1e-10) break; }
    x = a * (Math.cos(E) - es); y = a * Math.sqrt(1 - es * es) * Math.sin(E);
  } else {
    let H = Math.asinh(M / es); for (let i = 0; i < 40; i++) { const d = (es * Math.sinh(H) - H - M) / (es * Math.cosh(H) - 1); H -= d; if (Math.abs(d) < 1e-10) break; }
    x = -a * (es - Math.cosh(H)); y = -a * Math.sqrt(es * es - 1) * Math.sinh(H);
  }
  return [x, y];
}
const to3 = ([x, y], out = V(0, 0, 0)) => out.set(x, 0, -y);
const velocity = (o, t) => { const h = 1e-5, p = position(o, t - h), q = position(o, t + h); return [(q[0] - p[0]) / (2 * h), (q[1] - p[1]) / (2 * h)]; };

function sunTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#f7b344'; g.fillRect(0, 0, 512, 256); let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 1500; i++) { g.fillStyle = r() > .5 ? 'rgba(255,226,140,.12)' : 'rgba(214,96,24,.10)'; g.beginPath(); g.arc(r() * 512, r() * 256, 3 + r() * 14, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function planetTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  const cols = ['#4f8f9d', '#7fb7b4', '#d9e3d2', '#5e9fae', '#a9cbbf', '#417f90', '#8ec0bb', '#cfdccb', '#4a8796'];
  for (let y = 0; y < 128; y++) { const k = (y / 128 * cols.length + .35 * Math.sin(y * .4)) | 0; g.fillStyle = cols[Math.max(0, Math.min(cols.length - 1, k))]; g.fillRect(0, y, 256, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export default async function create() {
  const group = new THREE.Group(), parts = {}, reg = (id, o) => { o.userData.part = id; parts[id] = o; return o; };
  const star = reg('star', new THREE.Mesh(new THREE.SphereGeometry(.15, 48, 32), new THREE.MeshBasicMaterial({ map: sunTexture() })));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 8, 64, 64, 64); r.addColorStop(0, 'rgba(255,196,96,.75)'); r.addColorStop(.35, 'rgba(255,150,60,.22)'); r.addColorStop(1, 'rgba(255,130,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })(), depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.1); halo.raycast = () => {}; star.add(halo);
  const light = new THREE.PointLight('#ffe2b0', 9, 0, 1.2); group.add(star, light);
  const planet = reg('planet', new THREE.Mesh(new THREE.SphereGeometry(.065, 40, 28), new THREE.MeshStandardMaterial({ map: planetTexture(), roughness: .8 })));
  planet.rotation.z = .4; group.add(planet);

  const lineMat = c => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: .9 });
  const MAX = 420, path = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)), lineMat('#f4ead8'));
  path.frustumCulled = false; const pathG = new THREE.Group(); pathG.add(path);
  const dot = c => new THREE.Mesh(new THREE.SphereGeometry(.028, 16, 12), new THREE.MeshBasicMaterial({ color: c }));
  const peri = reg('perihelion', dot('#ff8b5e')), aph = reg('aphelion', dot('#8fb8ff')); pathG.add(peri, aph); group.add(pathG);

  const vel = arrow('#7fd8c4', .012), grav = arrow('#ff8b5e', .012); reg('velocity', vel); reg('gravity', grav); group.add(vel, grav);

  const WED = 12, STEP = 20, wedge = new THREE.Group();
  for (let i = 0; i < WED; i++) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((STEP + 2) * 3), 3)), idx = [];
    for (let k = 1; k <= STEP; k++) idx.push(0, k, k + 1); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: i % 2 ? '#7fd8c4' : '#f4ead8', transparent: true, opacity: i % 2 ? .3 : .13, side: 2, depthWrite: false }));
    m.frustumCulled = false; m.position.y = -.004; wedge.add(m);
  }
  reg('areas', wedge); group.add(wedge);

  // Gravity well: a picture of potential, -M/r, not a literal dent in space.
  const RINGS = 26, SEG = 96, SP = 40, wellPos = [], wellIdx = [];
  const rad = i => .16 + 2.75 * (i / RINGS) ** 1.5;
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SEG; j++) { const r = rad(i), t = j / SEG * TAU; wellPos.push(r * Math.cos(t), 0, r * Math.sin(t)); wellIdx.push(i * SEG + j, i * SEG + (j + 1) % SEG); }
  for (let s = 0; s < SP; s++) for (let i = 0; i < RINGS; i++) { const j = Math.round(s / SP * SEG) % SEG; wellIdx.push(i * SEG + j, (i + 1) * SEG + j); }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wellPos, 3)); wg.setIndex(wellIdx);
  const well = reg('well', new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: '#8c84b8', transparent: true, opacity: .42 }))); well.frustumCulled = false; well.raycast = () => {}; group.add(well);

  const SN = 700, sp = new Float32Array(SN * 3); let sd = 11; const rn = () => (sd = sd * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < SN; i++) { const d = V(rn() - .5, rn() - .5, rn() - .5).normalize().multiplyScalar(40); sp.set([d.x, d.y, d.z], i * 3); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)), new THREE.PointsMaterial({ color: '#cfc8e6', size: 1.6, sizeAttenuation: false, transparent: true, opacity: .7 })); stars.raycast = () => {}; group.add(stars);

  let key = '', wellKey = 0, o = elements(29.8, 1), sweep = 0; const P = V(0, 0, 0), A = V(0, 0, 0);
  const T = () => (o.bound ? o.period : 3);
  function rebuild() {
    const a = path.geometry.attributes.position; let n = 0;
    for (let i = 0; i < MAX; i++) {
      let p; if (o.bound) { const E = i / (MAX - 1) * TAU; p = [o.a * (Math.cos(E) - o.es), o.a * Math.sqrt(1 - o.es * o.es) * Math.sin(E)]; } else p = position(o, i / (MAX - 1) * 3);
      if (!o.bound && Math.hypot(...p) > 9) break; a.setXYZ(n++, p[0], 0, -p[1]);
    }
    path.geometry.setDrawRange(0, n); a.needsUpdate = true;
    const per = o.es >= 0 ? 1 : o.a * (1 - o.e), sg = o.es >= 0 ? 1 : -1;
    peri.position.set(sg * per, 0, 0); aph.visible = o.bound && o.e > .02; peri.visible = o.e > .02; if (o.bound) aph.position.set(-sg * o.a * (1 + o.e), 0, 0);
    wedge.children.forEach((m, i) => {
      m.visible = o.bound; if (!o.bound) return; const q = m.geometry.attributes.position; q.setXYZ(0, 0, 0, 0);
      for (let k = 0; k <= STEP; k++) { const p = position(o, (i + k / STEP) / WED * o.period); q.setXYZ(k + 1, p[0], 0, -p[1]); } q.needsUpdate = true;
    });
    sweep = o.bound ? Math.PI * o.a * o.a * Math.sqrt(1 - o.es * o.es) / WED : 0;
  }
  return {
    group, parts, pickables: [star, planet, peri, aph, vel, grav, wedge],
    anchor(id, p) {
      if (id === 'velocity') return vel.localToWorld(p.set(0, vel.children[1].position.y, 0));
      if (id === 'gravity') return grav.localToWorld(p.set(0, grav.children[1].position.y, 0));
      if (id === 'areas') return to3(position(o, T() * .29), p).multiplyScalar(.62);
      if (id === 'well') return p.set(-.9, well.geometry.attributes.position.getY(14 * SEG), .55);
      if ((id === 'perihelion' || id === 'aphelion') && !parts[id].visible) return false;
      return parts[id].getWorldPosition(p);
    },
    timeline: s => { const q = elements(s.params.speed, s.params.mass); return { max: q.bound ? Math.min(q.period, 60) : 3, rate: q.bound ? Math.max(.12, Math.min(q.period / 9, 1)) : .3 }; },
    update(s, dt) {
      o = elements(s.params.speed, s.params.mass);
      const k = s.params.speed.toFixed(3) + s.params.mass.toFixed(4); if (k !== key) { key = k; rebuild(); }
      to3(position(o, s.time), P); planet.position.copy(P); planet.rotation.y = s.time * 40; planet.visible = P.length() < 14;
      star.scale.setScalar(Math.cbrt(s.params.mass)); star.rotation.y = s.time * 2;
      if (Math.abs(wellKey - s.params.mass) > .001) { wellKey = s.params.mass; const a = well.geometry.attributes.position; for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SEG; j++) a.setY(i * SEG + j, -.2 - .13 * wellKey / (rad(i) + .1)); a.needsUpdate = true; }
      const v = velocity(o, s.time); vel.userData.set(P, to3(v, A).multiplyScalar(KMS / 60));
      const g = o.mu / P.lengthSq(); grav.userData.set(P, A.copy(P).multiplyScalar(-1 / P.length()).multiplyScalar(Math.min(.8, g / 39.48 * .38)));
      const far = P.length() < 14 ? 1 : 0;
      setOpacity(vel, s.layers.velocity * far); setOpacity(grav, s.layers.gravity * far); setOpacity(pathG, s.layers.path); setOpacity(wedge, s.layers.areas); setOpacity(well, s.layers.well);
    },
    measure(s) {
      const v = Math.hypot(...velocity(o, s.time)) * KMS, r = P.length();
      const shape = !o.bound ? 'Escapes (open curve)' : o.e < .02 ? 'Circle' : o.e < .3 ? 'Slightly stretched ellipse' : 'Stretched ellipse';
      return {
        clock: { label: 'Since launch', value: s.time, unit: 'years', digits: 2 },
        shape: { label: 'Path', value: o.e, text: shape }, eccentricity: { label: 'Eccentricity', value: o.e, unit: '', digits: 3 },
        speedNow: { label: 'Speed now', value: v, unit: 'km/s', digits: 1 }, distance: { label: 'Distance now', value: r, unit: 'AU', digits: 2 },
        pull: { label: 'Pull now', value: o.mu / (r * r) / 39.478, unit: '× Earth’s from the Sun', digits: 2 },
        period: { label: 'One lap', value: o.period, unit: 'years', digits: 2, text: o.bound ? undefined : 'never returns' },
        axis: { label: 'Average radius a', value: o.bound ? o.a : null, unit: 'AU', digits: 2 },
        kepler: { label: 'T² ÷ a³', value: o.bound ? o.period ** 2 / o.a ** 3 : null, unit: 'yr²/AU³', digits: 3 },
        area: { label: 'Area of each slice', value: o.bound ? sweep : null, unit: 'AU²', digits: 3 },
        escape: { label: 'Escape speed here', value: o.escape, unit: 'km/s', digits: 1 },
      };
    },
  };
}
