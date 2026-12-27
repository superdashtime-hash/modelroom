// Sliders, layers, live readouts and the stage tool bar — all generated from the lesson file.
import { el, $, fmt, slider, icon } from './dom.js';
const I = { play: 'M7 5l12 7-12 7z', pause: ['M8 5v14', 'M16 5v14'], home: ['M4 12a8 8 0 1 0 2.6-5.9', 'M4 4v4.5h4.5'], note: ['M5 4h14v11l-5 5H5z', 'M14 20v-5h5', 'M12 7.5v5', 'M9.5 10h5'], label: ['M4 5h9l7 7-7 7H4z', 'M8 12h.01'] };

export class Hud {
  constructor(app) { this.app = app; }
  load(L) {
    const { app } = this, st = app.stage.store; this.L = L; this.rows = {}; this.sl = {};
    for (const p of L.params) this.sl[p.id] = slider({ ...p, id: `p-${p.id}`, value: st.target.params[p.id], show: p.names && (v => p.names[v]), oninput: v => st.set({ params: { [p.id]: v } }) });
    this.chips = L.layers.map((l, i) => el('button', { type: 'button', 'aria-pressed': st.target.layers[l.id], title: `Key ${i + 1}`, onclick: () => app.toggleLayer(i) }, l.label));
    $('#controls').replaceChildren(
      el('div', { class: 'group' }, el('h3', { text: 'Change it' }), ...L.params.map(p => this.sl[p.id].root)),
      el('div', { class: 'group' }, el('h3', { text: 'Show or hide' }), el('div', { class: 'chips', role: 'group', 'aria-label': 'Show or hide' }, this.chips)),
      el('div', { class: 'group' }, el('h3', { text: 'Live readings' }), el('dl', {}, L.readouts.map(id => { const dt = el('dt'), dd = el('dd'); this.rows[id] = [dt, dd]; return el('div', {}, dt, dd); }))),
      el('p', { class: 'small', text: L.model.note || '' }));
    const bar = [], t = L.timeline;
    if (t) {
      this.play = el('button', { type: 'button', onclick: () => app.togglePlay() }); bar.push(this.play);
      this.time = slider({ id: 'time', label: t.label, min: t.min, max: t.max, step: (t.max - t.min) / 1000, value: t.default ?? 0, cls: 'time', show: () => fmt(app.measures?.[t.readout]), oninput: v => { st.set({ time: v, playing: false }); } }); bar.push(this.time.root);
    } else this.time = this.play = null;
    this.tools = {};
    for (const k of ['explode', 'section']) if (L.stage[k]) { this.tools[k] = slider({ id: k, label: L.stage[k].label, min: 0, max: 1, step: .01, value: st.target[k], show: v => (v < .005 ? 'off' : `${Math.round(v * 100)}%`), oninput: v => st.set({ [k]: v }) }); bar.push(this.tools[k].root); }
    const b = (word, tip, path, fn) => { const x = el('button', { type: 'button', title: tip, onclick: fn }); x.append(icon(path), word); return x; };
    this.lab = b('Names', 'Show every name (L)', I.label, () => app.toggleLabels()); this.note = b('Note', 'Pin a note on the model (N)', I.note, () => app.toggleNote());
    const tools = el('div', { class: 'tools' }, this.lab, this.note, b('Reset', 'Reset the view (R)', I.home, () => app.resetView()));
    $('#bar').replaceChildren(...(bar.length ? [el('div', { class: 'row' }, bar)] : []), tools); this.sync();
  }
  sync() { // after any change to the target state
    const { app } = this, T = app.stage.store.target;
    this.L.params.forEach(p => this.sl[p.id].set(T.params[p.id])); this.L.layers.forEach((l, i) => this.chips[i].setAttribute('aria-pressed', T.layers[l.id]));
    for (const k in this.tools) this.tools[k].set(T[k]);
    if (this.play) { this.play.replaceChildren(icon(T.playing ? I.pause : I.play)); this.play.setAttribute('aria-label', T.playing ? 'Pause (Space)' : 'Play (Space)'); }
    this.lab.setAttribute('aria-pressed', !!app.saved.labels); this.note.setAttribute('aria-pressed', !!app.stage.annotating);
  }
  frame(live, m) {
    for (const id in this.rows) { const [a, b] = this.rows[id], x = m[id]; if (!x) continue; if (a.textContent !== x.label) a.textContent = x.label; const t = fmt(x); if (b.textContent !== t) b.textContent = t; }
    if (this.time) { const i = this.time.input, mx = String(app_max(this.app, this.L)); if (i.max !== mx) { i.max = mx; i.step = (mx - this.L.timeline.min) / 1000; } this.time.set(live.time); }
  }
}
const app_max = (app, L) => +(app.stage.timeMax ?? L.timeline.max).toFixed(4);
