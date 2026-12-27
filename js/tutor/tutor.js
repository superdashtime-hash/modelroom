// Tutor UI plus a swappable brain. Order: Claude inside claude.ai -> your own server -> built-in hints.
import { $, el } from '../ui/dom.js';
import { connected, call } from './server.js';
import { snapshot, instructions } from './context.js';

async function claudeBrain() {
  const sample = await window.claude?.use?.('sample'); if (!sample) return null;
  return { live: true, async reply({ system, scene, history, tools, onText, signal }) {
    const msgs = history.map(m => ({ ...m })); msgs[msgs.length - 1].content = `${system}\n\nSCENE:\n${JSON.stringify(scene)}\n\nSTUDENT SAYS:\n${msgs.at(-1).content}`;
    return (await sample(msgs, { tools, signal, onText: ({ text }) => onText(text) })).text;
  } };
}
// On your own site: server.mjs holds the key. Tools run here in the browser, so a reply can take a few round trips.
async function serverBrain() {
  if (!await connected) return null;
  return { live: true, async reply({ grade, plain, scene, history, tools, onText, signal }) {
    const turn = [], can = { parts: tools.find(t => t.name === 'point_at')?.inputSchema.properties.id.enum, sliders: tools.find(t => t.name === 'move_slider')?.inputSchema.properties.id.enum }; let text = '';
    for (let round = 0; round < 5; round++) {
      if (text) text += '\n\n'; const end = await call('tutor', { grade, plain, scene, history, turn, can }, v => { if (v.text) onText(text += v.text); }, signal);
      if (end.stop === 'refusal') return 'I can’t help with that one. What would you like to look at in this lesson?';
      if (end.stop !== 'tool_use') break; if (round === 4) break;
      const results = end.content.filter(c => c.type === 'tool_use').map(c => { try { return { type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(tools.find(t => t.name === c.name).execute(c.input)) }; } catch (e) { return { type: 'tool_result', tool_use_id: c.id, is_error: true, content: e.message }; } });
      turn.push({ role: 'assistant', content: end.content }, { role: 'user', content: results });
    }
    if (!text.trim()) throw new Error('empty'); return text.trim();
  } };
}
// No AI available: walk through the lesson's own hints. Labelled as such; it does not pretend to understand.
const hintBrain = { live: false, async reply({ scene, app }) {
  const c = app.rail.step.challenge;
  if (c && !app.rail.done) return `${c.hints[Math.min(app.tutor.n++, c.hints.length - 1)]}\n\nTry that on the model. What changes?`;
  if (app.lesson.plain) return app.rail.chapter.notes ? `Start from this: ${app.rail.chapter.notes[app.tutor.n++ % app.rail.chapter.notes.length].replace(/\*/g, '')}\n\nHow would you say that in your own words?` : 'Open a written chapter first, then ask again.'; const pin = scene.selected?.notes; return pin ? `${pin}\n\nWhat else on the model is connected to it?` : `The big idea here: ${app.lesson.tutor.focus}\n\nClick a part and ask again.`;
} };

