// Particles of water in a box: a lattice that melts, a liquid that settles, a gas that fills the space.
import { THREE, V, kit, phys, rand, smooth, setOpacity, mesh } from './kit.js';
const N = 125, B = 1.05, tri = x => { const f = ((x % 4) + 4) % 4; return f < 2 ? f - 1 : 3 - f; };
export default async function create({ stage }) {
  const { group, parts, reg } = kit(), r = rand(5);
  const im = reg('particle', new THREE.InstancedMesh(new THREE.SphereGeometry(.115, 24, 16), phys('#ffffff'), N)); im.frustumCulled = false; im.castShadow = true;
  const P = Array.from({ length: N }, (_, i) => ({ l: V(i % 5 - 2, (i / 5 | 0) % 5, (i / 25 | 0) - 2).multiplyScalar(.245), q: V(r() * 4, r() * 4, r() * 4), v: V(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(1), f: r() * 6 }));
  const box = reg('box', new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#3a4c57' }))); box.raycast = () => {};
  const glass = mesh(new THREE.BoxGeometry(1, 1, 1), phys('#ffffff', { transparent: true, opacity: .1, depthWrite: false, side: 2 })); glass.raycast = () => {}; glass.castShadow = false; group.add(glass);
  const lid = reg('lid', mesh(new THREE.BoxGeometry(2 * B + .12, .07, 2 * B + .12), phys('#4b6472')));
  const cold = new THREE.Color('#3f86c9'), hot = new THREE.Color('#e2582f'), C = new THREE.Color(), M = new THREE.Matrix4(), p = V(0, 0, 0), a = V(0, 0, 0); let ph = 0, S = {};
  return {
    group, parts, pickables: [im, lid],
    anchor(id, o) { if (id === 'lid') return o.set(.7, lid.position.y + .04, .7); if (id === 'box') return o.set(-B, -.2, B); im.getMatrixAt(62, M); return o.setFromMatrixPosition(M); },
    update(s, dt) {
      const T = s.params.temp, H = 2 * B * s.params.space / 100, sp = Math.sqrt((T + 273) / 293), melt = smooth(T, -2, 2), boil = smooth(T, 98, 103); ph += dt * (stage.reduced ? .12 : 1) * sp; S = { T, H, sp, melt, boil, space: s.params.space };
      const bot = -B, amp = .012 + .035 * smooth(T, -100, 0);
      P.forEach((d, i) => {
        p.copy(d.l); p.y += bot + .125; p.x += amp * Math.sin(ph * 19 + d.f); p.y += amp * Math.sin(ph * 23 + d.f * 2); p.z += amp * Math.sin(ph * 17 + d.f * 3);
        if (melt > 0) { a.set((B - .12) * tri(d.q.x + d.v.x * ph * .5), bot + .13 + .5 * (.5 + .5 * tri(d.q.y + d.v.y * ph * .5)), (B - .12) * tri(d.q.z + d.v.z * ph * .5)); p.lerp(a, melt); }
        if (boil > 0) { a.set((B - .12) * tri(d.q.x + d.v.x * ph * 2.4), bot + .12 + (H - .24) * (.5 + .5 * tri(d.q.y + d.v.y * ph * 2.4)), (B - .12) * tri(d.q.z + d.v.z * ph * 2.4)); p.lerp(a, boil); }
        im.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)); im.setColorAt(i, C.copy(cold).lerp(hot, smooth(T, -80, 160)));
      });
      im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; im.boundingSphere = null;
      box.scale.set(2 * B, H, 2 * B); box.position.y = bot + H / 2; glass.scale.copy(box.scale); glass.position.copy(box.position); lid.position.y = bot + H + .035; setOpacity(lid, s.layers.lid);
    },
    measure() { const st = S.boil > .5 ? 'Gas' : S.melt > .5 ? 'Liquid' : 'Solid'; return { state: { label: 'State of water', value: st === 'Gas' ? 2 : st === 'Liquid' ? 1 : 0, text: st }, how: { label: 'Particles', value: 0, text: st === 'Gas' ? 'far apart, flying' : st === 'Liquid' ? 'close, sliding past' : 'locked, wobbling' }, name: { label: 'We call it', value: 0, text: st === 'Gas' ? 'steam (water vapor)' : st === 'Liquid' ? 'water' : 'ice' }, speed: { label: 'Average speed', value: S.sp * 100, unit: '% of room temp.', digits: 0 }, push: { label: 'Push on the walls', value: S.boil > .5 ? (S.T + 273) / 373 * 100 / S.space : 0, unit: '×', digits: 2, text: S.boil > .5 ? undefined : 'only a gas pushes on the lid' } }; },
  };
}
