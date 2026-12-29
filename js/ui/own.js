// "My own": give the app any file or text and it becomes a lesson. This file is the page where that happens, plus the
// student's saved lessons. js/learn/read.js gets the words out of files; js/learn/own.js decides what the AI is asked.
import { $, el } from './dom.js';
import { library } from '../learn/library.js';
import { LOOKS } from '../learn/catalog.js';
import { JOBS, LEVELS, passages, fit, stretches, size } from '../learn/own.js';
import { call } from '../tutor/server.js';
const DRAFT = 'modelroom:draft', PIC = '\u0001';
const draft = { get() { try { return localStorage.getItem(DRAFT) || ''; } catch { return ''; } }, set(v) { try { v ? localStorage.setItem(DRAFT, v.slice(0, 300000)) : localStorage.removeItem(DRAFT); } catch { /* full or private */ } } };
const base64 = b => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = bad; r.readAsDataURL(b); });
const stop = say => Object.assign(new Error(say), { code: 'say', say });

export class Own {
  constructor(app) { this.app = app; this.files = []; this.job = null; this.n = 0; }
  async load() { await library.open(); for (const r of library.list()) this.shelve(r); this.build(); }
  shelve(r) { const look = LOOKS[[...r.id].reduce((a, c) => a + c.charCodeAt(0), 0) % LOOKS.length], C = this.app.catalog; C.byId.set(r.id, { id: r.id, title: r.title, subject: r.subject, level: 'own', levelName: 'My own', grade: r.grade, course: '', parts: r.parts.map(p => p.title), chapters: r.parts.map((_, i) => `c${i + 1}`), scene: r.scene, own: true, look: r.scene ? C.scenes[r.scene] : { backdrop: look[0], tone: 'light', accent: look[1] } }); }
  text(r, i) { return r.topic ? '' : r.parts[i].from.map(k => r.passages[k]).join('\n\n'); }
  excerpt(id, i) { const r = library.get(id); return r && !r.topic && r.parts[i] ? this.text(r, i).slice(0, 9000) : undefined; }

  // ---- asking the AI: in this page inside Claude, or through server.mjs -----------------
  async run(job, args, { S = null, scene, stage, signal } = {}) {
    const sample = await Promise.race([this.app.sample, new Promise(r => setTimeout(() => r(null), 70000))]); if (!sample) throw Object.assign(new Error('no sample'), { code: 'none' });
    if (sample.server) { if (args.images) args = { images: await Promise.all(args.images.map(base64)) }; const r = await call('own', { job, args, scene }, v => v.stage && stage?.(v.stage), signal); if (r.nothing) throw stop(r.nothing); return r.result; }
    const ask = async (p, { images, plain } = {}) => { const o = { cache: false, signal, ...(images ? { images } : {}) }; if (!plain) return sample.json(p, o); const r = await sample(p, o); return r.text; };
    try { return await JOBS[job](ask, args, S, stage); } catch (e) { throw e?.code === 'nothing' ? stop(e.say) : e; }
  }
  async pictures() { const s = await this.app.sample; if (!s) return 0; if (s.server) return 4; return Math.min(4, (await s.limits().catch(() => null))?.images?.maxCount || 0); }
  async chapter(id, i, stage) {
    const r = library.get(id), S = r.scene ? await this.app.json(`scenes/${r.scene}.json`) : null, c = await this.run('chapter', { grade: r.grade, topic: r.topic, title: r.title, subject: r.subject, covers: r.parts[i].covers, parts: r.parts.map(p => p.title), i, text: this.text(r, i) }, { S, scene: r.scene, stage });
    if (!library.get(id)) throw Object.assign(new Error('deleted'), { code: 'cancelled' }); r.chapters[`c${i + 1}`] = c; await library.put(r); return c;
  }
  async forget(id, c) { const r = library.get(id); delete r.chapters[c]; await library.put(r); }