export class Tutor {
  constructor(app) {
    this.app = app; this.history = []; this.n = 0; this.brain = hintBrain; this.brainReady = false;
    $('#ask').addEventListener('submit', e => { e.preventDefault(); const q = $('#q').value.trim(); if (q && !this.busy) { $('#q').value = ''; this.ask(q); } });
    this.ready = claudeBrain().catch(() => null).then(b => b || serverBrain()).then(b => { this.brain = b || hintBrain; this.brainReady = true; this.sees(); });
  }
  load(L) { this.abort?.abort(); this.busy = false; this.history = []; this.n = 0; $('#log').replaceChildren(); $('#starters').replaceChildren(...((L.plain ? ['Explain this another way', 'Give me an everyday example', 'Quiz me on this chapter'] : L.tutor.starters) || []).map((t, i) => el('button', { style: `--i:${i}`, type: 'button', onclick: () => this.ask(t) }, t))); this.sees(); }
  sees() {
    const { app } = this; if (!app.lesson || !app.stage.store) return;
    if (app.lesson.plain) { $('#sees').textContent = this.brain.live || !this.brainReady ? 'Knows which chapter and question you are on.' : 'AI is not connected here, so this repeats ideas from the chapter.'; return; }
    const s = app.stage.store.target.selected, h = app.lesson.hotspots.find(x => x.id === app.openHotspot) || app.lesson.hotspots.find(x => x.part === s);
    const t = (this.brain.live || !this.brainReady ? 'Sees your model as you change it. ' : 'AI is not connected here, so this gives the lesson’s own hints. ') + (h ? `You have selected: ${h.label}.` : 'Click a part to ask about it.');
    if ($('#sees').textContent !== t) $('#sees').textContent = t;
  }
  tools() {
    const { app } = this, L = app.lesson; if (L.plain) return [];
    return [
      { name: 'point_at', description: 'Highlight a part of the model to draw the student’s attention to it.', inputSchema: { type: 'object', properties: { id: { type: 'string', enum: L.hotspots.map(h => h.id) } }, required: ['id'] },
        execute: ({ id }) => { const h = L.hotspots.find(x => x.id === id), c = app.rail.step.challenge; if (!h) throw new Error('No such part'); if (c?.type === 'pick' && !app.rail.done && c.accept.includes(h.part)) throw new Error('That is the answer to the open challenge. Do not reveal it.'); if (h.layer) app.stage.store.set({ layers: { [h.layer]: true } }); app.stage.store.live.highlight = new Set([h.part]); this.line(`Pointing at: ${h.label}`, 'act'); return { ok: true }; } },
      { name: 'move_slider', description: 'Set one slider to show an effect. Refused while a slider challenge is unsolved.', inputSchema: { type: 'object', properties: { id: { type: 'string', enum: L.params.map(p => p.id) }, value: { type: 'number' } }, required: ['id', 'value'] },
        execute: ({ id, value }) => { const p = L.params.find(x => x.id === id); if (!p || !Number.isFinite(+value)) throw new Error('No such slider'); if (app.rail.step.challenge?.type === 'reach' && !app.rail.done) throw new Error('A slider challenge is open. Let the student move it.'); app.stage.store.set({ params: { [id]: +value } }, 'tutor'); this.line(`Moved: ${p.label}`, 'act'); return { ok: true }; } },
    ];
  }
  line(text, cls) { const p = el('p', { class: cls, text }); $('#log').append(p); p.scrollIntoView({ block: 'nearest' }); return p; }
  async ask(q) {
    if (this.busy) return; this.busy = true; $('#starters').replaceChildren(); this.line(q, 'me'); this.history.push({ role: 'user', content: q });
    const p = this.line('Looking at your model…', 'ai wait'), ac = this.abort = new AbortController(), mine = this.history;
    const say = t => { p.classList.remove('wait'); p.textContent = t; if (p !== $('#log').lastChild) $('#log').append(p); p.scrollIntoView({ block: 'nearest' }); };
    try {
      await Promise.race([this.ready, new Promise(r => setTimeout(r, 4000))]);
      const text = await this.brain.reply({ app: this.app, system: instructions(this.app.lesson.grade, this.app.lesson.plain), grade: this.app.lesson.grade, plain: this.app.lesson.plain, scene: snapshot(this.app), history: mine.slice(-9), tools: this.tools(), signal: ac.signal, onText: t => ac.signal.aborted || say(t) });
      if (ac.signal.aborted) return; say(text); mine.push({ role: 'assistant', content: text });
    } catch (e) {
      if (ac.signal.aborted) return; mine.pop();
      if (e?.code === 'not_granted') { this.brain = hintBrain; this.sees(); }
      say(e?.code === 'rate_limited' ? 'The tutor has had a lot of questions. Wait a minute, then ask again.' : e?.code === 'daily_limit' ? 'The tutor has reached its limit for today. The hints in the lesson still work.' : e?.code === 'bad_key' ? 'The tutor’s API key was not accepted. Whoever runs this site needs to check it.' : 'The tutor could not answer just now. The hints in the lesson still work.');
    } finally { if (this.abort === ac) this.busy = false; }
  }
}
