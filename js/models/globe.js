// Globe with real coastlines (Natural Earth 1:110m), real plate boundaries (Bird 2003, PB2002),
// time-sliced trade routes and a morphing empire outline supplied by the lesson file.
import * as THREE from 'three';
import { V, smooth, solid, setOpacity } from '../engine/geom.js';

const D = Math.PI / 180, KM = 6371;
export const ll = (lon, lat, r = 1, o = V(0, 0, 0)) => { const p = (90 - lat) * D, t = (lon + 180) * D; return o.set(-r * Math.sin(p) * Math.cos(t), r * Math.cos(p), r * Math.sin(p) * Math.sin(t)); };
const slerp = (a, b, t) => { const w = a.angleTo(b); return w < 1e-5 ? a.clone() : a.clone().multiplyScalar(Math.sin((1 - t) * w) / Math.sin(w)).addScaledVector(b, Math.sin(t * w) / Math.sin(w)); };
export const unroll = land => land.map(p => p.map(ring => {
    let off = 0; const out = ring.map((q, i) => { if (i) { const d = q[0] - ring[i - 1][0]; if (d > 180) off -= 360; else if (d < -180) off += 360; } return [q[0] + off, q[1]]; });
    if (Math.abs(out.at(-1)[0] - out[0][0]) > 180) { const pole = out[0][1] < 0 ? -90 : 90; out.push([out.at(-1)[0], pole], [out[0][0], pole]); } // circles a pole
    return out;
}));
const url = p => new URL(p, import.meta.url);
const SHELLS = [ // outer radius as a fraction of Earth's, color, id
  [1, '#6d5a49', 'crust'], [.985, '#c4562f', 'mantle'], [.546, '#eda13c', 'outerCore'], [.192, '#fbe6a6', 'innerCore'],
];

