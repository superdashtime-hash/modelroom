import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
import { Catalog } from '../js/learn/catalog.js'; import { COVERS, coverOf } from '../js/ui/binders.js';
const C = new Catalog(JSON.parse(fs.readFileSync('topics/index.json', 'utf8')));
const order = key => C.byBinder.get(key).topics.map(t => t.title);
test('every topic is in exactly one binder, at its own level', () => {
  const seen = [...C.byBinder.values()].flatMap(b => b.topics.map(t => { assert.equal(t.level, b.level.id); assert.equal(t.binder, b); return t.id; }));
  assert.equal(seen.length, C.topics.length); assert.equal(new Set(seen).size, seen.length);
});
test('binder addresses never clash with topics, levels or courses', () => { for (const k of C.byBinder.keys()) assert.ok(!C.byId.has(k) && !C.byLevel.has(k) && !C.byCourse.has(k)); });
test('every binder has a fitting cover', () => {
  for (const [k, want] of Object.entries({ 'grade-5/math': 'math', 'year-1/earth-and-environment': 'science', 'grade-3/arts-and-health': 'arts', 'ap/english-language-and-composition': 'english', 'ap/biology': 'science', 'grade-9/languages': 'languages', 'ap/us-history': 'social', 'year-2/computer-science': 'computing' })) assert.equal(coverOf(C.byBinder.get(k)), want, k);
  for (const b of C.byBinder.values()) assert.ok(COVERS[coverOf(b)]);
});
test('basics come before what builds on them', () => {
  const before = (k, ...ts) => { const o = order(k), at = ts.map(t => { assert.ok(o.includes(t), `${k} ${t}`); return o.indexOf(t); }); assert.deepEqual(at, [...at].sort((a, b) => a - b), k); };
  before('grade-3/math', 'Multiplying and dividing', 'Area'); before('grade-5/math', 'Adding and subtracting fractions', 'Multiplying and dividing fractions'); before('grade-8/math', 'Linear equations', 'Slope and linear functions', 'Systems of equations');
  before('grade-9/math', 'Solving linear equations and inequalities', 'Polynomials and factoring', 'Quadratic functions and equations'); before('grade-10/science', 'Atomic structure', 'Bonding', 'The mole and stoichiometry', 'Rates and equilibrium'); before('grade-11/science', 'Kinematics', "Newton's laws", 'Work, energy and power');
  before('grade-12/math', 'Limits and continuity', 'Derivatives', 'Integrals'); before('grade-10/social-studies', 'World War I', 'World War II', 'Cold War');
  for (const b of C.byLevel.get('ap').binders) { const n = b.topics.map(t => +(t.title.match(/^Unit (\d+)/)?.[1] || 0)).filter(Boolean); assert.deepEqual(n, [...n].sort((x, y) => x - y), b.key); }
});
