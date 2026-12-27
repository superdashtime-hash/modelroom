// Counting cubes (add, take away, equal rows) and place-value blocks (hundreds, tens, ones). One instanced mesh each.
import { THREE, V, kit, phys, mesh, setOpacity, glide } from './kit.js';
const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const two = n => (n < 20 ? ONES[n] : TENS[n / 10 | 0] + (n % 10 ? `-${ONES[n % 10]}` : ''));
export const spell = n => (n === 0 ? 'zero' : [n > 99 && `${ONES[n / 100 | 0]} hundred`, two(n % 100)].filter(Boolean).join(' '));
export const solve = (a, b, v) => (v === 0 ? a + b : v === 1 ? Math.max(0, a - b) : a * b);
const M = new THREE.Matrix4(), C = new THREE.Color();
export default async function create({ data }) {
  const { group, parts, reg } = kit(), place = data.mode === 'place'; let key = '', q = {};
  const make = (id, n, size, color) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size, size), phys(color), n); m.castShadow = true; m.count = 0; m.frustumCulled = false; for (let i = 0; i < n; i++) m.setColorAt(i, C.set(color)); return reg(id, m); };
  if (place) {
    const s = .15, u = .163, H = make('hundreds', 900, s, '#d9762b'), T = make('tens', 90, s, '#2e6fb0'), O = make('ones', 9, s, '#3f8f5a'), [gh, gt, go] = [H, T, O].map(m => glide(m, .7));
    return {
      group, parts, pickables: [H, T, O],
      anchor(id, p) { const [h, t, o] = q.d || [0, 0, 0]; if (id === 'hundred') return h ? p.set(-2.3, .2, -1) : false; if (id === 'ten') return t ? p.set(.75, .2, 0) : false; return o ? p.set(2.75, .2, 0) : false; },
      update(L, dt = 0) {
        const n = Math.round(L.params.n), d = [n / 100 | 0, (n / 10 | 0) % 10, n % 10]; q = { n, d }; setOpacity(H, L.layers.hundreds); setOpacity(T, L.layers.tens); setOpacity(O, L.layers.ones); const step = () => { for (const g of [gh, gt, go]) g.step(dt, L.move); }; if (key === String(n)) return step(); key = String(n); let i = 0;
        for (let f = 0; f < d[0]; f++) for (let a = 0; a < 100; a++) gh.set(i++, -3.15 + (f % 3) * .3 + (a % 10) * u, .1 + (f / 3 | 0) * .02 + (f % 3) * .3 + (f / 3 | 0) * .9, -.75 + (a / 10 | 0) * u); gh.count(i); i = 0;
        for (let t = 0; t < d[1]; t++) for (let a = 0; a < 10; a++) gt.set(i++, -.15 + t * .26, .1, -.75 + a * u); gt.count(i);
        for (let o = 0; o < d[2]; o++) go.set(o, 2.65 + (o % 3) * .3, .1, -.4 + (o / 3 | 0) * .3); go.count(d[2]); step();
      },
      measure() { const [h, t, o] = q.d, s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; return { number: { label: 'Number', value: q.n, digits: 0 }, words: { label: 'In words', value: q.n, text: spell(q.n) }, expanded: { label: 'Made of', value: q.n, text: [s(h, 'hundred'), s(t, 'ten'), s(o, 'one')].join(', ') } }; },
    };
  }
  const A = make('cubes', 160, .36, '#ffffff'), ga = glide(A, 1.1), frame = reg('grid', new THREE.Group()), pale = phys('#f6f1e6'); for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) frame.add(mesh(new THREE.BoxGeometry(.42, .04, .42), pale, [-2.07 + c * .46, -.02, -.5 + r * .46]));
  const col = ['#d9542b', '#2e6fb0', '#c9c2b4'].map(c => new THREE.Color(c));
  return {
    group, parts, pickables: [A], anchor(id, p) { return q.n ? p.copy(q.p) : false; },
    update(L, dt = 0) {
      const a = Math.round(L.params.a), b = Math.round(L.params.b), v = Math.round(L.params.view); setOpacity(frame, v === 2 ? 0 : L.layers.grid); q = { a, b, v, n: v === 2 ? a * b : v ? a : a + b, p: q.p || V(0, 0, 0) }; const k = `${a}/${b}/${v}`; if (k === key) return ga.step(dt, L.move); key = k;
      for (let i = 0; i < q.n; i++) {
        const gone = v === 1 && i >= a - b, x = v === 2 ? (i % b - (b - 1) / 2) * .42 : -2.07 + (i % 10) * .46, z = v === 2 ? ((i / b | 0) - (a - 1) / 2) * .42 : -.5 + (i / 10 | 0) * .46; if (!i) q.p.set(x, .4, z);
        ga.set(i, x, .2, z, gone ? .45 : 1); A.setColorAt(i, gone ? col[2] : v === 0 && i >= a ? col[1] : v === 2 && (i / b | 0) % 2 ? col[1] : col[0]);
      }
      ga.count(q.n); ga.step(dt, L.move); A.instanceColor.needsUpdate = true;
    },
    measure() { const { a, b, v } = q, r = solve(a, b, v); return { equation: { label: 'Number sentence', value: r, text: v === 1 && b > a ? 'Not enough to take away' : `${a} ${'+−×'[v]} ${b} = ${r}` }, answer: { label: v === 2 ? 'Cubes in all' : 'Answer', value: r, digits: 0 } }; },
  };
}
