import { Stage } from './engine/stage.js';
import { MODELS } from './models/index.js';
import { Rail } from './ui/rail.js';
import { PASS } from './learn/quiz.js';
import { Catalog, shelf } from './learn/catalog.js';
import { library } from './learn/library.js';
import { writeChapter } from './learn/writer.js';
import { connected, call } from './tutor/server.js';
import { Own } from './ui/own.js';
import { Hud } from './ui/hud.js';
import { Tutor } from './tutor/tutor.js';
import { LOOKS, lookOf, lessonColors } from './ui/themes.js';
import { COVERS, coverOf } from './ui/binders.js';
import { ART, ICON, picture } from './ui/art.js';
import { $, el, fmt, icon } from './ui/dom.js';

// Topic addresses from before topics were split by grade.
const MOVED = { heart: 'cardiac-physiology', orbit: 'gravity-orbits', molecule: 'molecular-shape', surface: 'multivariable-calculus' };
const OLD = { elementary: 'grade-4', middle: 'grade-7', high: 'grade-10', university: 'year-1' };
const BASICS = [['Drag', 'to turn the model'], ['Scroll or pinch', 'to zoom in'], ['Tap a dot', 'to learn about a part']];
const KEYS = [['Next or previous chapter', '] and ['], ['Play or pause', 'Space'], ['Pull apart', 'E'], ['Cross-section', 'X'], ['Layers', '1 to 9'], ['All labels', 'L'], ['Pin a note', 'N'], ['Reset the view', 'R'], ['Ask the tutor', 'T'], ['Hide or show the lesson', 'H'], ['Hide or show controls', 'C'], ['Turn the model (canvas focused)', 'Arrows'], ['Zoom', '+ and −'], ['This list', '?']];
const store = { get() { try { return JSON.parse(localStorage.getItem('modelroom')) || {}; } catch { return {}; } }, set(v) { try { localStorage.setItem('modelroom', JSON.stringify(v)); } catch { /* private mode */ } } };

const SPLIT = matchMedia('(min-width:561px) and (max-width:980px) and (max-height:560px)'), NIGHT = matchMedia('(prefers-color-scheme:dark)');
const SUN = ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2.5v2', 'M12 19.5v2', 'M2.5 12h2', 'M19.5 12h2', 'M5.3 5.3l1.4 1.4', 'M17.3 17.3l1.4 1.4', 'M5.3 18.7l1.4-1.4', 'M17.3 6.7l1.4-1.4'], PALETTE = ['M12 3a9 9 0 1 0 0 18c1.4 0 2-.9 2-1.8 0-1.3-1-1.6-1-2.7 0-.9.7-1.5 1.7-1.5H17a4 4 0 0 0 4-4c0-4.5-4-8-9-8z', 'M7.5 12h.01', 'M9.5 7.8h.01', 'M14.5 7.8h.01'], MOON = 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z';

class App {
  saved = { grade: null, done: [], notes: {}, at: {}, scores: {}, tests: {}, labels: false, still: null, theme: 'auto', look: 'classic', lesson: null, ...store.get() };
  measures = null; mt = 0; side = 'controls';
  get formal() { return ['high', 'university'].includes(this.lesson?.grade); }

