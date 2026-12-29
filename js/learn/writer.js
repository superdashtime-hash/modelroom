// Writes a chapter that is on the curriculum map but not in the box. Two passes: Claude writes it, then Claude answers
// the questions again without seeing the key. Any question where the two disagree is thrown away.
// `ask(prompt)` returns parsed JSON, so this file knows nothing about where the answers come from.
import { isRight, shuffle } from './quiz.js';
export const LEVEL = { elementary: 'Use short sentences and everyday words a child of that age can read alone.', middle: 'Use plain words. Explain every new term.', high: 'Use correct terms and the depth of a full high school course.', university: 'Write at the depth of a university course for majors, with correct notation, conditions and standard results.' };

export const writePrompt = (T, i, S) => `Write one chapter of a complete study unit.
Level: ${T.levelName} (${T.subject}). ${LEVEL[T.grade]}
Unit: "${T.title}". Its chapters: ${T.parts.map((p, n) => `${n + 1}. ${p}`).join('; ')}.
Write chapter ${i + 1}, "${T.parts[i]}". Cover everything a student at this level needs about it to do very well on a final exam, and leave the other chapters' material to them.

Reply with only a JSON object:
{"goal": "I can …", "notes": [5 to 7 strings, each one key idea, rule, fact or common mistake], "example": {"q": "a problem", "a": "a worked solution, step by step"}, "words": [["term", "plain meaning"], 3 to 5 pairs], "questions": [10 questions]${S ? `, "activity": {"text": "…", "camera": "…", "params": {}, "layers": {}, "part": "…"}` : ''}}
A question is {"q": "…", "right": "…", "wrong": ["…", "…", "…"], "why": "one short sentence"} or, when the answer is a single number, {"q": "…", "number": 12, "unit": "cm", "tolerance": 0, "why": "…"}.

Rules:
- Every fact must be correct. Work each problem out fully before writing its answer. If something is disputed or depends on the country, say so.
- Exactly one option may be right. Wrong options should be real mistakes students make, about as long as the right one. Never use "all of the above".
- Each question must make sense alone, must not repeat another, and must be answerable from these notes. Mix recall, understanding and application.
- Say in the question how to round. Set tolerance to cover sensible rounding.
- Quote only works you are sure of, and keep quotes short.
- Text may use **bold**, *italic*, x_{1} and x^{2}. No LaTeX, no HTML, no emoji. Use plain symbols such as × ÷ − √ π → ≤.${S ? `
- The student has a 3D model beside the text: ${S.model.alt}
  Write activity.text as one or two sentences telling the student what to change and what to notice, true of this model only. Leave activity out if the model does not fit this chapter.
  camera is one of: ${Object.keys(S.cameras).join(', ')}. params may set: ${S.params.map(p => `${p.id} (${p.label}, ${p.min} to ${p.max}${p.names ? `, meaning ${p.names.join(', ')}` : ''})`).join('; ') || 'none'}. layers are true or false: ${S.layers.map(l => `${l.id} (${l.label})`).join('; ') || 'none'}. part may name one thing to look at: ${S.hotspots.map(h => h.id).join(', ') || 'none'}.` : ''}`;

