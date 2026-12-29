// A stand-in for the AI that can plan, write, solve and judge. Right answers can be recognized, so it can solve its own test.
const Q = (i, t) => (i % 4 ? { q: `Which is true of ${t}, case ${i}?`, right: `yes, this one ${i}`, wrong: ['no, the first mistake', 'no, the second mistake', 'no, the third mistake'], why: 'The text says so.' } : { q: `How many in ${t}, count ${i}?`, number: i, unit: 'cm', tolerance: 0, why: 'Counted.' });
export function reply(p, { nothing } = {}) {
  if (nothing) return { nothing };
  if (p.startsWith('Plan a complete')) { const ns = [...p.matchAll(/^\[(\d+)\] /gm)].map(m => +m[1]), topic = p.includes('<topic>'); return { title: 'Plant energy', subject: 'Biology', summary: 'How plants store light.', scene: /cell/i.test(p.split('<material>')[1]?.split('</material>')[0] || '') ? 'cell' : null, chapters: topic ? ['Basics', 'How it works', 'Why it matters', 'Limits'].map(t => ({ title: t, covers: t })) : [{ title: 'Light energy', covers: 'Light.', from: `${ns[0]}` }, ...(ns.length > 1 ? [{ title: 'Making sugar', covers: 'Sugar.', from: `${ns[1]}-${ns[1]}` }] : [])] }; }
  if (p.startsWith('Write one chapter')) {
    const t = p.match(/Write chapter \d+, "(.*?)"/)[1], src = p.split('<material>\n')[1]?.split('\n</material>')[0] || '', quote = src.split(/\s+/).slice(0, 9).join(' ');
    return { goal: `I can explain ${t}.`, ideas: Array.from({ length: 5 }, (_, i) => ({ text: `**Idea ${i + 1} about ${t}.** It matters because one thing leads to the next, and you can see it happen.`, quote: i === 0 ? quote : i === 1 ? 'these words are not in the file at all' : undefined, check: i % 2 ? null : Q(i + 1, `idea ${i + 1}`) })), example: { q: 'A leaf is kept in the dark. What happens?', a: 'No light, so no sugar is made. **It uses its store.**' }, words: [['chloroplast', 'where the light is caught'], ['glucose', 'a sugar that stores energy'], ['stoma', 'a tiny hole in a leaf']], questions: Array.from({ length: 10 }, (_, i) => Q(i + 1, t)),
      games: [{ type: 'order', ask: 'Put the steps in order.', items: ['Step 1: light arrives', 'Step 2: water splits', 'Step 3: sugar forms', 'Step 4: sugar is stored'] }, { type: 'sort', ask: 'Does it go in or come out?', groups: ['Goes in', 'Comes out'], items: [['Water (in)', 0], ['Light (in)', 0], ['Oxygen (out)', 1], ['Sugar (out)', 1]] }, { type: 'match', ask: 'Match them.', pairs: [['One', 'first 1'], ['Two', 'second 2'], ['Three', 'third 3']] }],
      ...(p.includes('activity.text') ? { activity: { text: 'Cut the cell open and find the nucleus.', camera: 'front', params: {}, layers: {}, part: 'nucleus' } } : {}) };
  }
  if (p.startsWith('You are checking')) {
    const answers = [], games = [], [test, rest = ''] = p.split('\n\nAlso solve these.');
    for (const m of test.matchAll(/^(\d+)\. (.*)\n?((?: {3}[A-D]\).*\n?)*)/gm)) answers.push(m[3] ? m[3].split('\n').find(l => l.includes('yes')).trim()[0] : m[2].match(/(?:count|Number) (\d+)/)[1]);
    for (const g of rest.split('\n\n')[0].split(/^G\d+\. /m).slice(1)) { const L = [...g.matchAll(/^ {3}([A-J])\) (.*)$/gm)], N = [...g.matchAll(/^ {3}\d+\. (.*)$/gm)].map(m => m[1]); games.push(g.includes('right order') ? L.sort((a, b) => a[2].localeCompare(b[2])).map(x => x[1]).join('') : g.includes('of the group') ? N.map(n => (n.includes('(in)') ? 'A' : 'B')).join('') : 'X'); }
    return { answers, games, missing: ['**One more thing.** Plants also breathe at night, using the sugar they made.'] };
  }
  if (p.startsWith('A student at this level')) return { got: ['Plants store light energy.'], fix: ['Oxygen comes from water, not from carbon dioxide.'], missing: ['You left out where it happens.'], next: 'What would change in winter?' };
  if (p.startsWith('Write out everything')) return 'The Calvin cycle builds sugar from carbon dioxide inside the chloroplast of a cell.';
  return 'What do you notice?';
}
export const client = (seen = [], opt = {}) => ({ seen, beta: { messages: { stream(body) { seen.push(body); const on = []; return { on(_, f) { on.push(f); }, async finalMessage() { await new Promise(r => setTimeout(r, opt.wait || 0)); const c = body.messages.at(-1).content, r = reply(typeof c === 'string' ? c : c.at(-1).text, opt), text = typeof r === 'string' ? r : JSON.stringify(r); on.forEach(f => f(text)); return { stop_reason: 'end_turn', content: [{ type: 'text', text }] }; } }; } } } });
