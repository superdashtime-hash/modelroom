// The activities in a student's own lesson: put in order, match, sort. All work by tapping, so they work with a keyboard too.
import { el, rich } from './dom.js';
import { shuffle } from '../learn/quiz.js';
const ids = a => a.map((_, i) => i), mixed = a => { let o; do o = shuffle(ids(a)); while (a.length > 2 && o.every((x, i) => x === i)); return o; };
export const begin = g => (g.type === 'match' ? { left: ids(g.pairs), right: mixed(g.pairs), got: [], sel: null } : { left: g.type === 'order' ? mixed(g.items) : shuffle(ids(g.items)), got: [], bad: [] });
export const over = (g, s) => s.got.length === (g.pairs || g.items).length;
export function game(rail, g, s, n) {
  const done = over(g, s), tell = (t, on = false) => { s.say = t; s.miss = !on; rail.render(); rail.app.announce(t); }, f = k => `g${n}${k}`, b = (text, on, cls, more = {}) => rail.btn(text, on, false, { class: `opt ${cls || ''}`, ...more });
  const hit = (i, text) => { s.got.push(i); s.bad = []; tell(over(g, s) ? 'All done. That is right.' : text, true); }; let kids;
  if (g.type === 'order') kids = done ? el('ol', { class: 'inorder' }, g.items.map(t => el('li', {}, rich(t)))) : [el('p', { class: 'quiet', text: 'Tap them from first to last.' }), ...s.left.map(i => { const at = s.got.indexOf(i); return b([at >= 0 && el('b', { class: 'n', text: at + 1 }), el('span', {}, rich(g.items[i]))], () => { if (at >= 0) return; if (i === s.got.length) hit(i, 'Right. What comes next?'); else { s.bad = [i]; tell('Not yet. Something else has to come before that one.'); } }, at >= 0 ? 'yes' : s.bad.includes(i) ? 'miss' : '', { disabled: at >= 0, 'data-f': f(i) }); })];
  else if (g.type === 'match') {
    const tap = (side, i) => { if (!s.sel || s.sel[0] === side) { s.sel = s.sel?.[1] === i && s.sel[0] === side ? null : [side, i]; s.say = ''; return rail.render(); } const j = s.sel[1]; s.sel = null; if (i === j) hit(i, 'Right.'); else tell('Those two do not go together. Try another pair.'); };
    const col = (side, order, k) => el('div', {}, order.map(i => { const at = s.got.indexOf(i), on = s.sel?.[0] === side && s.sel[1] === i; return b([at >= 0 && el('b', { class: 'n', text: at + 1 }), el('span', {}, rich(g.pairs[i][k]))], () => at < 0 && tap(side, i), at >= 0 ? 'yes' : on ? 'on' : '', { disabled: at >= 0, 'aria-pressed': at >= 0 ? null : String(on), 'data-f': f(side + i) }); }));
    kids = [!done && el('p', { class: 'quiet', text: 'Tap one on the left, then its match on the right.' }), el('div', { class: 'match' }, col('l', s.left, 0), col('r', s.right, 1))];
  } else {
    const i = s.left[s.got.length], put = k => (k === g.items[i][1] ? hit(i, 'Right.') : (s.bad.push(k), tell('Not that group. Try another.')));
    kids = [!done && el('p', { class: 'now' }, rich(g.items[i][0])), !done && el('div', { class: 'groups-pick', role: 'group', 'aria-label': 'Groups' }, g.groups.map((t, k) => b(rich(t), () => put(k), s.bad.includes(k) ? 'no' : '', { disabled: s.bad.includes(k), 'data-f': f(k) }))), !done && el('p', { class: 'quiet', text: `${s.got.length} of ${g.items.length} sorted` }),
      s.got.length > 0 && el('div', { class: 'bins' }, g.groups.map((t, k) => el('div', {}, el('b', {}, rich(t)), el('ul', {}, s.got.filter(x => g.items[x][1] === k).map(x => el('li', {}, rich(g.items[x][0])))))))];
  }
  return el('section', { class: 'game', 'aria-label': `Activity ${n + 1}` }, el('p', {}, el('b', {}, rich(g.ask))), kids, s.say && el('p', { class: `say ${done ? 'ok' : ''}`, text: s.say }));
}
