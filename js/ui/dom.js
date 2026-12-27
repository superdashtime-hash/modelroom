export const $ = s => document.querySelector(s);
// el('button', { class: 'go', onclick }, 'Next') — text children are always text, never markup.
export function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'text') n.textContent = v; else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false)); return n;
}
export const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); for (const p of [].concat(d)) { const q = document.createElementNS(s.namespaceURI, 'path'); q.setAttribute('d', p); s.append(q); } return s; };
export const fmt = m => {
  if (!m) return '—'; if (m.text !== undefined) return m.text; if (m.value == null || !Number.isFinite(m.value)) return '—';
  const n = m.value.toLocaleString('en-US', { minimumFractionDigits: m.digits ?? 1, maximumFractionDigits: m.digits ?? 1 }).replace('-', '−').replace(/^−(0(\.0+)?)$/, '$1');
  return n + (m.unit ? (m.unit === '°' ? '' : ' ') + m.unit : '');
};
export function formula(text) { // plain text with ^{} and _{}
  const p = el('p', { class: 'formula' });
  for (const t of text.split(/([\^_]\{[^}]*\})/)) p.append(/^[\^_]\{/.test(t) ? el(t[0] === '^' ? 'sup' : 'sub', { text: t.slice(2, -1) }) : t);
  return p;
}
export function slider({ id, label, min, max, step, value, unit = '', show, oninput, cls = '' }) {
  const out = el('output', { for: id }), dig = (String(step).split('.')[1] || '').length;
  const i = el('input', { type: 'range', id, min, max, step }), paint = v => { i.style.setProperty('--p', `${(v - i.min) / (i.max - i.min) * 100}%`); const t = show ? show(v) : `${(+v).toFixed(dig).replace('-', '−')}${unit ? ' ' + unit : ''}`; if (out.textContent !== t) { out.textContent = t; i.setAttribute('aria-valuetext', t); } };
  i.value = value; paint(value); i.addEventListener('input', () => { paint(+i.value); oninput(+i.value); });
  const root = el('div', { class: `sl ${cls}` }, el('label', { for: id }, el('span', { text: label }), out), i);
  return { root, input: i, set: v => { if (document.activeElement !== i || Math.abs(i.value - v) > step) i.value = v; paint(v); } };
}
// Lesson text: **bold**, *italic*, x_1, x_{max}, x^{2}, `code`. Built from nodes, so text is never read as markup.
const RICH = /(`[^`]+`|(?<![\w_*])\*(?!\s)(?:\*\*[^*]+\*\*|[^*])+\*(?!\*)|\*\*(?=\S).+?\*\*(?!\*(?!\*))|\^\{[^}]*\}|_\{[^}]*\}|_\d+|_[A-Za-z∞*][A-Za-z0-9∞*]*)/, ITALIC = /^\*(?:\*\*[^*]+\*\*|[^*])+\*$/;
export const rich = t => t.split(RICH).filter(Boolean).map(x => {
  if (/^`[^`]+`$/.test(x)) return el('code', { text: x.slice(1, -1) });
  if (ITALIC.test(x)) return el('i', {}, rich(x.slice(1, -1)));
  if (/^\*\*.+\*\*$/.test(x)) return el('b', {}, rich(x.slice(2, -2)));
  if (/^\^\{/.test(x)) return el('sup', {}, rich(x.slice(2, -1)));
  if (/^_\{/.test(x)) return el('sub', { text: x.slice(2, -1) }); if (/^_./.test(x)) return el('sub', { text: x.slice(1) });
  return x;
});
