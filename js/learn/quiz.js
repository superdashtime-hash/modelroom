// Question logic with no page code, so it can be tested on its own.
// A question is { q, options: [right, wrong, wrong, wrong], why } or { q, number, unit, tolerance, why }.
export const shuffle = (a, rnd = Math.random) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
// Accepts 1,335  −2  1/4  .5  2 1/2  30 km/s. Returns null when there is no single number to read.
export function readNumber(text) {
  const s = String(text).trim().replace(/[−–]/g, '-').replace(/(\d),(?=\d{3}(\D|$))/g, '$1'), m = s.match(/^([-+])?\s*(?:(\d+)\s+(\d+)\s*\/\s*(\d+)|(\d+)\s*\/\s*(\d+)|(\d*\.?\d+|\d+\.))(?=$|[^\d.,/])/);
  if (!m || /[\d]/.test(s.slice(m[0].length).replace(/[a-z]+\^?[-\d²³]*/gi, ''))) return null;
  const v = m[2] ? +m[2] + m[3] / m[4] : m[5] ? m[5] / m[6] : +m[7]; return Number.isFinite(v) ? (m[1] === '-' ? -v : v) : null;
}
export const isRight = (q, a) => (a === null || a === undefined || a === '' ? false : q.options ? a === 0 : (v => v !== null && Math.abs(v - q.number) <= q.tolerance + 1e-9)(readNumber(a)));
export const answerText = q => (q.options ? q.options[0] : `${String(q.number).replace('-', '−')}${q.unit ? (/^[°%]/.test(q.unit) ? '' : ' ') + q.unit : ''}`);

// A final has three questions from every chapter. The first try uses only questions never shown in practice;
// later tries mix both sets, so a retake is not the same paper.
export function makeTest(topic, attempt = 0, rnd = Math.random) {
  const pick = topic.chapters.flatMap((c, i) => shuffle([...c.test.map((_, n) => ['test', n]), ...(attempt ? c.practice.map((_, n) => ['practice', n]) : [])], rnd).slice(0, 3).map(([set, n]) => ({ c: i, set, n, order: shuffle([0, 1, 2, 3], rnd), a: null })));
  return { attempt, at: 0, items: shuffle(pick, rnd) };
}
export const find = (topic, it) => topic.chapters[it.c][it.set][it.n];
export function grade(topic, t) {
  const rows = topic.chapters.map((c, i) => ({ title: c.title, right: 0, of: 0, i })); let right = 0;
  for (const it of t.items) { const ok = isRight(find(topic, it), it.a); rows[it.c].of++; if (ok) { rows[it.c].right++; right++; } }
  return { right, of: t.items.length, percent: Math.round(right / t.items.length * 100), rows };
}
export const PASS = 90;