export const str = (v, max = 900) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
export function cleanQuestion(q) {
  const text = str(q?.q), why = str(q?.why, 500); if (!text || !why) return null;
  if (q.number !== undefined && q.number !== null && q.number !== '') { const n = Number(q.number), t = Number(q.tolerance ?? 0); return Number.isFinite(n) && Number.isFinite(t) ? { q: text, number: n, unit: str(q.unit, 30) || '', tolerance: Math.abs(t), why } : null; }
  const o = [q.right, ...(Array.isArray(q.wrong) ? q.wrong : [])].map(x => str(typeof x === 'number' ? String(x) : x, 300)); if (o.length !== 4 || o.includes(null) || new Set(o.map(x => x.toLowerCase())).size !== 4) return null;
  return { q: text, options: o, why };
}
export function cleanChapter(raw, S, most = 900) {
  const goal = str(raw?.goal, 240), notes = (Array.isArray(raw?.notes) ? raw.notes : []).map(n => str(n, most)).filter(Boolean), ex = { q: str(raw?.example?.q), a: str(raw?.example?.a, 1800) };
  const words = (Array.isArray(raw?.words) ? raw.words : []).map(w => (Array.isArray(w) ? [str(w[0], 80), str(w[1], 300)] : [])).filter(w => w[0] && w[1]), seen = new Set();
  const questions = (Array.isArray(raw?.questions) ? raw.questions : []).map(cleanQuestion).filter(q => q && !seen.has(q.q) && seen.add(q.q));
  if (!goal || notes.length < 3 || !ex.q || !ex.a || !words.length) throw new Error('incomplete'); const activity = {}, a = raw.activity;
  if (S && a && str(a.text)) {
    activity.text = str(a.text, 500); activity.camera = S.cameras[a.camera] ? a.camera : Object.keys(S.cameras)[0]; const params = {}, layers = {};
    for (const p of S.params) { const v = Number(a.params?.[p.id]); if (a.params?.[p.id] !== undefined && Number.isFinite(v)) { const c = Math.min(p.max, Math.max(p.min, v)); params[p.id] = p.discrete ? Math.round(c) : c; } }
    for (const l of S.layers) if (typeof a.layers?.[l.id] === 'boolean') layers[l.id] = a.layers[l.id];
    activity.set = { params, layers }; const h = S.hotspots.find(x => x.id === a.part); if (h) activity.highlight = [h.part];
  }
  return { goal, notes, example: ex, words: words.map(([w, d]) => [w, d]), questions, activity };
}
const LET = ['A', 'B', 'C', 'D'];
export function checkSheet(T, questions, rnd = Math.random) {
  const orders = questions.map(() => shuffle([0, 1, 2, 3], rnd));
  const prompt = `You are checking a ${T.levelName} ${T.subject} test on "${T.title}". Solve every question yourself, carefully.
Reply with only a JSON object: {"answers": [one entry per question, in order]}. For lettered questions the entry is the letter. For others it is the number alone, in the unit shown. If a question is wrong, unclear, or has no single best answer, the entry is "X".

${questions.map((q, i) => `${i + 1}. ${q.q}${q.options ? '\n' + orders[i].map((o, k) => `   ${LET[k]}) ${q.options[o]}`).join('\n') : ` [number${q.unit ? `, in ${q.unit}` : ''}]`}`).join('\n')}`;
  return { prompt, orders };
}
export const agreed = (questions, orders, reply) => questions.filter((q, i) => { const a = reply?.answers?.[i]; if (a === undefined || a === null) return false; const s = String(a).trim(); return q.options ? orders[i][LET.indexOf(s.toUpperCase().slice(0, 1))] === 0 && s.length < 3 : isRight(q, s); });

export async function writeChapter(ask, T, i, S, stage = () => {}) {
  stage('Writing the notes and questions…'); const c = cleanChapter(await ask(writePrompt(T, i, S)), S); let good = [], pool = c.questions;
  for (let round = 0; round < 2; round++) {
    if (pool.length) { stage('Checking every answer…'); const { prompt, orders } = checkSheet(T, pool); good.push(...agreed(pool, orders, await ask(prompt))); }
    if (good.length >= 6 || round) break;
    stage('Replacing questions that did not check out…');
    const more = await ask(`Write 10 more exam questions on "${T.parts[i]}" for the unit "${T.title}" (${T.levelName}, ${T.subject}). Reply with only a JSON object {"questions": [...]}. A question is {"q", "right", "wrong": [three], "why"} or {"q", "number", "unit", "tolerance", "why"}. Exactly one option may be right. Use only these notes:\n${c.notes.join('\n')}\nDo not repeat: ${good.map(q => q.q).join(' / ')}`);
    const have = new Set(good.map(q => q.q)); pool = (Array.isArray(more?.questions) ? more.questions : []).map(cleanQuestion).filter(q => q && !have.has(q.q) && have.add(q.q));
  }
  if (good.length < 5) throw new Error('too few questions agreed'); const n = Math.min(3, good.length - 3), { questions, ...rest } = c;
  return { ...rest, practice: good.slice(0, n), test: good.slice(n) };
}