  async start() {
    document.querySelectorAll('.theme').forEach(b => b.addEventListener('click', () => this.setTheme(this.dark ? 'light' : 'dark'))); NIGHT.addEventListener('change', () => this.paint()); this.paint();
    this.catalog = new Catalog(await this.json('topics/index.json')); this.topics = this.catalog.topics; this.files = {}; this.writing = new Map(); this.saved.grade = OLD[this.saved.grade] || this.saved.grade;
    this.canWrite = null; this.sample = Promise.resolve(window.claude?.use?.('sample')).catch(() => null).then(async s => s || (await connected ? { server: true } : null)).then(s => { this.canWrite = !!s; if (this.own?.box) this.own.draw(); if (this.rail?.lesson?.written && !document.body.classList.contains('home') && !this.rail.chapter.notes) this.rail.render(); return s; });
    this.own = new Own(this); await this.own.load(); // before the stage exists, so nothing can be opened halfway through starting
    for (const [a, b] of Object.entries(MOVED)) if (this.saved.notes[a]) { (this.saved.notes[b] ??= []).push(...this.saved.notes[a]); delete this.saved.notes[a]; }
    try {
      this.stage = new Stage({ canvas: $('#canvas'), overlay: $('#pins'), onSelect: p => this.select(p), onHotspot: (h, b) => this.openCard(h, b), onFrame: L => this.frame(L), onAnnotate: (h, e) => this.writeNote(h, e), onHover: (p, x, y) => this.tip(p, x, y) });
    } catch { $('#loading p').textContent = 'This browser cannot draw 3D (WebGL is off). Try another browser, or turn on hardware acceleration.'; document.body.classList.add('busy'); return; }
    this.stage.reducedOverride = this.saved.still; this.motion(); this.stage.motion.addEventListener('change', () => this.motion());
    this.rail = new Rail(this); this.hud = new Hud(this); this.tutor = new Tutor(this);
    const lv = (l, t) => el('button', { type: 'button', 'data-g': l.id, 'aria-label': l.name, onclick: () => { $('#find').value = ''; const there = location.hash === `#${l.id}`; this.jump = innerWidth <= 600; if (there) this.route(); else location.hash = l.id; } }, t), school = this.catalog.levels.filter(l => l.id.startsWith('grade')), uni = this.catalog.levels.filter(l => l.id.startsWith('year')), ap = this.catalog.byLevel.get('ap');
    $('#grades').replaceChildren(el('div', { role: 'group', 'aria-label': 'School grades' }, el('b', { text: 'Grade' }), el('div', { class: 'nums' }, school.map(l => lv(l, l.name.slice(6))))), el('div', { role: 'group', 'aria-label': 'University years' }, el('b', { text: 'University' }), el('div', { class: 'nums years' }, uni.map(l => lv(l, l.name)))), el('div', { role: 'group', 'aria-label': 'Advanced Placement' }, el('b', { text: 'AP' }), el('div', { class: 'nums one' }, lv(ap, 'AP courses'))));
    document.querySelectorAll('[data-by]').forEach(b => b.addEventListener('click', () => { $('#find').value = ''; const to = b.dataset.by === 'own' ? 'own' : b.dataset.by === 'course' ? 'courses' : this.saved.grade || 'topics'; if (b.dataset.by === 'grade') { this.saved.by = 'grade'; this.course = null; } if (location.hash === `#${to}`) this.route(); else location.hash = to; }));
    $('#find').addEventListener('input', () => this.list());
    $('#back').addEventListener('click', () => this.home());
    document.querySelectorAll('[data-side]').forEach(b => b.addEventListener('click', () => this.showSide(b.dataset.side)));
    document.querySelectorAll('[data-tab]').forEach(b => b.tagName === 'BUTTON' && b.addEventListener('click', () => this.tab(b.dataset.tab)));
    $('#helpBtn').addEventListener('click', () => this.help()); document.querySelectorAll('.looks').forEach(b => { b.prepend(icon(PALETTE)); b.addEventListener('click', () => this.themes()); });
    addEventListener('keydown', e => this.key(e)); let slim = this.narrow; addEventListener('resize', () => { this.layout(); if (slim !== this.narrow) { slim = this.narrow; if (this.rail.lesson && !document.body.classList.contains('home')) this.rail.render(); } });
    addEventListener('hashchange', () => this.route());
    document.body.classList.toggle('labels', !!this.saved.labels);
    this.showSide('controls'); this.tab('lesson');
    await this.route();
  }
  // The address decides the screen: #fractions opens that topic, #middle lists a grade's topics. So the browser's Back works.
  route() {
    let id = location.hash.slice(1); id = MOVED[id] || OLD[id] || id; if (this.catalog.byId.has(id)) return this.open(id); this.binder = null;
    if (this.catalog.byBinder.has(id)) { this.binder = this.catalog.byBinder.get(id); this.saved.grade = this.binder.level.id; this.saved.by = 'grade'; this.course = null; this.from = id; $('#find').value = ''; this.remember(); this.showHome(); return scrollTo(0, 0); }
    if (this.catalog.byLevel.has(id)) { this.saved.grade = id; this.saved.by = 'grade'; this.course = null; this.from = id; this.remember(); }
    else if (id.startsWith('own')) { this.saved.by = 'own'; this.course = null; this.from = 'own'; this.remember(); if (id !== 'own') history.replaceState(null, '', '#own'); }
    else if (id === 'courses' || this.catalog.byCourse.has(id)) { this.saved.by = 'course'; this.course = this.catalog.byCourse.get(id) || null; this.from = id; this.remember(); }
    return this.showHome();
  }
  home() { // back to the list you came from, if this topic is in it; otherwise to the topic's own binder
    this.want = null; // a topic still on its way must not open over the list
    const t = this.lesson && this.catalog.byId.get(this.lesson.id), c = this.catalog.byCourse.get(this.from), here = !t || t.own || $('#find').value.trim() || (c && c.name === t.course);
    location.hash = (here && this.from) || t?.binder?.key || this.saved.grade || 'topics';
  }
  // ---- binders: a whole subject in teaching order ------------------------------
  passed(t) { return this.saved.scores[t.id]?.best >= PASS; }
  // What to study next: the first topic after this one with no final test yet, then any that was skipped, then those below the pass mark.
  after(b, t = null) {
    const ts = b.choose && t ? t.part.topics : b.topics, i = ts.indexOf(t), turn = [...ts.slice(i + 1), ...ts.slice(0, Math.max(i, 0))]; return turn.find(x => !this.saved.scores[x.id]) || turn.find(x => !this.passed(x)) || null;
  }
  upNext() { const t = this.lesson && this.catalog.byId.get(this.lesson.id); return t?.binder && !this.catalog.byCourse.has(this.from) ? { binder: t.binder, topic: this.after(t.binder, t) } : null; }
  cover(b) {
    const n = b.topics.filter(t => this.passed(t)).length, c = COVERS[coverOf(b)], of = b.topics.length, things = b.level.id === 'ap' ? 'units' : 'topics';
    return el('li', {}, el('a', { class: 'binder', href: `#${b.key}`, style: `--k:${c.color}` }, icon(c.icon), el('span', { class: 'name', text: b.short }), el('span', { class: 'sum', text: n ? `${n} of ${of} ${things} done` : `${of} ${of === 1 ? things.slice(0, -1) : things}` }), el('span', { class: 'fill', 'aria-hidden': 'true' }, el('i', { style: `width:${n / of * 100}%` }))));
  }
  inside(b) { // one binder, opened
    const n = b.topics.filter(t => this.passed(t)).length, of = b.topics.length, next = !b.choose && this.after(b), begun = b.topics.some(t => ['on', 'done'].includes(this.state(t)?.[0])), named = b.parts.some(p => p.name && !/^(Quarter|Semester) /.test(p.name)); let i = 0;
    const head = el('div', { class: 'open', style: `--k:${COVERS[coverOf(b)].color}` },
      el('p', { text: b.choose ? 'Choose your language.' : `${n ? `${n} of ${of}` : of} ${b.level.id === 'ap' ? 'units' : 'topics'}${n ? ' done' : ''}.${n || begun ? '' : named ? ' Each part is in the order it is taught.' : ' They are in the order a class would usually teach them.'}` }), n > 0 && el('progress', { max: of, value: n, 'aria-label': 'Topics done' }),
      next ? el('a', { class: 'go', href: `#${next.id}` }, `${begun ? 'Continue' : 'Start'}: ${next.title}`) : !b.choose && el('p', { class: 'say ok', text: 'You have mastered everything in this binder.' }));
    return [head, ...b.parts.map(p => el('section', { 'aria-label': p.name || b.title }, p.name && el('h2', { text: p.name }), el('ol', { class: 'path', start: i + 1 }, p.topics.map(t => { const q = this.state(t), ok = this.passed(t); i++;
      return el('li', {}, el('a', { href: `#${t.id}`, class: t === next ? 'next' : '', 'aria-current': t === next ? 'step' : null }, el('span', { class: `dot ${ok ? 'ok' : ''}`, 'aria-hidden': 'true' }, ok ? icon('M5 12.5l4.5 4.5L19 7.5') : String(i)), el('span', { class: 'words' }, el('span', { class: 'name', text: t.title }), el('span', { class: 'sum', text: t.parts.join(', ') }), q && q[0] !== 'ready' && el('span', { class: `state ${q[0]}`, text: q[1] })))); }))))];
  }
  state(t) {
    const d = t.chapters.filter(c => this.saved.done.includes(`${t.id}/${c}/practice`)).length, s = this.saved.scores[t.id]?.best, begun = d || this.saved.done.some(k => k.startsWith(`${t.id}/`));
    return s >= PASS ? ['done', `Mastered, ${s}%`] : s !== undefined ? ['on', `Best final: ${s}%`] : begun ? ['on', `${d} of ${t.chapters.length} chapters done`] : t.ready ? ['ready', 'Ready'] : null;
  }
  showHome() {
    this.want = null;
    if (this.lesson) this.closeCard(false); this.stage.paused = true; const was = !document.body.classList.contains('home');
    document.body.classList.remove('wide', 'busy', 'plain'); document.body.classList.add('home'); this.paint();
    document.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === this.saved.grade)); this.list();
    if (this.jump) { this.jump = false; $('#gradeTitle').scrollIntoView({ behavior: this.stage.reduced ? 'auto' : 'smooth', block: 'start' }); } // on a phone the topics start below the fold
    if (was && this.lesson) $('#homeTitle').focus({ preventScroll: true });
  }
  tile(t, where, h = 'h4') {
    const q = this.state(t), k = t.look;
    return el('li', {}, el('a', { href: `#${t.id}`, style: `--c:${k.backdrop};--a:${k.accent}` }, t.scene && el('img', { src: `scenes/thumbs/${t.scene}.webp`, alt: '', loading: 'lazy', width: 88, height: 88 }),
      el('span', { class: 'words' }, where && el('span', { class: 'subject', text: `${t.level === 'ap' ? t.subject : `${t.levelName}, ${t.course}`}` }), el(h, { class: 'name', text: t.title }), el('span', { class: 'sum', text: t.parts.join(', ') }), q && el('span', { class: `state ${q[0]}`, text: q[1] }))));
  }
  list() { // cards come in one after another when the list changes, but not on every letter typed in the search box
    const box = $('#topics'), sig = [this.saved.by, this.course?.id, this.saved.grade, this.binder?.key, !!$('#find').value.trim()].join(), on = sig !== this.listed; this.listed = sig;
    const heads = [$('#gradeTitle'), $('#listNote'), $('#subjects')]; for (const x of [box, ...heads]) x.classList.remove('enter'); this.fill();
    if (on) { [...box.querySelectorAll('li,h2,h3')].forEach((x, i) => x.style.setProperty('--i', Math.min(i, 16))); void box.offsetWidth; for (const x of [box, ...heads]) x.classList.add('enter'); }
  }
  fill() { // one level, one course, all courses, or search results
    const own = this.saved.by === 'own', find = !own && $('#find').value.trim(), C = this.catalog, L = C.byLevel.get(this.saved.grade), box = $('#topics'), G = $('#gradeTitle'), chips = $('#subjects'), note = $('#listNote'), byCourse = this.saved.by === 'course';
    const b = !own && !byCourse && !find && this.binder; document.body.classList.toggle('inbinder', !!b); $('#homeTitle').textContent = b ? b.title : own ? 'What do you want to learn?' : byCourse ? 'What course are you taking?' : 'What grade are you in?'; $('#grades').hidden = byCourse || own || !!b; $('#search').hidden = $('#tryOwn').hidden = own || !!b; $('#own').hidden = !own; document.querySelectorAll('[data-by]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.by === (own ? 'own' : byCourse ? 'course' : 'grade'))));
    chips.replaceChildren(); chips.className = ''; note.textContent = ''; if (own) { G.textContent = ''; this.own.draw(); return box.replaceChildren(); }
    const link = (c, on) => el('a', { href: `#${c.id}`, class: 'chip', 'aria-current': on ? 'page' : null, onclick: () => { $('#find').value = ''; if (location.hash === `#${c.id}`) this.route(); } }, c.name);
    if (find) {
      const hits = C.search(find), found = C.findCourses(find); G.textContent = hits.length ? `${hits.length} ${hits.length === 1 ? 'topic' : 'topics'} for “${find}”` : `No topic matches “${find}”`; if (!hits.length) note.textContent = 'Try a shorter word, such as “fractions” or “war”.'; else if (hits.length > 60) note.textContent = 'Showing the first 60.';
      if (found.length) chips.replaceChildren(el('b', { text: found.length === 1 ? 'Course' : 'Courses' }), ...found.map(c => link(c)));
      return box.replaceChildren(el('ul', {}, hits.slice(0, 60).map(t => this.tile(t, true))));
    }
    if (byCourse && !this.course) { G.textContent = ''; return box.replaceChildren(el('div', { class: 'fields' }, C.fields.map(f => el('section', { 'aria-label': f }, el('h2', { text: f }), el('ul', {}, C.courses.filter(c => c.field === f).map(c => el('li', {}, el('a', { href: `#${c.id}` }, el('span', { text: c.name }), el('small', { text: `${c.topics.length} ${c.topics.length === 1 ? 'topic' : 'topics'}` }))))))))); }
    if (byCourse) {
      const c = this.course, parts = new Map(); for (const t of c.topics) { const k = t.level === 'ap' ? t.subject : t.levelName; parts.set(k, [...(parts.get(k) || []), t]); }
      G.textContent = c.name; note.textContent = `${c.topics.length} ${c.topics.length === 1 ? 'topic' : 'topics'}, in order from the earliest level.`;
      chips.replaceChildren(el('a', { href: '#courses', class: 'chip all' }, 'All courses'), el('b', { text: c.field }), ...C.courses.filter(x => x.field === c.field).map(x => link(x, x === c))); const now = chips.querySelector('[aria-current]'); chips.scrollLeft = now.offsetLeft - chips.offsetLeft - 80;
      return box.replaceChildren(...[...parts].map(([k, ts]) => el('section', { 'aria-label': k }, el('h3', { text: k }), el('ul', {}, ts.map(t => this.tile(t))))));
    }
    if (!L) { G.textContent = ''; return box.replaceChildren(); }
    if (b) { G.textContent = ''; chips.replaceChildren(el('a', { href: `#${L.id}`, class: 'chip all' }, L.id === 'ap' ? 'All AP courses' : `All ${L.name} binders`)); return box.replaceChildren(...this.inside(b)); }
    const AP = L.id === 'ap'; G.textContent = AP ? 'AP courses' : L.name.startsWith('Year') ? `University, ${L.name.toLowerCase()}` : L.name;
    note.textContent = AP ? 'Choose a course. Its binder takes you through every unit in order. Based on College Board’s published outlines; this app is not connected with College Board.' : 'Choose a binder. It takes you through the whole year, one topic at a time, in the order a class would usually teach it.';
    const shelf = bs => el('ul', { class: 'shelf' }, bs.map(x => this.cover(x)));
    box.replaceChildren(...(AP ? C.fields.map(f => [f, L.binders.filter(x => x.field === f)]).filter(x => x[1].length).map(([f, bs]) => el('section', { 'aria-label': f }, el('h3', { text: f }), shelf(bs))) : [shelf(L.binders)]));
  }
  // ---- chapters Claude writes on demand --------------------------------------
  async write(i, L = this.lesson) {
    const c = L.chapters[i], key = `${L.id}/${c.id}/w`, T = this.catalog.byId.get(L.id); if (c.notes || (this.writing.get(key) && !this.writing.get(key).error)) return;
    const job = { stage: 'Asking Claude…' }, draw = () => { if (this.rail.lesson === L && !document.body.classList.contains('home') && (this.rail.i === i || this.rail.view === 'final')) this.rail.render(); }; this.writing.set(key, job); draw();
    try {
      const step = stage => { job.stage = stage; draw(); }, sample = T.own || await Promise.race([this.sample, new Promise(r => setTimeout(() => r(null), 70000))]); if (!sample) throw Object.assign(new Error('no sample'), { code: 'none' });
      const chapter = T.own ? await this.own.chapter(L.id, i, step) : sample.server ? (await call('write', { topic: L.id, chapter: i }, v => v.stage && step(v.stage))).chapter : await writeChapter(p => sample.json(p, { cache: false }), T, i, L.plain ? null : L, step);
      Object.assign(c, chapter); if (!T.own) job.kept = shelf.write(L.id, c.id, chapter); this.writing.delete(key);
      if (this.rail.lesson === L && this.rail.i === i && !document.body.classList.contains('home')) { this.rail.go(i, 'try', false); this.announce(`${c.title} is ready.`); } else draw();
    } catch (e) {
      console.warn('chapter', e?.code || e?.message); job.error = this.why(e); draw(); return e?.code || 'error';
    }
  }
  why(e) { return { not_granted: 'Claude was not allowed to write this. Try again and choose Allow when Claude asks.', rate_limited: 'You have reached a usage limit for now. Wait a while, then try again.', daily_limit: 'This site has reached its AI limit for today. Try again tomorrow.', bad_key: 'This site’s API key was not accepted. Whoever runs the site needs to check it.', refused: 'The AI declined to teach this. Try different material.', images_unavailable: 'Photos cannot be read on this page. Paste the text instead.', image_rejected: 'One of the pictures could not be read. Remove it, or try a clearer one.', prompt_too_large: 'That was too much at once. Try a shorter part.', session_expired: 'Sign in to Claude again, then try again.', sampling_disabled: 'Claude is not available for this account.', none: 'Claude is not available on this page right now.' }[e?.code] || 'Something went wrong while writing, and nothing was saved. Try again.'; }
  async writeAll(list) { const L = this.lesson; for (const i of list) { const bad = await this.write(i, L); if (bad) { if (this.rail.lesson === L && this.rail.view === 'final') this.rail.go(i); return; } } }
  rewrite(i) {
    const L = this.lesson, c = L.chapters[i]; if (L.own) this.own.forget(L.id, c.id); else shelf.drop(L.id, c.id); for (const k of ['goal', 'notes', 'example', 'words', 'practice', 'test', 'quotes', 'checks', 'games']) delete c[k]; this.rail.reset(c); c.activity = {}; delete this.saved.tests[L.id]; delete this.rail.quiz[c.id];
    this.saved.done = this.saved.done.filter(k => !k.startsWith(`${L.id}/${c.id}/`)); this.rail.go(i); this.write(i, L);
  }
  coach() {
    const c = $('#coach'); if (this.saved.coached) return; c.hidden = false;
    c.replaceChildren(el('ul', {}, BASICS.map(([a, t]) => el('li', {}, el('b', { text: a }), ` ${t}`))), el('button', { type: 'button', class: 'go', text: 'Got it', onclick: () => { c.hidden = true; this.saved.coached = true; this.remember(); $('#canvas').focus(); } }));
  }
  async json(p) { const r = await fetch(p); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r.json(); }
  remember() { this.saved.lesson = this.lesson?.id; if (this.rail?.lesson && this.rail.lesson === this.lesson) this.saved.at[this.lesson.id] = [this.rail.i, this.rail.part]; store.set(this.saved); }

  async open(id) {
    const T = this.catalog.byId.get(id); if (!T) return; let L; const want = this.want = id;
    try { L = await (this.files[id] ??= Promise.all([T.ready ? (T.pack ? this.json(`topics/pack/${T.pack}.json`).then(p => p[id]) : this.json(`topics/${id}.json`)) : this.catalog.shell(T, T.own ? (t, c) => library.get(t).chapters[c] : shelf.read), this.json(`scenes/${T.scene || 'page'}.json`)]).then(([topic, scene]) => ({ ...scene, ...(T.scene ? {} : { look: { ...scene.look, ...T.look } }), ...topic, levelName: T.levelName, plain: !T.scene, own: !!T.own }))); } catch (e) { console.error(e); delete this.files[id]; document.body.classList.remove('home', 'wide'); document.body.classList.add('busy'); $('#loading').classList.remove('spin'); $('#loading p').textContent = 'This topic did not load. Go back and choose it again.'; return; }
    if (this.want !== want) return;
    document.body.classList.remove('home'); this.paint(L); this.stage.paused = L.plain; if (!L.own) this.saved.grade = L.level; document.body.classList.toggle('plain', L.plain);
    $('#back').textContent = T.binder && !this.catalog.byCourse.has(this.from) ? 'Binder' : 'All topics'; $('#whereSubject').textContent = L.title; $('#whereTitle').textContent = T.binder ? `${T.binder.title}, ${T.binder.topics.indexOf(T) + 1} of ${T.binder.topics.length}` : L.levelName; if (L.plain) $('#coach').hidden = true; else this.coach();
    if (L === this.lesson && !this.failed) { if (this.rail.lesson === L) { this.rail.go(this.rail.i, this.rail.part, false); this.stage.arrive(); } return; } // already loaded, or still loading
    this.closeCard(); this.lesson = L; this.measures = null; this.stage.timeMax = undefined; this.failed = false;
    document.body.classList.add('busy'); $('#loading p').textContent = L.plain ? 'Opening the lesson…' : 'Building the model…'; $('#loading').classList.add('spin');
    if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
    await new Promise(r => setTimeout(r, 40)); // let the backdrop paint before the heavy work
    try {
      const st = await this.stage.load(L, (await MODELS[L.model.type]()).default); if (!st || this.lesson !== L) return;
      st.subscribe(() => { this.hud.sync(); this.tutor.sees(); });
      $('#modelAlt').textContent = L.model.alt; $('#canvas').setAttribute('aria-label', `${L.title}. Interactive 3D model. Use the arrow keys to turn it.`);
      this.measures = this.stage.model.measure(st.live); this.stage.tint(this.dark && L.look.tone === 'light');
      this.hud.load(L); this.tutor.load(L); $('#q').placeholder = L.plain ? 'Ask about this chapter' : 'Ask about what you see'; this.side = L.plain ? 'tutor' : 'controls'; this.showSide(this.side); this.tab('lesson'); this.layout(); this.rail.load(L, this.saved.at[id]); this.stage.stepCamera && this.stage.fly && this.stage.stepCamera(1); this.stage.arrive();
      (this.saved.notes[id] || []).forEach(n => this.stage.addNote(n));
      document.body.classList.remove('busy'); if (this.fresh === id) { this.fresh = null; this.write(0, L); }
    } catch (e) { console.error(e); this.failed = true; $('#loading').classList.remove('spin'); $('#loading p').textContent = 'This model did not load. Go back and choose it again.'; }
  }

  frame(L) {
    if (!this.hud.L || this.hud.L !== this.lesson) return;
    const now = performance.now(), dt = now - this.mt; if (dt < 60) return; this.mt = now; // readouts at ~16 Hz are plenty
    this.measures = this.stage.model.measure({ ...L, selected: this.stage.store.target.selected });
    this.hud.frame(L, this.measures); this.rail.frame(L, this.measures, Math.min(.2, dt / 1000));
    if (this.cardRows) for (const [id, dd] of this.cardRows) { const t = fmt(this.measures[id]); if (dd.textContent !== t) dd.textContent = t; }
  }

  // ---- selecting and explaining -------------------------------------------
  select(part) {
    const st = this.stage.store; st.set({ selected: part });
    const judged = this.rail.pick(part); const pin = part && this.stage.pins.find(p => p.def.part === part);
    if (!part || judged) return this.closeCard(false);
    if (pin) this.openCard(pin.def, pin.el, false);
  }
  openCard(h, anchor, focus = true) {
    const st = this.stage.store; if (st.target.selected !== h.part) st.set({ selected: h.part });
    if (h.note === undefined && this.rail.pick(h.part)) return this.closeCard(false);
    this.openHotspot = h.id; this.cardFrom = anchor; this.tutor.sees();
    const rows = (h.measures || []).map(id => [id, el('dd', { text: fmt(this.measures[id]) })]); this.cardRows = rows;
    this.card(h.label, [
      el('p', { text: h.note ? h.note.text : this.formal ? h.text.formal : h.text.simple }),
      rows.length && el('dl', {}, rows.map(([id, dd]) => el('div', {}, el('dt', { text: this.measures[id]?.label }), dd))),
      el('footer', {}, h.note ? el('button', { type: 'button', text: 'Delete note', onclick: () => this.dropNote(h.note.id) }) : el('button', { type: 'button', text: 'Ask the tutor', onclick: () => { this.showSide('tutor'); this.closeCard(false); this.openHotspot = h.id; $('#q').value = `Tell me about the ${h.label.toLowerCase()}.`; $('#q').focus(); } })),
    ], focus);
    if (!focus) this.announce(`${h.label}. ${h.note ? h.note.text : this.formal ? h.text.formal : h.text.simple}`);
  }
  card(title, kids, focus) {
    const c = $('#card'), a = this.cardFrom?.getBoundingClientRect?.() || this.cardFrom, i = this.stage.insets, W = innerWidth, H = innerHeight;
    c.replaceChildren(el('header', {}, el('h3', { id: 'cardTitle', text: title }), el('button', { type: 'button', 'aria-label': 'Close', text: '×', onclick: () => this.closeCard() })), ...kids.filter(Boolean)); c.hidden = false;
    const w = c.offsetWidth, h = c.offsetHeight, x0 = a.left ?? W / 2, y0 = a.top ?? H / 2, gap = a.width ? 44 : 20; let x = x0 + gap; if (x + w > W - i.right - 8) x = x0 - w - 6;
    c.style.left = `${Math.max(i.left + 8, Math.min(W - i.right - w - 8, x))}px`; c.style.top = `${Math.max(64, Math.min(H - i.bottom - h - 8, y0 - 40))}px`;
    if (focus) c.querySelector('button').focus();
  }
  closeCard(refocus = true) {
    const c = $('#card'); if (!c.hidden) { const had = c.contains(document.activeElement); c.hidden = true; if (refocus && had) (this.cardFrom?.isConnected ? this.cardFrom : $('#canvas')).focus?.(); }
    this.cardRows = null; this.openHotspot = null; this.tutor?.sees();
  }
  tip(part, x, y) {
    const t = $('#tip'), h = part && $('#card').hidden && this.lesson.hotspots.find(h => h.part === part);
    // Naming parts on hover would give away an open pick challenge.
    const secret = this.rail.step.challenge?.type === 'pick' && !this.rail.done; t.hidden = !h || secret; if (t.hidden) return;
    const same = this.lesson.hotspots.filter(q => q.part === part); t.textContent = same.length > 1 ? (this.lesson.model.data?.routes?.find(r => r.id === part)?.name || h.label) : h.label; t.style.transform = `translate(${x + 14}px,${y + 14}px)`;
  }

  // ---- notes ----------------------------------------------------------------
  toggleNote(on = !this.stage.annotating, quiet = false) { this.stage.annotating = on; this.hud.sync(); if (!quiet) this.announce(on ? 'Click the model where the note should go.' : 'Notes off.'); $('#canvas').style.cursor = on ? 'crosshair' : ''; }
  writeNote(hit, e) {
    this.toggleNote(false); this.cardFrom = { left: e.clientX, top: e.clientY }; this.cardRows = null;
    const local = hit.object.worldToLocal(hit.point.clone()).toArray(), box = el('textarea', { id: 'noteText', rows: 3, maxlength: 240, 'aria-label': 'Note' });
    this.card('Write a note', [box, el('footer', {}, el('button', { type: 'button', text: 'Pin it', onclick: () => { const text = box.value.trim(); if (!text) return box.focus(); const n = { id: `n${Date.now()}`, part: hit.part, local, text }; (this.saved.notes[this.lesson.id] ??= []).push(n); this.remember(); this.stage.addNote(n); this.closeCard(); } }))]); box.focus();
  }
  dropNote(id) { this.saved.notes[this.lesson.id] = (this.saved.notes[this.lesson.id] || []).filter(n => n.id !== id); this.stage.removeNote(id); this.remember(); this.closeCard(); }

  // ---- layout and tools ------------------------------------------------------
  // Theme: follow the device unless the student chose one. Lessons that are dark by design (space, globes) stay dark in both.
  get dark() { return this.saved.theme === 'dark' || (this.saved.theme !== 'light' && NIGHT.matches); }
  setTheme(t) { this.saved.theme = t; this.remember(); this.paint(); this.announce(`${this.dark ? 'Dark' : 'Light'} theme`); }
  get look() { return lookOf(this.saved.look); }
  setLook(id) { this.saved.look = id; this.remember(); this.paint(); this.announce(`${LOOKS[id].name} theme`); }
  paint(L = document.body.classList.contains('home') ? null : this.lesson) {
    const root = document.documentElement, k = L && lessonColors(this.look, this.dark, L.look), dark = k ? k.dark : this.dark; root.dataset.tone = dark ? 'dark' : 'light'; root.dataset.look = this.look;
    if (k) { root.style.setProperty('--bg', k.bg); root.style.setProperty('--accent', k.accent); if (L === this.lesson) this.stage?.tint(k.flip); }
    $('meta[name=theme-color]').content = k ? k.bg : getComputedStyle(root).getPropertyValue('--page').trim();
    const f = LOOKS[this.look].fonts, art = $('#art'); if (f && !$(`#font-${this.look}`)) document.head.append(el('link', { id: `font-${this.look}`, rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${f}&display=swap` }));
    if (art.dataset.for !== this.look) { art.dataset.for = this.look; art.replaceChildren(...(ART[this.look] ? [picture(this.look)] : [])); }
    for (const b of document.querySelectorAll('.theme')) { b.replaceChildren(icon(this.dark ? SUN : MOON)); b.title = this.dark ? 'Light mode' : 'Dark mode'; b.setAttribute('aria-label', `Switch to ${this.dark ? 'light' : 'dark'} mode`); }
  }
  motion() { const r = this.stage.reduced; document.body.classList.toggle('still', r); document.body.classList.toggle('moving', !r); }
  get narrow() { return innerWidth <= 980; }
  layout() {
    if (!this.stage) return; const b = document.body, cs = getComputedStyle(b), W = v => parseFloat(cs.getPropertyValue(v));
    const bar = $('#bar').offsetHeight, tabs = $('#tabs').getBoundingClientRect();
    this.stage.setInsets(SPLIT.matches ? { left: 0, right: innerWidth * .54, top: 50, bottom: bar + 14 } : this.narrow ? { left: 0, right: 0, top: tabs.height ? Math.min(60, tabs.top) : 60, bottom: (tabs.height ? innerHeight - tabs.top : innerHeight / 2) + 12 + bar } : { left: b.classList.contains('no-rail') ? 0 : W('--rail') + 16, right: b.classList.contains('no-side') ? 0 : W('--side') + 16, top: 60, bottom: 84 });
  }
  showSide(k) {
    this.side = k; $('#controls').hidden = k !== 'controls'; $('#tutor').hidden = k !== 'tutor'; $('#side').classList.toggle('tutoring', k === 'tutor');
    document.querySelectorAll('[data-side]').forEach(b => b.setAttribute('aria-pressed', b.dataset.side === k));
    if (document.body.classList.contains('no-side')) this.toggle('no-side'); if (this.narrow && document.body.dataset.tab !== k) this.tab(k);
  }
  tab(k) { document.body.dataset.tab = k; document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === k)); if (k !== 'lesson' && this.side !== k) this.showSide(k); }
  toggle(c) { document.body.classList.toggle(c); this.layout(); }
  toggleLayer(i) { const l = this.lesson.layers[i]; if (!l) return; const st = this.stage.store, v = !st.target.layers[l.id]; st.set({ layers: { [l.id]: v } }); this.announce(`${l.label} ${v ? 'shown' : 'hidden'}`); }
  togglePlay() { if (!this.lesson.timeline) return; const st = this.stage.store, v = !st.target.playing; st.set({ playing: v, ...(v && st.live.time >= (this.stage.timeMax ?? 1) ? { time: this.lesson.timeline.min } : {}) }); }
  toggleLabels() { this.saved.labels = !this.saved.labels; document.body.classList.toggle('labels', this.saved.labels); this.remember(); this.hud.sync(); }
  resetView() { this.stage.goTo(this.rail.chapter.activity.camera); }
  announce(t) { const l = $('#live'); l.textContent = ''; setTimeout(() => { l.textContent = t; }, 60); }
  themes() {
    const d = $('#themes'), save = (box, draw) => { draw(); box.querySelector('[aria-pressed=true]').focus(); };
    const looks = el('div', { class: 'looks-grid', role: 'group', 'aria-label': 'Theme' }), drawLooks = () => looks.replaceChildren(...Object.entries(LOOKS).map(([id, t]) => el('button', { type: 'button', 'data-l': id, 'aria-pressed': String(this.look === id), onclick: () => { this.setLook(id); save(looks, drawLooks); } }, el('span', { class: 'swatch', 'aria-hidden': 'true', style: t.chips.map((c, i) => `--c${i}:${c}`).join(';') }, el('i', { text: 'Aa' }), ...(ICON[id] ? [picture(id, ICON[id])] : [el('i'), el('i')])), el('span', { text: t.name }))));
    const mode = el('div', { class: 'pickone', role: 'group', 'aria-label': 'Light or dark' }), drawMode = () => mode.replaceChildren(el('b', { text: 'Light or dark' }), ...[['auto', 'Match my device'], ['light', 'Light'], ['dark', 'Dark']].map(([id, t]) => el('button', { type: 'button', 'aria-pressed': String((this.saved.theme || 'auto') === id), onclick: () => { this.setTheme(id); save(mode, drawMode); } }, t)));
    drawLooks(); drawMode(); d.replaceChildren(el('h2', { id: 'themesTitle', text: 'Themes' }), looks, mode, el('p', { style: 'margin-top:14px' }, el('button', { class: 'go', type: 'button', text: 'Done', onclick: () => d.close() }))); d.showModal(); looks.querySelector('[aria-pressed=true]').focus();
  }
  help() {
    const d = $('#help'), cb = (id, label, on, fn) => el('label', {}, el('input', { type: 'checkbox', id, checked: on, onchange: e => fn(e.target.checked) }), label);
    d.replaceChildren(el('h2', { id: 'helpTitle', text: 'How this works' }), el('ul', { class: 'basics' }, BASICS.map(([a, t]) => el('li', {}, el('span', {}, el('b', { text: a }), ` ${t}`)))), el('p', { text: 'Choose your grade, or a course such as Algebra 1, then a topic. In each chapter you try it on a 3D model if there is one, learn the ideas, then practice. Or choose My own and give it any file or text to learn from. When you have done every chapter, read the study sheet and take the final test. Stuck? Ask for a hint, or ask the tutor.' }),
      el('details', {}, el('summary', { text: 'Keyboard shortcuts' }), el('ul', {}, KEYS.map(([a, k]) => el('li', {}, el('span', { text: a }), el('kbd', { text: k }))))),
      el('p', { style: 'margin:14px 0 6px' }, el('button', { type: 'button', class: 'soft', text: 'Themes and dark mode', onclick: () => { d.close(); this.themes(); } })),
      cb('still', 'Reduce motion: no gliding or decorative animation', this.stage.reduced, v => { this.saved.still = v; this.stage.reducedOverride = v; this.motion(); if (v) this.stage.store.set({ playing: false }); this.remember(); }),
      cb('lab', 'Keep all labels visible', this.saved.labels, () => this.toggleLabels()),
      el('p', { class: 'small', text: 'Progress and notes are kept in this browser only.' }), el('p', { style: 'margin-top:12px' }, el('button', { class: 'go', type: 'button', text: 'Done', onclick: () => d.close() })));
    d.showModal();
  }
  key(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || $('#help').open || !this.stage?.store || (this.stage.paused && !this.lesson?.plain)) return;
    if (e.key === 'Escape') { if (this.stage.annotating) this.toggleNote(false); return this.closeCard(); }
    const t = e.target; if (/^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && t.type !== 'range')) return;
    const st = this.stage.store, T = st.target, k = e.key.toLowerCase(), S = this.lesson.stage; if ((this.rail.view !== 'chapter' || this.lesson.plain) && !'?'.includes(k)) return;
    if (t.id === 'canvas') { const a = { arrowleft: [-.2, 0], arrowright: [.2, 0], arrowup: [0, .16], arrowdown: [0, -.16] }[k]; if (a) { e.preventDefault(); return this.stage.nudge(...a); } }
    const run = { ']': () => this.rail.go(this.rail.i + 1), '[': () => this.rail.go(this.rail.i - 1), e: () => S.explode && st.set({ explode: T.explode > .4 ? 0 : .8 }), x: () => S.section && st.set({ section: T.section > .01 ? 0 : .55 }), l: () => this.toggleLabels(), n: () => this.toggleNote(), r: () => this.resetView(), t: () => { this.showSide('tutor'); e.preventDefault(); $('#q').focus(); }, h: () => this.toggle('no-rail'), c: () => (this.side !== 'controls' && !document.body.classList.contains('no-side') ? this.showSide('controls') : this.toggle('no-side')), '+': () => this.stage.nudge(0, 0, .85), '=': () => this.stage.nudge(0, 0, .85), '-': () => this.stage.nudge(0, 0, 1.18), '?': () => this.help(), ' ': () => { if (t.tagName === 'BUTTON') return; e.preventDefault(); this.togglePlay(); } }[k];
    if (run) run(); else if (/^[1-9]$/.test(k)) this.toggleLayer(+k - 1);
  }
}
const app = new App(); window.modelroom = app; // handy in the console and in tests
app.start().catch(e => { console.error(e); document.body.classList.add('busy'); $('#loading p').textContent = 'The lessons did not load. Reload the page to try again.'; });
// Installing and offline use. The first visit loads before the worker is running, so tell it what to keep.
if ('serviceWorker' in navigator && isSecureContext && !window.claude) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => {
  const keep = () => r.active?.postMessage(['./', ...performance.getEntriesByType('resource').map(e => e.name)]);
  setTimeout(keep, 3000);
}).catch(() => {}); // the app works the same without it