export default async function create({ stage, plane, data }) {
  const [land, plates] = await Promise.all(['../../data/land-110m.json', '../../data/plates-pb2002.json'].map(p => fetch(url(p)).then(r => { if (!r.ok) throw new Error(`Map data: ${r.status}`); return r.json(); })));
  const group = new THREE.Group(), parts = {}, reg = (id, o) => { o.userData.part = id; parts[id] = o; return o; };
  const clip = { clippingPlanes: [plane] };
  const draw = (w, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = w / 2; const g = c.getContext('2d'); fn(g, (lon, lat) => [(lon + 180) / 360 * w, (90 - lat) / 180 * w / 2], c); return c; };
  // Coastlines that cross the 180° meridian jump by 360°. Unroll them, then draw copies so both map edges are filled.
  const rings = unroll(land);
  const trace = (g, X) => { g.beginPath(); for (const p of rings) for (const o of [-360, 0, 360]) for (const r of p) { if (r.every(q => q[0] + o < -181) || r.every(q => q[0] + o > 181)) continue; r.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...X(q[0] + o, q[1]))); g.closePath(); } };
  const map = new THREE.CanvasTexture(draw(4096, (g, X) => {
    g.fillStyle = '#1f6a78'; g.fillRect(0, 0, 4096, 2048);
    trace(g, X); g.lineJoin = 'round';
    for (const [w, c] of [[46, 'rgba(96,176,178,.16)'], [26, 'rgba(118,196,192,.2)'], [11, 'rgba(150,214,204,.28)']]) { g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
    g.fillStyle = '#e4d3a4'; g.fill('evenodd');
    g.save(); g.clip('evenodd'); let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 2600; i++) { const x = r() * 4096, y = r() * 2048, lat = Math.abs(90 - y / 2048 * 180); g.fillStyle = lat > 66 ? 'rgba(250,248,240,.35)' : lat > 45 || lat < 12 ? 'rgba(128,150,92,.13)' : 'rgba(206,160,98,.13)'; g.beginPath(); g.ellipse(x, y, 20 + r() * 70, 12 + r() * 36, r() * 3, 0, 7); g.fill(); } g.restore();
    trace(g, X); g.lineWidth = 2; g.strokeStyle = '#8d7a4c'; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.10)'; g.lineWidth = 1.5; for (let a = -180; a < 180; a += 30) { g.beginPath(); g.moveTo(...X(a, 85)); g.lineTo(...X(a, -85)); g.stroke(); } for (let a = -60; a <= 60; a += 30) { g.beginPath(); g.moveTo(...X(-180, a)); g.lineTo(...X(180, a)); g.stroke(); }
  }));
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(draw(2048, (g, X) => { g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 1024); trace(g, X); g.fillStyle = '#fff'; g.fill('evenodd'); }));
  const earth = reg('earth', new THREE.Mesh(new THREE.SphereGeometry(1, 128, 80), solid('#ffffff', '#6d5a49', { map, bumpMap: bump, bumpScale: 1.2, roughness: .75, clearcoat: .12, ...clip }))); group.add(earth);

  // Interior: closed shells plus exact flat faces on the cutting plane.
  const inside = new THREE.Group(); group.add(inside); const faces = [];
  const cutDir = ll(-135, 12).normalize(); plane.normal.copy(cutDir).negate(); plane.constant = 99;
  SHELLS.forEach(([r, c, id], i) => {
    const mat = new THREE.MeshStandardMaterial({ color: c, roughness: .8, emissive: c, emissiveIntensity: i ? .25 : 0, side: 2 }), f = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    f.quaternion.setFromUnitVectors(V(0, 0, 1), cutDir); f.userData.r = r; f.userData.in = SHELLS[i + 1]?.[0] ?? 0; reg(id, f); inside.add(f); faces.push(f);
  });
  let cutKey = -1;
  const recut = d => { if (Math.abs(d - cutKey) < .0015) return; cutKey = d; for (const f of faces) { f.geometry.dispose(); const o = Math.sqrt(Math.max(0, f.userData.r ** 2 - d * d)), n = Math.sqrt(Math.max(0, f.userData.in ** 2 - d * d)); f.visible = o > n + 1e-4; if (f.visible) f.geometry = new THREE.RingGeometry(n, o, 96, 1); f.position.copy(cutDir).multiplyScalar(d); } };

  const pl = [], v = V(0, 0, 0);
  for (const { line } of plates) for (let i = 1; i < line.length; i++) for (const q of [line[i - 1], line[i]]) { ll(q[0], q[1], 1.006, v); pl.push(v.x, v.y, v.z); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pl, 3));
  const plateL = reg('plates', new THREE.LineSegments(pg, new THREE.LineBasicMaterial({ color: '#ff7a4d', ...clip }))); plateL.raycast = () => {}; group.add(plateL);

  const routes = new THREE.Group(); group.add(routes);
  const R = (data.routes || []).map(d => {
    const wp = d.via.map(p => ll(p[0], p[1])), pts = []; let len = 0;
    for (let i = 1; i < wp.length; i++) { const w = wp[i - 1].angleTo(wp[i]), n = Math.max(3, Math.ceil(w / .035)); len += w * KM; for (let k = i > 1 ? 1 : 0; k <= n; k++) pts.push(slerp(wp[i - 1], wp[i], k / n).multiplyScalar(1.012 + .02 * Math.sin(Math.PI * k / n))); }
    const curve = new THREE.CatmullRomCurve3(pts), g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: d.color, emissive: d.color, emissiveIntensity: .35, roughness: .6, ...clip });
    const line = new THREE.Mesh(new THREE.TubeGeometry(curve, pts.length * 2, .0062, 8), mat); g.add(line);
    const stop = new THREE.SphereGeometry(.013, 14, 10); for (const i of d.stops || [0, wp.length - 1]) { const m = new THREE.Mesh(stop, mat); m.position.copy(wp[i]).multiplyScalar(1.014); g.add(m); }
    const go = Array.from({ length: Math.max(3, Math.round(len / 1800)) }, () => { const m = new THREE.Mesh(new THREE.SphereGeometry(.0105, 12, 8), new THREE.MeshBasicMaterial({ color: '#fffaf0', ...clip })); g.add(m); return m; });
    routes.add(reg(d.id, g)); return { ...d, len, curve, g, go };
  });

  // Empire outline: matching vertices at each date, interpolated, painted onto a thin shell.
  const E = data.empire, ec = document.createElement('canvas'); ec.width = 2048; ec.height = 1024; const eg = ec.getContext('2d'), et = new THREE.CanvasTexture(ec); et.colorSpace = THREE.SRGBColorSpace;
  const emp = reg('empire', new THREE.Mesh(new THREE.SphereGeometry(1.004, 128, 80), new THREE.MeshBasicMaterial({ map: et, transparent: true, depthWrite: false, ...clip }))); emp.raycast = () => {}; group.add(emp);
  let empKey = null, empArea = 0, empOn = 0;
  function outline(y) {
    if (!E) return; const F = E.frames; empOn = smooth(y, F[0].year - 1, F[0].year) * (1 - smooth(y, E.fades[0], E.fades[1]));
    const yr = Math.max(F[0].year, Math.min(F.at(-1).year, y)), k = Math.round(yr); if (k === empKey) return; empKey = k;
    let i = 0; while (i < F.length - 2 && F[i + 1].year < yr) i++; const t = smooth(yr, F[i].year, F[i + 1].year);
    const P = F[i].ring.map((p, j) => [p[0] + (F[i + 1].ring[j][0] - p[0]) * t, p[1] + (F[i + 1].ring[j][1] - p[1]) * t]), X = p => [(p[0] + 180) / 360 * 2048, (90 - p[1]) / 180 * 1024], n = P.length;
    eg.clearRect(0, 0, 2048, 1024); eg.beginPath(); const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; eg.moveTo(...X(mid(P[n - 1], P[0]))); P.forEach((p, j) => eg.quadraticCurveTo(...X(p), ...X(mid(p, P[(j + 1) % n])))); eg.closePath();
    eg.fillStyle = 'rgba(196,60,44,.5)'; eg.fill(); eg.lineWidth = 5; eg.strokeStyle = '#a82a20'; eg.stroke(); et.needsUpdate = true;
    let a = 0; P.forEach((p, j) => { const q = P[(j + 1) % n]; a += (q[0] - p[0]) * D * (Math.sin(p[1] * D) + Math.sin(q[1] * D)) / 2; }); empArea = Math.abs(a) * KM * KM / 1e6;
  }
  // Named circles and meridians, and where the camera is looking.
  const lines = reg('lines', new THREE.Group()); lines.raycast = () => {}; group.add(lines);
  const ring = (f, c) => { const p = []; for (let i = 0; i <= 180; i++) p.push(f(i / 180)); const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: c, ...clip })); l.raycast = () => {}; lines.add(l); };
  if (data.lines) { ring(t => ll(t * 360 - 180, 0, 1.006), '#ffe27a'); for (const a of [23.44, -23.44]) ring(t => ll(t * 360 - 180, a, 1.006), '#ffb48a'); for (const a of [66.56, -66.56]) ring(t => ll(t * 360 - 180, a, 1.006), '#cfe9ff'); ring(t => ll(0, t * 180 - 90, 1.006), '#ffffff'); }
  const spots = data.anchors || {}, year = y => (y < 0 ? `${Math.round(-y)} BCE` : `${Math.round(y)} CE`), live = (r, y) => smooth(y, r.from - 30, r.from) * (1 - smooth(y, r.to, r.to + 30));
  let now = 0;
  return {
    group, parts, pickables: [earth, ...faces, ...R.map(r => r.g)],
    anchor(id, p) { // false hides the hotspot: its route or empire is not on the map in this year
      const h = R.find(r => r.id === (data.belongs || {})[id]); if ((h && live(h, now) < .5) || (id === 'empire' && empOn < .5) || (parts[id]?.userData.r && !(inside.visible && parts[id].visible))) return false;
      if (spots[id]) { ll(spots[id][0], spots[id][1], 1.02, p); return plane.distanceToPoint(p) < 0 ? false : p; } const f = parts[id]; if (f && f.userData.r) { const o = Math.max(0, (f.userData.r + f.userData.in) / 2); return f.localToWorld(p.set(id === 'crust' ? 0 : o * .7, id === 'crust' ? o : -o * .7, .01)); } return p.set(0, 1.02, 0); },
    update(s) {
      now = s.time; const cut = s.section > .01; plane.constant = cut ? 1.02 - s.section * 1.02 : 99; inside.visible = cut; if (cut) recut(plane.constant);
      outline(s.time); setOpacity(plateL, s.layers.plates); setOpacity(lines, s.layers.lines || 0); setOpacity(emp, s.layers.empire * empOn);
      for (const r of R) { const o = live(r, s.time) * s.layers.routes; setOpacity(r.g, o); if (o > .01) { const travel = (s.time - r.from) * .012; r.go.forEach((m, i) => { const u = ((i / r.go.length + travel) % 1 + 1) % 1; r.curve.getPoint(u, m.position); }); } }
    },
    measure(s) {
      const on = R.filter(r => live(r, s.time) > .5), silk = R[0] || { name: '', len: 0 }, sel = R.find(r => r.id === s.selected) || silk, pace = s.params.pace || 1;
      const c = stage.camera.position, la = Math.asin(c.y / c.length()) / D, lo = Math.atan2(-c.z, c.x) / D, deg = (v, a, b) => `${Math.abs(v).toFixed(0)}° ${Math.abs(v) < .5 ? '' : v > 0 ? a : b}`, sp = (s.params.rate || 0) * (s.params.age || 0) * 10;
      return {
        lat: { label: 'Latitude at the center', value: la, text: deg(la, 'N', 'S') }, lon: { label: 'Longitude at the center', value: lo, text: deg(lo, 'E', 'W') },
        spread: { label: 'New sea floor made', value: sp, unit: 'km', digits: 0 },
        year: { label: 'Year', value: s.time, text: year(s.time) }, routes: { label: 'Routes active', value: on.length, text: on.length ? on.map(r => r.name).join(', ') : 'none of these yet' },
        length: { label: `${sel.name} length`, value: sel.len, unit: 'km', digits: 0 }, days: { label: `${sel.name}, one way`, value: sel.len / pace, unit: 'days', digits: 0 },
        silkDays: { label: 'Silk Road, one way', value: silk.len / pace, unit: 'days', digits: 0 },
        empire: { label: 'Mongol Empire (approx.)', value: empOn > .5 ? empArea : 0, unit: 'million km²', digits: 0, text: empOn > .5 ? undefined : 'not on the map' },
        depth: { label: 'Cut reaches', value: cutKey < 0 || s.section < .01 ? 0 : (1 - plane.constant) * KM, unit: 'km deep', digits: 0 },
      };
    },
  };
}