  // ---- the page -----------------------------------------------------------------------------
  build() {
    const add = fs => { for (const f of fs) this.add(f); }, box = this.box = el('textarea', { id: 'ownText', rows: 6, placeholder: 'Paste your notes, an article or a whole chapter. Or just type a topic, such as “how vaccines work”.', 'aria-label': 'Text or topic to learn' }); box.value = draft.get();
    const pick = el('input', { type: 'file', multiple: true, id: 'ownFile', class: 'sr', 'aria-label': 'Choose files', onchange: () => { add([...pick.files]); pick.value = ''; } });
    this.chips = el('ul', { class: 'files', 'aria-label': 'Your files' }); this.level = el('div', { class: 'pickone', role: 'group', 'aria-label': 'Teach it for' }); this.foot = el('div', { class: 'make' });
    const drop = el('div', { class: 'drop' }, box, el('div', { class: 'dropfoot' }, el('button', { type: 'button', class: 'soft', onclick: () => pick.click() }, 'Choose files'), pick, el('span', { class: 'quiet', text: 'or drop them here: PDF, Word, PowerPoint, Excel, photos, e-books, web pages, code' })));
    box.addEventListener('input', () => { clearTimeout(this.saving); this.saving = setTimeout(() => draft.set(box.value), 400); if (this.error) { this.error = ''; this.draw(); } });
    box.addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length && !e.clipboardData.getData('text/plain')) { e.preventDefault(); add(fs); } });
    const here = e => this.app.saved.by === 'own' && document.body.classList.contains('home') && [...(e.dataTransfer?.types || [])].includes('Files'); let away;
    addEventListener('dragover', e => { if (!here(e)) return; e.preventDefault(); drop.classList.add('over'); clearTimeout(away); away = setTimeout(() => drop.classList.remove('over'), 200); }); addEventListener('drop', e => { if (!here(e)) return; e.preventDefault(); add([...e.dataTransfer.files]); });
    this.mine = el('section', { 'aria-label': 'Your lessons' }); $('#own').replaceChildren(drop, this.chips, this.level, this.foot, this.mine); this.draw();
  }
  get grade() { return this.app.saved.ownFor || this.app.catalog.byLevel.get(this.app.saved.grade)?.band || 'high'; }
  draw() { // everything but the text box, which must keep what is being typed
    const { app } = this, at = document.activeElement?.dataset?.f, busy = !!this.job, off = app.canWrite === false;
    this.chips.replaceChildren(...this.files.map(f => el('li', { class: f.error ? 'bad' : '' }, el('b', { text: f.name }), el('span', { text: f.error || f.stage || this.about(f) }), el('button', { type: 'button', 'aria-label': `Remove ${f.name}`, disabled: busy, onclick: () => { this.files = this.files.filter(x => x !== f); this.draw(); this.box.focus(); } }, '×'))));
    this.level.replaceChildren(el('b', { text: 'Teach it for' }), ...Object.entries(LEVELS).map(([id, t]) => el('button', { type: 'button', disabled: busy, 'data-f': `lv${id}`, 'aria-pressed': String(this.grade === id), onclick: () => { app.saved.ownFor = id; app.remember(); this.draw(); } }, t))); this.box.disabled = busy;
    this.foot.replaceChildren(...[this.error && el('p', { class: 'say', role: 'alert', text: this.error }),
      off ? el('p', { class: 'say', text: 'Making a lesson needs AI, and it is not available on this page right now. Open the page inside Claude and sign in, or run the app with an API key.' })
        : busy ? [el('p', { role: 'status', text: this.job.stage }), el('div', { class: 'busybar', 'aria-hidden': 'true' }), el('p', { class: 'quiet', text: 'This can take a few minutes. Keep this page open.' }), el('button', { type: 'button', class: 'soft', 'data-f': 'stop', onclick: () => this.job.ac.abort() }, 'Stop')] : el('button', { type: 'button', class: 'go', 'data-f': 'make', onclick: () => this.make() }, 'Teach me this'),
      el('p', { class: 'small quiet', text: `Files are opened on your device. Their words, and any photos or scanned pages, are sent to the AI to write the lesson, so leave out anything private. Pictures inside documents are skipped. ${library.lasts ? 'Lessons are saved in this browser only.' : 'This browser is not letting the page save, so lessons will be gone when you close it.'}` })].flat().filter(Boolean));
    const L = library.list(); this.mine.replaceChildren(...(L.length ? [el('h2', { text: 'Your lessons' }), el('ul', {}, L.map(r => { const li = app.tile(app.catalog.byId.get(r.id), false, 'h3'); li.append(el('div', { class: 'under' }, r.rest && !busy && el('button', { type: 'button', class: 'link', onclick: () => this.more(r) }, 'Make a lesson from the rest'), el('button', { type: 'button', class: 'link', 'aria-label': `Delete ${r.title}`, 'data-f': `d${r.id}`, onclick: () => this.remove(r) }, this.sure === r.id ? 'Yes, delete it' : 'Delete'))); return li; }))] : []));
    if (at) $(`#own [data-f="${at}"]`)?.focus({ preventScroll: true });
  }
  about(f) { const n = f.text.replaceAll(PIC, '').trim(), w = n && `about ${Math.max(1, Math.round(size(n) / 6)).toLocaleString('en-US')} words`, p = f.pics.length && `${f.pics.length === 1 ? '1 picture' : `${f.pics.length} pictures`} for the AI to read`; return `Ready: ${[w, p].filter(Boolean).join(' and ')}.${f.note ? ` ${f.note}` : ''}`; }
  async add(file) {
    if (this.job) return; const f = { name: file.name || 'Pasted picture', stage: 'Reading…' }; this.error = ''; this.files.push(f); this.draw(); let t = 0;
    const { readFile, ReadError } = await import('../learn/read.js');
    f.ready = readFile(file, s => { f.stage = s; if (Date.now() - t > 120) { t = Date.now(); this.draw(); } }).then(r => Object.assign(f, r), e => { if (!(e instanceof ReadError)) console.warn('file', e); f.error = e instanceof ReadError ? e.message : 'This file could not be read. Try saving it as a PDF, or paste the text.'; }).then(() => { f.stage = ''; this.draw(); this.app.announce(f.error ? `${f.name}: ${f.error}` : `${f.name} is ready.`); });
  }
  async remove(r) { if (this.sure !== r.id) { this.sure = r.id; this.draw(); clearTimeout(this.calm); this.calm = setTimeout(() => { this.sure = null; this.draw(); }, 5000); return; } this.sure = null; const { app } = this, s = app.saved; await library.drop(r.id); app.catalog.byId.delete(r.id); delete app.files[r.id]; if (app.lesson?.id === r.id) { app.lesson = null; app.rail.lesson = null; } s.done = s.done.filter(k => !k.startsWith(`${r.id}/`)); for (const k of ['scores', 'tests', 'at', 'notes']) delete s[k][r.id]; app.remember(); this.draw(); app.announce('Lesson deleted.'); }

  // ---- from text to a lesson --------------------------------------------------------------------
  async make() {
    const typed = this.box.value.trim(), files = this.files.filter(f => !f.error), fail = t => { this.error = t; this.draw(); }; if (this.job) return;
    if (!typed && !files.length) { fail(this.files.length ? 'That file could not be read. Add a different one, or paste some text.' : 'Add a file, paste some text, or type a topic first.'); return this.box.focus(); }
    if (/^https?:\/\/\S+$/.test(typed) && !files.length) return fail('Links cannot be opened from here. Open the page yourself, copy its text and paste it in, or save it as a PDF and add that.');
    await this.work(async (stage, signal) => {
      await Promise.all(files.map(f => f.ready)); const ok = files.filter(f => !f.error); if (!ok.length && !typed) throw stop('That file could not be read. Add a different one, or paste some text.');
      const pics = ok.reduce((a, f) => a + f.pics.length, 0), per = pics ? await this.pictures() : 0; let seen = 0; if (pics && !per) throw stop('Photos and scanned pages cannot be read on this page. Remove them, or paste their text.');
      const parts = [];
      for (const f of ok) {
        f.seen ??= []; while (f.seen.length < f.pics.length) { const k = f.seen.length, some = f.pics.slice(k, k + per); stage(pics === 1 ? 'Reading your picture…' : `Reading pictures, ${seen + 1} to ${seen + some.length} of ${pics}…`); const t = await this.run('look', { images: some }, { signal }); f.seen.push(t, ...some.slice(1).map(() => '')); seen += some.length; } // kept, so trying again does not read them twice
        let k = 0; const t = f.text.replaceAll(PIC, () => f.seen[k++] || ''); if (t.trim()) parts.push([f.name, t]);
      }
      if (typed) parts.push(['Pasted text', typed]); if (!parts.length) throw stop('There were no words to read in that. Try a clearer photo, or paste the text.');
      const topic = !ok.length && typed.split(/\s+/).length < 25 && typed.length < 400; return this.plan({ text: parts.length > 1 ? parts.map(([n, t]) => `=== ${n} ===\n${t}`).join('\n\n') : parts[0][1], topic, grade: this.grade }, stage, signal);
    }, () => { this.files = []; this.box.value = ''; clearTimeout(this.saving); draft.set(''); });
  }
  more(r) { return this.work((stage, signal) => this.plan({ text: r.rest, topic: false, grade: r.grade, name: r.title }, stage, signal), async () => { delete r.rest; await library.put(r); }); }
  async work(f, after) {
    const { app } = this, job = this.job = { stage: 'Getting ready…', ac: new AbortController() }; this.error = ''; this.draw(); const stage = t => { job.stage = t; if (!job.ac.signal.aborted) this.draw(); };
    try { const r = await f(stage, job.ac.signal); if (job.ac.signal.aborted) throw Object.assign(new Error('stopped'), { code: 'cancelled' }); await library.put(r); this.shelve(r); await after(); this.job = null; this.draw();
      app.announce(`${r.title} is ready.`); if (location.hash === '#own') { app.fresh = r.id; location.hash = r.id; } // open it, unless the student has gone elsewhere
    } catch (e) { this.job = null; if (!job.ac.signal.aborted) { console.warn('own', e?.code || e?.message); this.error = e?.say || app.why(e); } this.draw(); }
  }
  async plan({ text, topic, grade, name }, stage, signal) {
    const [list, rest] = topic ? [[text], []] : fit(passages(text)), pieces = topic ? [[0, 1]] : stretches(list), parts = []; let first = null;
    for (const [k, [from, to]] of pieces.entries()) {
      stage(pieces.length > 1 ? `Planning the chapters, part ${k + 1} of ${pieces.length}…` : 'Planning the chapters…'); let p;
      try { p = await this.run('plan', { grade, topic, list: list.slice(from, to), from, part: k, parts: pieces.length, before: parts.map(x => x.title) }, { signal }); } catch (e) { if (e?.code === 'say' && pieces.length > 1) { this.lastNo = e; continue; } throw e; } // one part of a long text may hold nothing to teach
      first ??= p; parts.push(...p.chapters);
    } if (!first) throw this.lastNo;
    return { id: `own-${Date.now().toString(36)}`, at: Date.now(), title: name ? `${name}, continued`.slice(0, 110) : first.title, subject: first.subject, summary: first.summary, grade, topic, scene: first.scene, passages: topic ? [] : list, parts, chapters: {}, ...(rest.length ? { rest: rest.join('\n\n') } : {}) };
  }
  async judge(L, c, answer) { return this.run('judge', { grade: L.grade, title: c.title, notes: c.notes, answer }); }
}
