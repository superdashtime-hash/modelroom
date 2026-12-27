// The on-demand writer, with a stand-in for Claude.
import fs from 'node:fs'; import test from 'node:test'; import assert from 'node:assert/strict';
import { writeChapter, cleanChapter, cleanQuestion, checkSheet, agreed } from '../js/learn/writer.js'; import { Catalog } from '../js/learn/catalog.js'; import { makeTest } from '../js/learn/quiz.js';
const read = p => JSON.parse(fs.readFileSync(new URL(p, import.meta.url))), cat = new Catalog(read('../topics/index.json')), T = cat.byId.get('g5-volume'), S = read('../scenes/solids.json');
const Q = i => (i % 3 ? { q: `Pick ${i}`, right: `yes ${i}`, wrong: ['no a', 'no b', 'no c'], why: 'because' } : { q: `Number ${i}`, number: i, unit: 'cm', tolerance: 0, why: 'counted' });
const raw = (n = 10) => ({ goal: 'I can do it.', notes: ['a', 'b', 'c', 'd'], example: { q: 'x', a: 'y' }, words: [['w', 'd']], questions: Array.from({ length: n }, (_, i) => Q(i)), activity: { text: 'Slide it.', camera: 'nowhere', params: { width: 99, bogus: 3 }, layers: { cubes: true, x: 1 }, part: 'none' } });
const solver = (wrong = []) => p => { const out = []; for (const m of p.matchAll(/^(\d+)\. (.*)\n?((?: {3}[A-D]\).*\n?)*)/gm)) out.push(wrong.includes(+m[1]) ? 'X' : m[3] ? m[3].split('\n').find(l => l.includes('yes')).trim()[0] : m[2].match(/\d+/)[0]); return { answers: out }; };
test('a chapter is written, checked, and split into unseen test questions and practice', async () => {
  const solve = solver([2, 5]); const c = await writeChapter(async p => (p.startsWith('You are checking') ? solve(p) : raw()), T, 0, S);
  assert.equal(c.practice.length + c.test.length, 8); assert.ok(c.test.length >= 3 && c.practice.length >= 2); assert.ok(![...c.practice, ...c.test].some(q => ['Pick 1', 'Pick 4'].includes(q.q)), 'disputed questions are gone');
  assert.ok(S.cameras[c.activity.camera]); assert.deepEqual(c.activity.set, { params: { width: 8 }, layers: { cubes: true } }); assert.equal(makeTest({ chapters: [c] }).items.length, 3);
});
test('too few agreed questions asks once more, then gives up instead of keeping doubtful ones', async () => {
  let asks = 0; await assert.rejects(writeChapter(async p => { asks++; return p.startsWith('You are checking') ? { answers: [] } : p.startsWith('Write 10') ? { questions: [Q(20), Q(21)] } : raw(); }, T, 0, null)); assert.equal(asks, 4);
  const solve = solver([1, 2, 3, 4, 5, 6, 7]); let n = 0; const c = await writeChapter(async p => (p.startsWith('You are checking') ? (n++ ? solver()(p) : solve(p)) : p.startsWith('Write 10') ? { questions: [20, 21, 22, 23].map(Q) } : raw()), T, 1, null); assert.equal(c.practice.length + c.test.length, 7);
});
test('broken replies are refused', () => {
  for (const r of [null, {}, 'text', { ...raw(), notes: ['one'] }, { ...raw(), example: {} }]) assert.throws(() => cleanChapter(r, null));
  assert.equal(cleanQuestion({ q: 'a', right: 'x', wrong: ['x', 'y', 'z'], why: 'w' }), null); assert.equal(cleanQuestion({ q: 'a', number: 'many', why: 'w' }), null); assert.equal(cleanQuestion({ q: 'a', right: 1, wrong: [2, 3, 4], why: 'w' }).options[0], '1');
  const qs = [Q(1), Q(3)].map(cleanQuestion), { orders } = checkSheet(T, qs); assert.equal(agreed(qs, orders, { answers: ['Answer', '3 cm'] }).length, 1); assert.equal(agreed(qs, orders, null).length, 0);
});
test('search finds topics by title, chapter and accent-free text', () => { assert.equal(cat.search('photosynthesis')[0].title.toLowerCase().includes('photosynthesis'), true); assert.ok(cat.search('passe compose').length); assert.ok(cat.search('pythagorean theorem').length); assert.equal(cat.search('zzzz').length, 0); assert.ok(!cat.search('civil war').some(t => t.id === 'g11-modern-and-contemporary-voices')); });
