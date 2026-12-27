// A gene you can untwist and unzip. mRNA and protein are worked out from the sequence, mutations included.
import { THREE, V, kit, phys, mesh, setOpacity, tube } from './kit.js';
const SEQ = 'ATGGCTTTCGAATGGCACTAA', PAIR = { A: 'T', T: 'A', G: 'C', C: 'G' }, COL = { A: '#d9482f', T: '#e8a93a', G: '#2f7fb5', C: '#4d9e5f', U: '#8b5fb0' };
const CODE = { AUG: 'Met', GCU: 'Ala', GCC: 'Ala', UUC: 'Phe', GAA: 'Glu', GUA: 'Val', UGG: 'Trp', UGA: 'STOP', CAC: 'His', UAA: 'STOP', CUU: 'Leu', UCG: 'Ser', AAU: 'Asn', GGC: 'Gly', ACU: 'Thr' };
const MUT = [null, [5, 'C', 'silent'], [10, 'T', 'missense'], [14, 'A', 'nonsense'], [3, '', 'frameshift']];
export const read = m => { const x = MUT[m]; let s = SEQ; if (x) s = s.slice(0, x[0]) + x[1] + s.slice(x[0] + 1); const r = s.replace(/T/g, 'U'), aa = []; for (let i = 0; i + 3 <= r.length; i += 3) { const a = CODE[r.slice(i, i + 3)] || '?'; aa.push(a); if (a === 'STOP') break; } return { dna: s, rna: r, aa }; };
export default async function create() {
  const { group, parts, reg } = kit(), N = 21, H = 2.9, dy = H / N; const bases = reg('bases', new THREE.Group()), B1 = [], B2 = [], sp = phys('#5d6a86'), sq = phys('#8793ad'), mats = {}; for (const k in COL) mats[k] = phys(COL[k]);
  const s1 = reg('backbone', new THREE.Group()), rna = reg('rna', new THREE.Group()), R = [], aa = reg('protein', new THREE.Group()), am = phys('#f0ead9'), geo = new THREE.BoxGeometry(1, .062, .1), bead = new THREE.SphereGeometry(.05, 16, 12), P1 = [], P2 = [], PR = [];
  for (let i = 0; i < N; i++) { for (const [arr, g] of [[B1, bases], [B2, bases], [R, rna]]) { const m = mesh(geo, mats.A); g.add(m); arr.push(m); } for (const [arr, g, m0] of [[P1, s1, sp], [P2, s1, sq], [PR, rna, mats.U]]) { const m = mesh(bead, m0); g.add(m); arr.push(m); } }
  const L = [0, 1, 2].map(i => { const l = new THREE.Mesh(new THREE.BufferGeometry(), [sp, sq, mats.U][i]); (i < 2 ? s1 : rna).add(l); return l; }), beads = Array.from({ length: 7 }, () => { const m = mesh(new THREE.SphereGeometry(.12, 24, 16), am); aa.add(m); return m; }); let key = '', S = read(0), mutI = -1, mk = 0, t = 0;
  const rod = (m, a, b) => { const d = b.clone().sub(a); m.position.copy(a).addScaledVector(d, .5); m.scale.x = d.length(); m.quaternion.setFromUnitVectors(V(1, 0, 0), d.normalize()); };
  return {
    group, parts, pickables: [bases, s1, rna, aa],
    anchor(id, p) { const at = m => m.getWorldPosition(p); if (id === 'backbone') return at(P1[17]); if (id === 'bases') return at(B1[15]); if (id === 'rna') return rna.visible ? at(PR[8]) : false; if (id === 'protein') return aa.visible ? at(beads[1]) : false; if (id === 'codon') return rna.visible ? at(R[1]) : false; if (id === 'mutation') return mutI < 0 ? false : at(B1[mutI]); return at(B1[10]); },
    update(s, dt = 0) {
      if (s.move) t += dt; else t = 0; bases.rotation.y = s1.rotation.y = rna.rotation.y = .32 * Math.sin(t * .45);
      const o = s.params, m = Math.round(o.mutation), tw = o.twist / 100, op = o.open / 100, tr = s.layers.rna, k = [m, tw.toFixed(3), op.toFixed(3), tr.toFixed(2)].join(); mk = m; mutI = MUT[m] ? MUT[m][0] : -1; if (k !== key) {
        key = k; S = read(m); const c1 = [], c2 = [], c3 = [];
        for (let i = 0; i < N; i++) {
          const y = H / 2 - (i + .5) * dy, a = i * .598 * tw + .3, u = V(Math.cos(a), 0, Math.sin(a)), gap = op * .62 * Math.min(1, Math.max(0, (N - i) / 6)), b = S.dna[i], A = u.clone().multiplyScalar(.42 + gap).setY(y), B = u.clone().multiplyScalar(-.42 - gap).setY(y), q = u.clone().multiplyScalar(-.02 - gap).setY(y);
          rod(B1[i], A, u.clone().multiplyScalar(.02 + gap).setY(y)); rod(B2[i], B, q); const v = !!b; B1[i].visible = B2[i].visible = P1[i].visible = P2[i].visible = v; if (v) { B1[i].material = mats[b]; B2[i].material = mats[PAIR[b]]; } P1[i].position.copy(A); P2[i].position.copy(B); c1.push(A); c2.push(B);
          const e = q.clone().addScaledVector(u, .06), f = q.clone().addScaledVector(u, .4); rod(R[i], e, f); PR[i].position.copy(f); c3.push(f); if (b) R[i].material = mats[S.rna[i]]; R[i].visible = PR[i].visible = !!b;
        }
        [c1, c2, c3].forEach((c, i) => { L[i].geometry.dispose(); L[i].geometry = tube(c, .028, sp, { seg: 90, sides: 8 }).geometry; });
        beads.forEach((b, i) => { const a = S.aa[i]; b.visible = !!a && a !== 'STOP'; b.position.set(1.45, H / 2 - (i * 3 + 1.5) * dy, 0); });
      }
      for (let i = 0; i < N; i++) { const w = i === mutI && s.move ? 1.25 + .25 * Math.sin(t * 4) : 1; B1[i].scale.y = B1[i].scale.z = B2[i].scale.y = B2[i].scale.z = w; } // the changed pair pulses
      setOpacity(s1, 1); setOpacity(rna, s.layers.rna * (o.open > 30 ? 1 : 0)); setOpacity(aa, s.layers.protein);
    },
    measure(s) { return { dna: { label: 'Gene (coding strand)', value: 0, text: S.dna.match(/.{1,3}/g).join(' ') }, rna: { label: 'mRNA', value: 0, text: S.rna.match(/.{1,3}/g).join(' ') }, protein: { label: 'Protein', value: S.aa.filter(a => a !== 'STOP').length, text: S.aa.join('–') }, mutation: { label: 'Mutation', value: mk, text: MUT[mk] ? MUT[mk][2] : 'none' }, open: { label: 'Unzipped', value: s.params.open, unit: '%', digits: 0 } }; },
  };
}
