// Animal and plant cell with removable organelles.
import { THREE, V, kit, phys, mesh, ball, rand, solid, setOpacity, tube, meshFromSDF } from './kit.js';
export default async function create({ plane }) {
  const { group, parts, reg } = kit(), clip = { clippingPlanes: [plane] }, r = rand(9);
  const rb = (x, y, z, a, b, c, q) => { const d = [Math.abs(x) - a + q, Math.abs(y) - b + q, Math.abs(z) - c + q]; return Math.hypot(...d.map(v => Math.max(v, 0))) + Math.min(Math.max(...d), 0) - q; };
  const shell = (f, t, lo, hi, n) => meshFromSDF((x, y, z) => { const d = f(x, y, z); return Math.max(d, -(d + t)); }, lo, hi, n), hi = [1.6, 1.4, 1.25], lo = hi.map(v => -v);
  const an = (x, y, z) => (Math.hypot(x / 1.35, y / 1.1, z / 1.05) - 1) * 1.05 + .02 * Math.sin(5 * x) * Math.cos(4 * y + z * 3), pl = (x, y, z) => rb(x, y, z, 1.4, 1.14, 1.02, .28);
  const mem = reg('membrane', new THREE.Group()), mm = solid('#e9b18c', '#c77f56', clip), A = new THREE.Mesh(shell(an, .055, lo, hi, 54), mm), Pm = new THREE.Mesh(shell(pl, .05, lo, hi, 54), mm); mem.add(A, Pm);
  const wall = reg('wall', new THREE.Mesh(shell((x, y, z) => rb(x, y, z, 1.5, 1.24, 1.12, .3), .09, [-1.7, -1.4, -1.3], [1.7, 1.4, 1.3], 54), solid('#8fb45a', '#5f8436', clip)));
  const cyt = reg('cytoplasm', ball(1, phys('#f7e6cf', { transparent: true, opacity: .16, depthWrite: false, ...clip }))); cyt.scale.set(1.28, 1.03, .98); cyt.castShadow = false;
  const nuc = reg('nucleus', new THREE.Group()); nuc.add(ball(.43, solid('#7a5aa6', '#5a3f86', clip)), ball(.15, phys('#3b2566'), [.08, .05, .08])); 
  const er = reg('er', new THREE.Group()), em = phys('#4f8fb8', { side: 2 }); for (let i = 0; i < 4; i++) { const m = mesh(new THREE.TorusGeometry(.52 + i * .085, .028, 10, 40, 2.2), em); m.scale.z = 5; m.rotation.z = 2.3; er.add(m); }
  const rib = reg('ribosome', new THREE.InstancedMesh(new THREE.SphereGeometry(.018, 8, 6), phys('#2a2438'), 90)), M = new THREE.Matrix4(); for (let i = 0; i < 90; i++) { const k = i % 4, a = 2.3 + r() * 2.2, q = .55 + k * .085; rib.setMatrixAt(i, i < 60 ? M.makeTranslation(q * Math.cos(a), q * Math.sin(a), (r() - .5) * .24) : M.makeTranslation((r() - .5) * 1.8, (r() - .5) * 1.4, (r() - .5) * .5)); }
  const mit = reg('mitochondria', new THREE.Group()), mt = phys('#d2553d'), mi = phys('#f3b29a'); for (const [x, y, z, a] of [[.82, .45, .05, .6], [.9, -.35, -.1, -.5], [-.2, -.8, .05, .1], [-.95, .42, 0, 1.2], [.25, .78, -.05, -.2]]) { const g = new THREE.Group(), b = mesh(new THREE.CapsuleGeometry(.105, .24, 8, 20), mt); g.add(b); const pts = []; for (let i = 0; i <= 24; i++) pts.push([.075 * Math.sin(i * 1.55), -.17 + i * .0142, .1]); g.add(tube(pts, .014, mi, { seg: 70, sides: 6 })); g.position.set(x, y, z); g.rotation.z = a; mit.add(g); }
  const gol = reg('golgi', new THREE.Group()), gm = phys('#e0a12c'); for (let i = 0; i < 5; i++) { const m = mesh(new THREE.TorusGeometry(.62, .026, 10, 30, .75 - Math.abs(i - 2) * .06), gm); m.scale.z = 5; m.position.set(i * .07 - .1, -.02, 0); m.rotation.z = -.35; gol.add(m); } gol.position.set(-.1, -.38, .1); for (let i = 0; i < 5; i++) gol.add(ball(.034, gm, [.86 + r() * .12, -.3 + i * .13, r() * .1], 14));
  const lys = reg('lysosome', new THREE.Group()), lm = phys('#b4467f'); for (const p of [[-.6, -.72, .12], [.55, .1, .35], [-.5, .85, .05]]) lys.add(ball(.085, lm, p, 20));
  const vac = reg('vacuole', ball(1, phys('#9fd0de', { transparent: true, opacity: .72, ...clip }), [.42, .1, -.12])); vac.scale.set(.72, .72, .6);
  const chl = reg('chloroplast', new THREE.Group()), cm = phys('#3f8c3a'), ci = phys('#a6d36a'); for (const [x, y, z, a] of [[-1.05, .72, .1, .5], [-.3, .95, .05, 0], [-1.12, -.15, .1, 1.5], [-.6, -.88, .1, -.2], [.35, -.92, .1, .1], [1.12, -.72, .05, .8]]) { const g = new THREE.Group(), b = ball(.19, cm, null, 24); b.scale.set(1, .55, .6); g.add(b); for (const u of [-.09, 0, .09]) g.add(mesh(new THREE.CylinderGeometry(.035, .035, .1, 14), ci, [u, 0, .1])); g.position.set(x, y, z); g.rotation.z = a; chl.add(g); }
  const away = { nucleus: [-.2, .1, 1.3], er: [-1.2, .5, .9], mitochondria: [1.1, .4, .8], golgi: [1.1, -.9, .9], lysosome: [-.7, -1.1, .9], vacuole: [1.4, .9, .2], chloroplast: [-.6, 1, .8], ribosome: [0, -1.3, 1] }, home = {}; for (const k in away) home[k] = parts[k].position.clone();
  const spot = { membrane: [1.2, .3, .42], wall: [1.46, .8, .3], cytoplasm: [.35, -.55, .5], nucleus: [-.12, .2, .42], er: [-.62, -.32, .12], ribosome: [-.5, .5, .15], golgi: [.62, -.1, .12], mitochondria: [.86, .47, .14], lysosome: [-.6, -.72, .22], vacuole: [0, 0, .9], chloroplast: [-1.05, .72, .26] }; let plant = 0, t = 0; const drift = [mit, chl, lys].flatMap(g => g.children).map((m, i) => [m, m.position.clone(), m.rotation.z, i * 1.7]);
  return {
    group, parts, pickables: Object.values(parts).filter(o => o !== cyt),
    anchor(id, p) { if ((id === 'lysosome' && plant) || (['wall', 'vacuole', 'chloroplast'].includes(id) && !plant)) return false; return parts[id].localToWorld(p.set(...spot[id])); },
    update(s, dt = 0) {
      if (s.move) t += dt; else t = 0; const w = s.move ? 1 : 0; for (const [m, p, a, f] of drift) { m.position.set(p.x + w * .018 * Math.sin(t * .7 + f), p.y + w * .018 * Math.cos(t * .55 + f * 2), p.z); m.rotation.z = a + w * .07 * Math.sin(t * .5 + f); } // parts of a living cell are never quite still
      nuc.scale.setScalar(1 + w * .012 * Math.sin(t * 1.1));
      plant = Math.round(s.params.kind); plane.constant = s.section < .01 ? 99 : 1.1 - s.section * 1.9; const e = s.explode;
      A.visible = !plant; Pm.visible = !!plant; setOpacity(wall, plant * s.layers.surface); setOpacity(mem, s.layers.surface); setOpacity(cyt, s.layers.surface); setOpacity(chl, plant); setOpacity(vac, plant); setOpacity(lys, 1 - plant); for (const k of ['nucleus', 'er', 'ribosome', 'golgi', 'mitochondria']) setOpacity(parts[k], s.layers.inside);
      for (const k in away) parts[k].position.set(...away[k]).multiplyScalar(e).add(home[k]); if (plant) { nuc.position.x -= .45; er.position.x -= .35; rib.position.x -= .35; gol.position.y -= .22; mit.children[0].visible = false; } else mit.children[0].visible = true;
    },
    measure() { return { kind: { label: 'Cell', value: plant, text: plant ? 'Plant cell' : 'Animal cell' }, extra: { label: 'Only in this one', value: 0, text: plant ? 'wall, chloroplasts, big vacuole' : 'lysosomes (many)' }, size: { label: 'Real size, about', value: plant ? 50 : 20, unit: 'µm', digits: 0 } }; },
  };
}
