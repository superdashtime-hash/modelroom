// Sun, Earth and Moon. Earth's axis keeps one direction all year; day, season and phase all follow from geometry.
import { THREE, V, kit, ball, line, setOpacity, arrow } from './kit.js';
import { ll, unroll } from './globe.js';
const TAU = Math.PI * 2, TILT = 23.44 * Math.PI / 180, R = 2.5, MR = .86;
const PH = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
export const moonAge = d => ((d - 6) % 29.53 + 29.53) % 29.53;
export const dayLength = (d, lat = 40) => { const dec = TILT * Math.cos(TAU * (d - 172) / 365.25), x = -Math.tan(lat * Math.PI / 180) * Math.tan(dec); return x <= -1 ? 24 : x >= 1 ? 0 : Math.acos(x) * 24 / Math.PI; };
export default async function create() {
  const { group, parts, reg } = kit(), land = await fetch(new URL('../../data/land-110m.json', import.meta.url)).then(r => r.json());
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#2a6f97'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#7fae62';
  for (const p of unroll(land)) for (const o of [-360, 0, 360]) { g.beginPath(); for (const r of p) { r.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((q[0] + o + 180) / 360 * 1024, (90 - q[1]) / 180 * 512)); g.closePath(); } g.fill('evenodd'); }
  g.fillStyle = '#f2f5f4'; g.fillRect(0, 0, 1024, 22); g.fillRect(0, 455, 1024, 57); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const sun = reg('sun', ball(.42, new THREE.MeshBasicMaterial({ color: '#ffc545', toneMapped: false }))); sun.castShadow = false; group.add(new THREE.PointLight('#fff3da', 26, 0, 1.1));
  const orbit = line(160, '#cdbf9a', { opacity: .6 }); orbit.userData.set(t => V(R * Math.cos(t * TAU), 0, -R * Math.sin(t * TAU))); group.add(orbit);
  const eg = new THREE.Group(), tilt = new THREE.Group(), spin = new THREE.Group(); eg.add(tilt); tilt.add(spin); group.add(eg); tilt.rotation.z = TILT;
  const earth = reg('earth', ball(.4, new THREE.MeshStandardMaterial({ map, roughness: .9 }), null, 48), spin);
  const you = reg('you', ball(.028, new THREE.MeshBasicMaterial({ color: '#ff4d6d' })), spin); you.position.copy(ll(-90, 40, .41));
  const ax = reg('axis', new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 1.25, 10), new THREE.MeshBasicMaterial({ color: '#fff2c9' })), tilt), eq = line(80, '#ffffff', { opacity: .55 }); eq.userData.set(t => V(.405 * Math.cos(t * TAU), 0, .405 * Math.sin(t * TAU))); tilt.add(eq);
  const moon = reg('moon', ball(.12, new THREE.MeshStandardMaterial({ color: '#d9d6cf', roughness: 1 }))), mo = line(100, '#a9a6b8', { opacity: .5 }); group.add(mo);
  const pc = document.createElement('canvas'); pc.width = pc.height = 128; const pg = pc.getContext('2d'), pt = new THREE.CanvasTexture(pc), view = reg('phase', new THREE.Sprite(new THREE.SpriteMaterial({ map: pt, transparent: true, depthTest: false }))); view.scale.setScalar(.42);
  const rays = new THREE.Group(); for (let i = -2; i <= 2; i++) { const a = arrow('#ffd36b', .008); a.userData.y = i * .16; rays.add(a); } group.add(rays);
  let S = { d: 172, h: 12, age: 0 }, key = -1;
  return {
    group, parts, pickables: [sun, earth, moon, you],
    anchor(id, p) { if (id === 'axis') return tilt.localToWorld(p.set(0, .64, 0)); if (id === 'phase') return view.getWorldPosition(p); if (id === 'sun') return p.set(0, .45, 0); if (id === 'earth') return eg.localToWorld(p.set(0, -.42, 0)); return parts[id].getWorldPosition(p); },
    update(s) {
      const d = s.time, th = TAU * (d - 172) / 365.25; S = { d, h: s.params.hour, age: moonAge(d) };
      eg.position.set(R * Math.cos(th), 0, -R * Math.sin(th));
      const sl = eg.position.clone().negate().applyQuaternion(tilt.quaternion.clone().invert()), sp = Math.atan2(-sl.z, sl.x);
      spin.rotation.y = sp + (S.h - 12) * Math.PI / 12 + Math.PI / 2;
      const ph = Math.atan2(eg.position.z, -eg.position.x), a = ph + S.age / 29.53 * TAU, mp = q => V(MR * Math.cos(q), MR * .087 * Math.sin(q), -MR * Math.sin(q)).add(eg.position);
      moon.position.copy(mp(a)); mo.userData.set(t => mp(t * TAU)); view.position.copy(moon.position).add(V(0, .36, 0));
      const k = Math.round(S.age * 8); if (k !== key) { key = k; const f = S.age / 29.53, w = Math.cos(f * TAU); pg.clearRect(0, 0, 128, 128); pg.fillStyle = '#34313f'; pg.beginPath(); pg.arc(64, 64, 58, 0, 7); pg.fill(); pg.fillStyle = '#f6f1e2'; pg.beginPath(); const right = f < .5; pg.arc(64, 64, 58, -Math.PI / 2, Math.PI / 2, !right); pg.ellipse(64, 64, Math.abs(w) * 58, 58, 0, Math.PI / 2, -Math.PI / 2, right ? w > 0 : w < 0); pg.fill(); pg.lineWidth = 3; pg.strokeStyle = '#f6f1e2'; pg.beginPath(); pg.arc(64, 64, 60, 0, 7); pg.stroke(); pt.needsUpdate = true; }
      const dir = eg.position.clone().normalize(); rays.children.forEach(r => r.userData.set(dir.clone().multiplyScalar(1.05).add(V(0, r.userData.y, 0)), dir.clone().multiplyScalar(.75)));
      setOpacity(rays, s.layers.light); setOpacity(ax, s.layers.axis); setOpacity(eq, s.layers.axis); setOpacity(moon, s.layers.moon); setOpacity(mo, s.layers.moon); setOpacity(view, s.layers.moon); setOpacity(orbit, s.layers.orbit);
    },
    measure() {
      const d = Math.floor(S.d) % 365, mon = new Date(Date.UTC(2025, 0, 1 + d)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }), y = S.d % 365.25, sea = y < 79 || y >= 355 ? 'Winter' : y < 172 ? 'Spring' : y < 265 ? 'Summer' : 'Autumn', dl = dayLength(S.d), up = Math.abs(S.h - 12) < dl / 2, i = Math.round(S.age / 29.53 * 8) % 8;
      return { date: { label: 'Date', value: y, text: mon }, season: { label: 'Season in the north', value: ['Winter', 'Spring', 'Summer', 'Autumn'].indexOf(sea), text: sea }, light: { label: 'At the pink dot', value: up ? 1 : 0, text: up ? 'daytime' : 'night-time' }, daylight: { label: 'Hours of daylight there', value: dl, unit: 'hours', digits: 1 }, phase: { label: 'Moon', value: i, text: PH[i] }, lit: { label: 'Moon we see lit', value: (1 - Math.cos(S.age / 29.53 * TAU)) * 50, unit: '%', digits: 0 } };
    },
  };
}
