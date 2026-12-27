// Tutor UI plus a swappable brain. Order: Claude inside claude.ai -> your own endpoint -> built-in hints.
import { $, el } from '../ui/dom.js';
import { snapshot, instructions } from './context.js';

async function claudeBrain() {
  const sample = await window.claude?.use?.('sample'); if (!sample) return null;
  return { live: true, async reply({ system, scene, history, tools, onText, signal }) {
    const msgs = history.map(m => ({ ...m })); msgs[msgs.length - 1].content = `${system}\n\nSCENE:\n${JSON.stringify(scene)}\n\nSTUDENT SAYS:\n${msgs.at(-1).content}`;
    return (await sample(msgs, { tools, signal, onText: ({ text }) => onText(text) })).text;
  } };
}
// Production: keep the key on your server. POST { system, scene, history } -> { text }. See docs/ARCHITECTURE.md.
// Turn it on with <html data-tutor-endpoint="/api/tutor">.
function endpointBrain(url) {
  return url && { live: true, async reply({ system, scene, history, signal }) {
    const r = await fetch(url, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ system, scene, history }) });
    if (!r.ok) throw new Error(`Tutor service: ${r.status}`); return (await r.json()).text;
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
    const url = document.documentElement.dataset.tutorEndpoint;
    this.ready = claudeBrain().catch(() => null).then(b => { this.brain = b || endpointBrain(url) || hintBrain; this.brainReady = true; this.sees(); });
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
      const text = await this.brain.reply({ app: this.app, system: instructions(this.app.lesson.grade, this.app.lesson.plain), scene: snapshot(this.app), history: mine.slice(-9), tools: this.tools(), signal: ac.signal, onText: t => ac.signal.aborted || say(t) });
      if (ac.signal.aborted) return; say(text); mine.push({ role: 'assistant', content: text });
    } catch (e) {
      if (ac.signal.aborted) return; mine.pop();
      if (e?.code === 'not_granted') { this.brain = hintBrain; this.sees(); }
      say(e?.code === 'rate_limited' ? 'The tutor has had a lot of questions. Wait a minute, then ask again.' : 'The tutor could not answer just now. The hints in the lesson still work.');
    } finally { if (this.abort === ac) this.busy = false; }
  }
}
