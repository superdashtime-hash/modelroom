// Every scene and topic must satisfy its schema, and every id it mentions must exist. Run: npm test
import fs from 'node:fs'; import test from 'node:test'; import assert from 'node:assert/strict';
import Ajv from 'ajv/dist/2020.js';
import { readNumber, isRight, makeTest, grade, find } from '../js/learn/quiz.js';
const read = (p, t) => { const v = JSON.parse(fs.readFileSync(new URL(p, import.meta.url))); return t?.pack ? v[t.id] : v; };
const ajv = new Ajv({ allErrors: true, strict: false }), okScene = ajv.compile(read('../schema/scene.schema.json')), okTopic = ajv.compile(read('../schema/topic.schema.json'));
const map = read('../topics/index.json'), all = map.levels.flatMap(l => l.subjects.flatMap(x => x.topics.map(t => ({ ...t, level: l.id, subject: x.name })))), index = all.filter(t => t.ready), topics = index.map(t => read(t.pack ? `../topics/pack/${t.pack}.json` : `../topics/${t.id}.json`, t)), scene = id => read(`../scenes/${id}.json`);
for (const f of fs.readdirSync(new URL('../scenes/', import.meta.url)).filter(f => f.endsWith('.json'))) test(`scene ${f}`, () => {
  const S = read(`../scenes/${f}`); assert.ok(okScene(S), JSON.stringify(okScene.errors)); const Y = new Set(S.layers.map(l => l.id));
  S.hotspots.forEach(h => h.layer && assert.ok(Y.has(h.layer), h.id)); assert.ok(fs.existsSync(new URL(`../js/models/${S.model.type}.js`, import.meta.url))); assert.ok(S.id === 'page' || fs.existsSync(new URL(`../scenes/thumbs/${S.id}.webp`, import.meta.url)), 'picture');
  for (const p of S.params) if (p.names) assert.equal(p.names.length, p.max - p.min + 1);
});
test('the map covers grades 1 to 12 and years 1 to 4+ and AP, with the core subjects and unique addresses', () => {
  assert.equal(map.levels.length, 17); assert.equal(new Set(all.map(t => t.id)).size, all.length); assert.ok(all.every(t => /^[a-z0-9-]+$/.test(t.id)));
  for (const l of map.levels) { assert.ok(l.subjects.reduce((n, x) => n + x.topics.length, 0) >= 30, l.id); assert.equal(new Set(l.subjects.map(x => x.name)).size, l.subjects.length); for (const x of l.subjects) for (const t of x.topics) assert.ok(t.ready, `${l.id} ${x.name}: ${t.title} is written in full`); const names = l.subjects.flatMap(x => x.topics.map(t => (l.id === 'ap' ? x.name : '') + t.title)); assert.equal(new Set(names).size, names.length, l.id); }
  for (const l of map.levels.slice(0, 12)) for (const want of ['Math', 'English', 'Social studies', 'Computing', 'Arts and health']) assert.ok(l.subjects.some(x => x.name === want), `${l.id} ${want}`);
  for (const t of all) { assert.equal(t.parts.length, t.chapters.length); assert.equal(new Set(t.chapters).size, t.chapters.length); if (t.scene) assert.ok(map.scenes[t.scene]); }
});
for (const T of topics) test(`topic ${T.id}`, () => {
  assert.ok(okTopic(T), JSON.stringify(okTopic.errors)); const S = scene(T.scene), P = Object.fromEntries(S.params.map(p => [p.id, p])), Y = new Set(S.layers.map(l => l.id)), H = new Set(S.hotspots.map(h => h.part || h.id));
  assert.equal(new Set(T.chapters.map(c => c.id)).size, T.chapters.length);
  const cond = c => { (c.all || []).forEach(cond); if (c.param) { const p = P[c.param]; assert.ok(p, c.param); [].concat(c.value).forEach(v => assert.ok(v >= p.min && v <= p.max, `${c.param} ${v}`)); } };
  for (const c of T.chapters) {
    const a = c.activity, s = a.set || {}, ch = a.challenge; if (a.text) assert.ok(S.cameras[a.camera], `${c.id}: camera ${a.camera}`);
    for (const [k, v] of Object.entries(s.params || {})) assert.ok(P[k] && v >= P[k].min && v <= P[k].max, `${c.id}: ${k} ${v}`); Object.keys(s.layers || {}).forEach(k => assert.ok(Y.has(k), `${c.id}: layer ${k}`));
    if ('time' in s) assert.ok(S.timeline && s.time >= S.timeline.min && s.time <= S.timeline.max, `${c.id}: time`); if (s.explode) assert.ok(S.stage.explode, c.id); if (s.section) assert.ok(S.stage.section, c.id);
    if (ch?.type === 'pick') { assert.notDeepEqual(a.highlight, ch.accept, 'the highlight gives away the answer'); ch.accept.forEach(x => assert.ok(H.has(x), `${c.id}: ${x}`)); }
    if (ch?.type === 'reach') cond(ch.goal); if (ch?.type === 'choice') assert.equal(ch.options.filter(o => o.correct).length, 1);
    const all = [...c.practice, ...c.test].map(q => q.q + '|' + (q.options ? q.options[0] : q.number)); assert.equal(new Set(all).size, all.length, 'a test question repeats a practice question');
    for (const n of [...c.notes, c.example.q, c.example.a]) assert.equal((n.match(/\*\*/g) || []).length % 2, 0, n);
  }
});
test('typed answers: usual ways of writing a number are read, other text is not', () => {
  for (const [s, v] of [['1,335', 1335], ['−2', -2], ['-2', -2], ['1/4', .25], ['.5', .5], ['2 1/2', 2.5], ['30 km/s', 30], ['8.9 m/s²', 8.9], [' 12 ', 12], ['58%', 58], ['60°', 60], ['28π', 28]]) assert.equal(readNumber(s), v, s);
  for (const s of ['', 'abc', '3 or 4', '12.3.4', '1/0']) assert.equal(readNumber(s), null, s);
});
test('finals: three questions a chapter, first try unseen, right answers score 100', () => {
  for (const T of topics) for (const n of [0, 1]) { const t = makeTest(T, n); assert.equal(t.items.length, T.chapters.length * 3); assert.equal(new Set(t.items.map(i => `${i.c}${i.set}${i.n}`)).size, t.items.length); if (!n) assert.ok(t.items.every(i => i.set === 'test'));
    assert.equal(grade(T, t).percent, 0); t.items.forEach(i => { const q = find(T, i); i.a = q.options ? 0 : String(q.number); }); assert.equal(grade(T, t).percent, 100); }
  assert.ok(!isRight({ options: ['a', 'b'] }, 1));
});

test('every topic is in one course, and every course has topics', () => {
  const names = map.courses.map(c => c.name); assert.equal(new Set(names).size, names.length); assert.equal(new Set(map.courses.map(c => c.id)).size, names.length);
  for (const t of all) assert.ok(names.includes(t.course), t.id); for (const n of names) assert.ok(all.some(t => t.course === n), n);
  const at = (l, title) => all.find(t => t.level === l && t.title === title).course;
  assert.equal(at('grade-9', 'Polynomials and factoring'), 'Algebra 1'); assert.equal(at('grade-11', 'Conic sections'), 'Precalculus'); assert.equal(at('grade-9', 'Mendelian genetics'), 'Biology');
});
