// The learning path of one topic. Every chapter goes Try it -> Learn -> Practice; then a study sheet and a final test.
import { el, $, fmt, rich, slider } from './dom.js';
import { tween, confetti } from './motion.js';
import { library } from '../learn/library.js';
import { test } from '../engine/conditions.js';
import { game, begin, over } from './play.js';
import { isRight, answerText, shuffle, makeTest, find, grade, PASS } from '../learn/quiz.js';

export const PARTS = [['try', 'Try it'], ['learn', 'Learn'], ['play', 'Activity'], ['practice', 'Practice']];
const LETTERS = 'ABCD';
export class Rail {
  constructor(app) { this.app = app; this.root = $('#rail'); }
  get n() { return this.lesson.chapters.length; }
  get view() { return this.i < this.n ? 'chapter' : this.i === this.n ? 'sheet' : 'final'; }
  get chapter() { return this.lesson.chapters[Math.min(this.i, this.n - 1)]; }
  get step() { const c = this.chapter; return { ...c.activity, title: c.title, challenge: this.view === 'chapter' && this.part === 'try' ? c.activity.challenge : undefined }; }
  key(part = this.part, c = this.chapter) { return `${this.lesson.id}/${c.id}/${part}`; }
  hasTry(c = this.chapter) { return !!c.activity?.text; }
  has(part, c) { return this.app.saved.done.includes(this.key(part, c)); }
  mark(part = this.part) { const k = this.key(part); if (!this.app.saved.done.includes(k)) this.app.saved.done.push(k); this.app.remember(); }

  load(lesson, at = [0, 'try']) { this.lesson = lesson; this.quiz = {}; this.seen = {}; this.play = {}; this.sceneAt = null; this.go(Math.min(at[0] || 0, lesson.chapters.length + 1), at[1] || 'try', false); }
  reset(c) { delete this.quiz[c.id]; delete this.seen[c.id]; delete this.play[c.id]; }
  go(i, part = 'try', focus = true) {
    if (i < 0 || i > this.n + 1) return; const { stage, saved } = this.app;
    const plan = this.lesson.chapters[i]; if (part === 'try' && plan && !this.hasTry(plan)) part = 'learn'; if (part === 'play' && !plan?.games?.length) part = 'learn';
    this.dir = this.i > i || (this.i === i && PARTS.findIndex(p => p[0] === part) < PARTS.findIndex(p => p[0] === this.part)) ? -1 : 1;
    this.i = i; this.part = part; this.hints = 0; this.held = 0; this.feedback = null; this.wrong = new Set(); this.done = false;
    document.body.classList.toggle('wide', this.view !== 'chapter'); stage.paused = this.view !== 'chapter' || this.lesson.plain; this.app.closeCard();
    if (this.view === 'chapter') {
      const a = this.chapter.activity; this.done = !a.challenge || this.has('try');
      if (part === 'try' || this.sceneAt !== i) this.scene(a);
      stage.store.live.highlight = new Set(part === 'try' && !this.done ? a.highlight || [] : []);
    }
    this.render(true); if (focus) this.root.focus({ preventScroll: true });
    this.app.announce(this.view === 'chapter' ? `Chapter ${i + 1} of ${this.n}, ${this.chapter.title}. ${PARTS.find(p => p[0] === part)[1]}.` : this.view === 'sheet' ? 'Study sheet' : 'Final test');
    this.app.remember();
    if (this.lesson.own && this.app.canWrite !== false && focus && this.view === 'chapter') { // own lessons write themselves, one chapter ahead of the student
      if (!plan.notes) this.app.write(i); else if (part !== 'learn' && i + 1 < this.n && !this.lesson.chapters[i + 1].notes) this.app.write(i + 1);
    }
  }
  // Every chapter starts from the model's own defaults plus what the chapter sets, so it looks the same however you got there.
  scene(a) {
    const { stage } = this.app, L = this.lesson, s = a.set || {}; this.sceneAt = this.i; this.app.toggleNote(false, true);
    stage.store.set({ explode: 0, section: L.stage.section?.default ?? 0, time: L.timeline?.default ?? 0, playing: !!L.timeline?.autoplay, ...s, params: { ...Object.fromEntries(L.params.map(p => [p.id, p.default])), ...s.params }, layers: { ...Object.fromEntries(L.layers.map(l => [l.id, l.default])), ...s.layers }, selected: null, ...(stage.reduced ? { playing: false } : {}) }, 'step');
    stage.goTo(a.camera || Object.keys(L.cameras)[0]);
  }
  complete() { this.done = true; this.mark('try'); this.app.stage.cheer(); this.app.stage.store.live.highlight = new Set(); this.render(); this.app.announce(`Solved. ${this.step.challenge.success}`); }
  pick(part) { // clicks on the model land here first while a pick challenge is open
    const c = this.step.challenge; if (c?.type !== 'pick' || this.done || !part) return false;
    if (c.accept.includes(part)) this.complete(); else { this.feedback = c.wrong?.[part] || 'Not that one. Look again at the question.'; this.render(); this.app.announce(this.feedback); }
    return true;
  }
  frame(live, measures, dt) {
    this.near?.forEach(([p, s]) => s.set(this.app.stage.store.target.params[p.id]));
    const c = this.lesson && this.step.challenge; if (c?.type !== 'reach') return;
    if (this.watchEl) { const t = fmt(measures[c.watch]); if (this.watchEl.textContent !== t) { this.watchEl.textContent = t; this.watchEl.classList.toggle('words', t.length > 12); } }
    if (this.done) return; this.held = test(c.goal, { params: this.app.stage.store.target.params, measures }) ? this.held + dt : 0;
    if (this.held >= (c.hold ?? .5)) this.complete();
  }

  // ---- drawing ---------------------------------------------------------------
  render(top = false) {
    const old = this.root.querySelector('.body'), y = top || !old ? 0 : old.scrollTop, at = document.activeElement?.dataset?.f, look = this.look(); this.watchEl = null; this.near = null;
    const [body, foot] = this.view === 'chapter' ? !this.chapter.notes ? this.unwritten() : { try: () => this.try(), learn: () => (this.lesson.own ? this.ideas() : this.learn()), play: () => this.games(), practice: () => this.practice() }[this.part]() : this.view === 'sheet' ? this.sheet() : this.final();
    this.root.replaceChildren(this.nav(), el('div', { class: top ? 'body in' : 'body', style: `--dir:${this.dir || 1}` }, body), el('footer', {}, foot));
    this.root.querySelector('.body').scrollTop = y; const row = this.root.querySelector('#steps .many'), now = row?.querySelector('[aria-current]'); if (now) row.scrollLeft = now.offsetLeft - row.offsetLeft - row.clientWidth / 2 + 20; if (at) this.root.querySelector(`[data-f="${at}"]`)?.focus({ preventScroll: true }); this.liven(look, top);
  }
  // Every change redraws the panel, so compare with what was there and animate only what is new.
  look() { const q = s => [...this.root.querySelectorAll(s)]; return { on: new Map(q('[data-f]').map(b => [b.dataset.f, this.face(b)])), says: new Set(q('.say').map(p => p.textContent)), at: this.root.querySelector('progress')?.value }; }
  face(b) { return ['yes', 'no', 'done', 'on', 'miss'].filter(c => b.classList.contains(c)).join() + (b.getAttribute('aria-current') || '') + (b.getAttribute('aria-pressed') === 'true' ? 'p' : ''); }
  liven(was, top) {
    const q = s => [...this.root.querySelectorAll(s)], bar = this.root.querySelector('progress');
    for (const b of q('[data-f]')) { const f = this.face(b); if (f && was.on.has(b.dataset.f) && was.on.get(b.dataset.f) !== f && !(top && b.classList.contains('opt'))) b.classList.add('fresh'); }
    if (!top) for (const p of q('.say')) if (!was.says.has(p.textContent)) p.classList.add('fresh');
    if (top) for (const s of ['.notes', '.words-list', '.opts', '.task', '.bars']) for (const g of q(s)) [...g.children].forEach((x, i) => x.style.setProperty('--i', Math.min(i, 10)));
    if (bar && was.at !== undefined && was.at !== bar.value) { const to = bar.value; tween(350, k => { bar.value = was.at + (to - was.at) * k; }); }
  }
  btn(text, onclick, go = false, props = {}) { return el('button', { type: 'button', class: go ? 'go' : '', onclick, ...props }, text); }
  nav() {
    const { app } = this, L = this.lesson, best = app.saved.scores[L.id]?.best, items = [...L.chapters.map((c, i) => [String(i + 1), `Chapter ${i + 1}, ${c.title}`, this.has('practice', c)]), ['Study sheet', 'Study sheet', false], ['Final test', 'Final test', best >= PASS]];
    const list = el('ol', { class: this.n > 10 ? 'many' : '', style: `--n:${this.n}` }, items.map(([t, name, done], i) => el('li', { class: i >= this.n ? 'long' : '' }, this.btn(t, () => this.go(i), false, { class: done ? 'done' : '', title: name, 'aria-label': name + (done ? ', done' : ''), 'aria-current': i === this.i ? 'step' : null, 'data-f': `n${i}` }))));
    return el('nav', { id: 'steps', 'aria-label': 'Chapters' }, el('p', { text: this.view === 'chapter' ? `Chapter ${this.i + 1} of ${this.n}` : this.view === 'sheet' ? 'Study sheet' : 'Final test' }), list,
      this.view === 'chapter' && this.chapter.notes && el('div', { class: 'parts', role: 'group', 'aria-label': 'Parts of this chapter' }, PARTS.filter(([id]) => (id !== 'try' || this.hasTry()) && (id !== 'play' || this.chapter.games?.length)).map(([id, name]) => this.btn(name, () => this.go(this.i, id), false, { class: this.has(id) ? 'done' : '', 'aria-label': name + (this.has(id) ? ', done' : ''), 'aria-pressed': String(id === this.part), 'data-f': id }))));
  }
  try() {
    const { app } = this, c = this.chapter, a = c.activity, ch = a.challenge; let task = null;
    if (ch) {
      const kids = [el('p', {}, rich(ch.prompt))];
      if (ch.type === 'reach' && ch.watch) { this.watchEl = el('b', { text: fmt(app.measures?.[ch.watch]) }); kids.push(el('div', { class: 'watch' }, el('span', { class: 'quiet', text: app.measures?.[ch.watch]?.label || '' }), this.watchEl)); }
      if (ch.type === 'choice') ch.options.forEach((o, i) => kids.push(this.btn(o.text, () => { if (this.done) return; if (o.correct) return this.complete(); this.wrong.add(i); this.feedback = o.feedback; this.render(); app.announce(o.feedback); }, false, { class: `opt ${this.done && o.correct ? 'yes' : this.wrong.has(i) ? 'no' : ''}`, disabled: this.done && !o.correct, 'data-f': `o${i}` })));
      if (this.done) kids.push(el('p', { class: 'say ok', text: ch.success }));
      else {
        if (this.feedback) kids.push(el('p', { class: 'say', text: this.feedback })); ch.hints.slice(0, this.hints).forEach(h => kids.push(el('p', { class: 'say', text: h })));
        if (this.hints < ch.hints.length) kids.push(this.btn(this.hints ? 'Another hint' : 'Give me a hint', () => { this.hints++; app.announce(ch.hints[this.hints - 1]); this.render(); }, false, { class: 'link', 'data-f': 'hint' }));
      }
      task = el('section', { class: 'task', 'aria-label': 'Challenge' }, kids);
    }
    // On small screens the controls panel is a separate tab, so the sliders come to the task instead.
    const st = app.stage.store; if (app.narrow && this.lesson.params.length) this.near = this.lesson.params.map(p => [p, slider({ ...p, id: `t-${p.id}`, value: st.target.params[p.id], show: p.names && (v => p.names[v]), oninput: v => st.set({ params: { [p.id]: v } }) })]);
    return [[el('h2', { text: c.title }), el('p', {}, rich(a.text)), task, this.near && el('div', { class: 'near' }, this.near.map(x => x[1].root))], [this.btn('Previous', () => this.go(this.i - 1, 'practice'), false, { disabled: this.i === 0 }), this.btn(this.done ? 'Next: Learn' : 'Skip to Learn', () => { if (this.done) this.mark('try'); this.go(this.i, 'learn'); }, this.done)]];
  }
  // A chapter from the map that nobody has opened yet.
  unwritten() {
    const { app } = this, c = this.chapter, w = app.writing.get(this.key('w')), first = this.lesson.chapters.every(x => !x.notes), back = this.btn('Previous', () => this.go(this.i - 1, 'practice'), false, { disabled: this.i === 0 });
    if (w && !w.error) return [[el('h2', { text: c.title }), el('p', { role: 'status', text: w.stage }), el('div', { class: 'busybar', 'aria-hidden': 'true' }), el('p', { class: 'quiet', text: 'This can take a minute or two. You can look at other chapters while you wait.' })], [back]];
    const mine = this.lesson.own, from = mine && !library.get(this.lesson.id)?.topic; if (app.canWrite === false) return [[el('h2', { text: c.title }), el('p', { text: 'Claude writes this chapter when you open it, but Claude is not available on this page right now. Sign in to Claude and open the page there, or choose a topic marked Ready.' })], [back, this.btn(mine ? 'My own lessons' : 'See Ready topics', () => app.home(), true)]];
    return [[el('h2', { text: c.title }), first && el('p', { text: `This unit has ${this.n} chapters. Claude writes each one when you get to it: notes, a worked example, practice and test questions. Then it answers the questions a second time and removes any that do not match.${from ? ' It works from your material.' : ''}` }), !first && el('p', { text: 'This chapter has not been written yet.' }), el('p', { class: 'quiet', text: 'It uses your Claude account and is saved in this browser.' }), w?.error && el('p', { class: 'say', role: 'alert', text: w.error })], [back, this.btn(w?.error ? 'Try again' : 'Write this chapter', () => app.write(this.i), true)]];
  }
  source() { // shown under every chapter Claude wrote on demand
    if (this.lesson.own) return el('div', { class: 'source' }, el('p', { class: 'small', text: `The AI wrote this ${library.get(this.lesson.id)?.topic ? 'from what it knows' : 'from your material'} and checked the answers twice. It can still be wrong, so compare it with ${library.get(this.lesson.id)?.topic ? 'a source you trust' : 'the original'}.` }), this.btn('Write it again', () => this.app.rewrite(this.i), false, { class: 'link' }));
    return this.lesson.written && el('div', { class: 'source' }, el('p', { class: 'small', text: 'Claude wrote this chapter and checked the answers twice. It can still be wrong, so compare it with your class notes.' }), this.btn('Write it again', () => this.app.rewrite(this.i), false, { class: 'link' }));
  }
  notes(c) { return el('ul', { class: 'notes' }, c.notes.map(n => el('li', {}, rich(n)))); }
  example(c) { return el('section', { class: 'example' }, el('h3', { text: 'Worked example' }), el('p', {}, rich(c.example.q)), el('p', {}, rich(c.example.a))); }
  words(c) { return el('section', {}, el('h3', { text: 'Words to know' }), el('dl', { class: 'words-list' }, c.words.map(([w, d]) => el('div', {}, el('dt', { text: w }), el('dd', {}, rich(d)))))); }
  learn() {
    const c = this.chapter;
    return [[el('h2', { text: c.title }), el('p', { class: 'goal' }, rich(c.goal)), this.notes(c), this.example(c), this.words(c), this.source()], [this.hasTry() ? this.btn('Previous', () => this.go(this.i, 'try')) : this.btn('Previous', () => this.go(this.i - 1, 'practice'), false, { disabled: this.i === 0 }), this.btn('Next: Practice', () => { this.mark('learn'); this.go(this.i, 'practice'); }, true)]];
  }
  // In a student's own lesson the ideas come one at a time, some with a quick check.
  ideas() {
    const { app } = this, c = this.chapter, all = c.notes.length, s = this.seen[c.id] ??= this.has('learn') ? all : 1, left = all - s, next = c.games?.length ? ['Next: Activity', 'play'] : ['Next: Practice', 'practice'];
    const show = n => { this.seen[c.id] = n; this.render(); const li = this.root.querySelector(`.notes>li:nth-child(${s + 1})`); li.classList.add('fresh'); li.scrollIntoView({ block: 'start', behavior: app.stage.reduced ? 'auto' : 'smooth' }); app.announce(li.querySelector('p').textContent); };
    const item = (n, i) => el('li', {}, el('p', {}, rich(n)), c.quotes?.[i] && el('details', { class: 'quote' }, el('summary', { text: 'Where it says this' }), el('q', { text: c.quotes[i] })),
      i === s - 1 && left > 0 && this.btn('I don’t get this', () => { app.showSide('tutor'); app.tutor.ask(`I don’t understand this: “${n.replace(/\*/g, '').slice(0, 300)}” Can you explain it in a simpler way?`); }, false, { class: 'link', 'data-f': 'lost' }),
      c.checks?.[i] && this.ask(c.checks[i], (this.quiz[`${c.id}/i`] ??= {})[i] ??= { order: shuffle([0, 1, 2, 3]), tries: [], open: false }, `i${i}`, 'Quick check. '));
    return [[el('h2', { text: c.title }), el('p', { class: 'goal' }, rich(c.goal)), el('ul', { class: 'notes ideas' }, c.notes.slice(0, s).map(item)),
      ...(left ? [el('p', { class: 'quiet more' }, `Idea ${s} of ${all}. `, this.btn('Show them all', () => show(all), false, { class: 'link', 'data-f': 'all' }))] : [this.example(c), this.words(c), this.source()])],
    [this.hasTry() ? this.btn('Previous', () => this.go(this.i, 'try')) : this.btn('Previous', () => this.go(this.i - 1, 'practice'), false, { disabled: this.i === 0 }), left ? this.btn('Next idea', () => show(s + 1), true, { 'data-f': 'next' }) : this.btn(next[0], () => { this.mark('learn'); this.go(this.i, next[1]); }, true, { 'data-f': 'next' })]];
  }
  games() {
    const { app } = this, c = this.chapter, P = this.play[c.id] ??= { games: c.games.map(begin), text: '' }, all = c.games.every((g, i) => over(g, P.games[i])); if (all && !this.has('play')) this.mark('play');
    const box = el('textarea', { rows: 4, maxlength: 2000, 'data-f': 'say', 'aria-label': 'Your explanation', disabled: P.busy }); box.value = P.text; box.addEventListener('input', () => { P.text = box.value; });
    const L = this.lesson, check = async () => {
      if (P.busy) return; if (P.text.trim().split(/\s+/).length < 4 && P.text.trim().length < 20) { P.error = 'Write at least a sentence first.'; return this.render(); } P.busy = true; P.error = P.reply = null; const draw = () => { if (this.lesson === L && this.chapter === c && this.part === 'play' && this.view === 'chapter') this.render(); }; draw();
      try { P.reply = await app.own.judge(L, c, P.text.trim()); app.announce('Your explanation has been checked.'); } catch (e) { P.error = app.why(e).replace('while writing, and nothing was saved', 'while checking it'); } P.busy = false; draw();
    };
    const R = P.reply, part = (t, xs) => xs.length > 0 && [el('b', { text: t }), el('ul', {}, xs.map(x => el('li', {}, rich(x))))];
    return [[el('h2', { text: 'Activity' }), ...c.games.map((g, i) => game(this, g, P.games[i], i)),
      app.canWrite !== false && el('section', { class: 'game explain', 'aria-label': 'Explain it' }, el('p', {}, el('b', { text: 'Explain it in your own words' })), el('p', { class: 'quiet', text: `Pretend a friend missed this. What would you tell them about “${c.title}”? The AI checks what you got and what is missing.` }), box, P.error && el('p', { class: 'say', role: 'alert', text: P.error }), P.busy ? el('div', { class: 'busybar', role: 'status', 'aria-label': 'Checking' }) : this.btn(R ? 'Check it again' : 'Check my explanation', check, false, { class: 'soft', 'data-f': 'judge' }),
        R && el('div', { class: 'say judged' }, part('You explained', R.got), part('Look at this again', R.fix), part('You could add', R.missing), R.next && el('p', {}, el('b', { text: 'Think about: ' }), rich(R.next))))],
    [this.btn('Previous', () => this.go(this.i, 'learn')), this.btn(all ? 'Next: Practice' : 'Skip to Practice', () => this.go(this.i, 'practice'), all)]];
  }
  practice() {
    const { app } = this, c = this.chapter, st = this.quiz[c.id] ??= c.practice.map(() => ({ order: shuffle([0, 1, 2, 3]), tries: [], open: false })), all = st.every(s => s.open);
    if (all && !this.has('practice')) { this.mark('practice'); }
    return [[el('h2', { text: 'Practice' }), el('p', { class: 'goal', text: 'Two tries each. Look back at Learn whenever you need to.' }), ...c.practice.map((q, n) => this.ask(q, st[n], n))],
      [this.btn('Previous', () => this.go(this.i, 'play')), this.btn(this.i < this.n - 1 ? (all ? 'Next chapter' : 'Skip chapter') : 'Study sheet', () => { this.go(this.i + 1); if (all && this.view === 'chapter' && !this.chapter.notes && app.canWrite) app.write(this.i); }, all)]];
  }
  ask(q, s, n, head = `${n + 1}. `) {
    const right = s.tries.some(a => isRight(q, a)), judge = a => { if (s.open) return; if (a === '' || (!q.options && a === null)) return; s.tries.push(a); s.open = isRight(q, a) || s.tries.length > 1; this.render(); this.app.announce(isRight(q, a) ? `Right. ${q.why}` : s.open ? `The answer is ${answerText(q)}. ${q.why}` : 'Not yet. Try once more.'); };
    return el('section', { class: 'q', 'aria-label': typeof n === 'number' ? `Question ${n + 1}` : 'Quick check' }, el('p', {}, el('b', { text: head }), rich(q.q)),
      q.options ? s.order.map((o, k) => this.btn(rich(q.options[o]), () => judge(o), false, { class: `opt ${s.open && o === 0 ? 'yes' : s.tries.includes(o) ? 'no' : ''}`, disabled: s.open || s.tries.includes(o), 'data-f': `q${n}${k}` }))
        : this.number(q, s.open ? s.tries.at(-1) : '', judge, `q${n}`, s.open),
      s.open ? el('p', { class: `say ${right ? 'ok' : ''}` }, el('b', { text: right ? 'Right. ' : `The answer is ` }), !right && [el('b', {}, rich(answerText(q))), '. '], rich(q.why)) : s.tries.length > 0 && el('p', { class: 'say', text: 'Not yet. Try once more.' }));
  }
  number(q, value, submit, f, off) {
    const i = el('input', { type: 'text', inputmode: /^-|−/.test(String(q.number)) ? 'text' : 'decimal', autocomplete: 'off', value: value ?? '', disabled: off, 'aria-label': `Your answer${q.unit ? ' in ' + q.unit : ''}`, 'data-f': f });
    return el('form', { class: 'num', onsubmit: e => { e.preventDefault(); submit(i.value.trim()); } }, i, q.unit && el('span', {}, rich(q.unit)), !off && el('button', { class: 'go', text: 'Check' }));
  }
  sheet() {
    const L = this.lesson, gaps = L.chapters.filter(c => !c.notes).length;
    return [[el('h2', { text: `${L.title}: study sheet` }), el('p', { class: 'goal', text: 'Can you do each of these without looking? Open the ones you are unsure about. Click a word to see what it means.' }), gaps > 0 && el('p', { class: 'say', text: `${gaps} of ${this.n} chapters are not written yet, so they are missing here.` }),
      ...L.chapters.map((c, i) => c.notes && el('details', { class: 'chap' }, el('summary', {}, el('b', { text: `${i + 1}. ${c.title}` }), el('span', {}, rich(c.goal))), this.notes(c), this.example(c), el('div', { class: 'flips' }, c.words.map(([w, d]) => el('details', {}, el('summary', { text: w }), el('p', {}, rich(d))))), this.btn('Go back to this chapter', () => this.go(i, 'learn'), false, { class: 'link' })))],
    [this.btn('Previous', () => this.go(this.n - 1, 'practice')), this.btn('Go to the final test', () => this.go(this.n + 1), true)]];
  }
  final() {
    const { app } = this, L = this.lesson, rec = app.saved.scores[L.id], T = app.saved.tests[L.id];
    if (!T) {
      const gaps = L.chapters.map((c, i) => (c.notes ? -1 : i)).filter(i => i >= 0), busy = gaps.some(i => app.writing.get(this.key('w', L.chapters[i])) && !app.writing.get(this.key('w', L.chapters[i])).error);
      if (gaps.length) return [[el('h2', { text: `${L.title}: final test` }), el('p', { text: `The final has three questions from every chapter, so all ${this.n} chapters must be written first. ${gaps.length} ${gaps.length === 1 ? 'is' : 'are'} left.` }), busy && el('p', { role: 'status', text: 'Claude is writing them now…' }), busy && el('div', { class: 'busybar', 'aria-hidden': 'true' }), app.canWrite === false && el('p', { class: 'say', text: 'Claude is not available on this page right now, so they cannot be written here.' })],
        [this.btn('Study sheet', () => this.go(this.n)), !busy && app.canWrite !== false && this.btn('Write the missing chapters', () => app.writeAll(gaps), true)]];
      const ready = L.chapters.filter(c => this.has('practice', c)).length;
      return [[el('h2', { text: `${L.title}: final test` }), el('p', { text: `${this.n * 3} questions, three from every chapter. No hints and no timer. You see every answer and explanation at the end.` }),
        ready < this.n && el('p', { class: 'say', text: `You have practiced ${ready} of ${this.n} chapters. You can take the test now, but it will go better after the rest.` }),
        rec && el('p', { text: `Your best so far: ${rec.best}%. ${rec.best >= PASS ? 'You have mastered this topic.' : `Aim for ${PASS}%.`}` })],
      [this.btn('Study sheet', () => this.go(this.n)), this.btn(rec ? 'Take it again' : 'Start the test', () => { app.saved.tests[L.id] = makeTest(L, rec?.tries || 0); app.remember(); this.render(true); }, true)]];
    }
    if (T.done) return this.results(T);
    const it = T.items[T.at], q = find(L, it), last = T.at === T.items.length - 1, left = T.items.filter(x => x.a === null || x.a === '').length, save = a => { it.a = a; app.remember(); }, move = d => { const i = this.root.querySelector('.num input'); if (i) save(i.value.trim()); T.at += d; this.dir = d; app.remember(); this.render(true); this.root.querySelector('.q input, .q button')?.focus({ preventScroll: true }); };
    return [[el('p', { class: 'goal', text: `Question ${T.at + 1} of ${T.items.length}` }), el('progress', { max: T.items.length, value: T.at + 1, 'aria-hidden': 'true' }),
      el('section', { class: 'q big' }, el('p', {}, rich(q.q)), q.options ? el('div', { class: 'opts', role: 'group', 'aria-label': 'Answers' }, it.order.map((o, k) => this.btn([el('b', { text: LETTERS[k] }), el('span', {}, rich(q.options[o]))], () => { save(o); this.render(); }, false, { class: `opt ${it.a === o ? 'on' : ''}`, 'aria-pressed': String(it.a === o), 'data-f': `t${k}` })))
        : (() => { const f = this.number(q, it.a, () => { if (!last) move(1); }, 't', false); f.querySelector('button').remove(); f.querySelector('input').addEventListener('input', e => save(e.target.value.trim())); return f; })()),
      last && left > 0 && el('p', { class: 'say', text: `${left === 1 ? '1 question has' : `${left} questions have`} no answer yet. Blank answers count as wrong.` })],
    [this.btn('Previous', () => move(-1), false, { disabled: T.at === 0 }), last ? this.btn('Finish and see my score', () => { const i = this.root.querySelector('.num input'); if (i) save(i.value.trim()); this.finish(T); }, true) : this.btn('Next question', () => move(1), true)]];
  }
  finish(T) {
    const { app } = this, L = this.lesson, g = grade(L, T), r = app.saved.scores[L.id] || { best: 0, tries: 0 }; T.done = true;
    app.saved.scores[L.id] = { best: Math.max(r.best, g.percent), tries: r.tries + 1 }; app.remember(); this.render(true); this.root.focus({ preventScroll: true }); app.announce(`You scored ${g.percent} percent.`);
    const n = this.root.querySelector('.score'); tween(1100, k => { n.textContent = `${Math.round(g.percent * k)}%`; }); this.root.querySelectorAll('meter').forEach((m, i) => { const to = m.value; tween(700, k => { m.value = to * k; }, 200 + i * 80); }); if (g.percent >= PASS) confetti(n);
  }
  results(T) {
    const { app } = this, L = this.lesson, g = grade(L, T), weak = g.rows.filter(r => r.right < r.of);
    const up = app.upNext(), pass = g.percent >= PASS, on = up?.topic ? this.btn('Next topic', () => { location.hash = up.topic.id; }, pass, { 'aria-label': `Next topic: ${up.topic.title}` }) : this.btn('Finish topic', () => app.home(), pass && !!up);
    return [[el('h2', {}, el('span', { class: 'score', text: `${g.percent}%` }), `: ${g.right} of ${g.of} right`),
      el('p', { text: g.percent >= PASS ? 'You know this topic well. Go over anything you missed below.' : `Not at ${PASS}% yet. Study the chapters below, then try a new version of the test.` }),
      up && el('p', { class: 'upnext' }, up.topic ? ['Next in ', up.binder.title, ': ', el('b', { text: up.topic.title })] : up.binder.choose ? 'That is everything for this language at this level.' : app.after(up.binder) ? 'This is the last topic left. Reach 90% to finish the binder.' : 'You have mastered everything in this binder.'),
      el('ul', { class: 'bars' }, g.rows.map(r => el('li', {}, el('span', { text: r.title }), el('meter', { min: 0, max: r.of, value: r.right, 'aria-hidden': 'true' }), el('b', { text: `${r.right} of ${r.of}` }), r.right < r.of ? this.btn('Study', () => this.go(r.i, 'learn'), false, { 'aria-label': `Study ${r.title}` }) : el('span')))),
      el('h3', { text: weak.length ? 'Every question, starting with the ones you missed' : 'Every question' }),
      ...[...T.items].sort((a, b) => isRight(find(L, a), a.a) - isRight(find(L, b), b.a)).map(it => { const q = find(L, it), ok = isRight(q, it.a), mine = it.a === null || it.a === '' ? 'no answer' : q.options ? q.options[it.a] : it.a; return el('section', { class: 'q' }, el('p', {}, rich(q.q)), !ok && el('p', { class: 'quiet' }, 'You said: ', rich(String(mine))), el('p', { class: `say ${ok ? 'ok' : ''}` }, el('b', {}, ok ? 'Right: ' : 'Answer: ', rich(answerText(q))), '. ', rich(q.why))); })],
    [on, this.btn('Try a new version', () => { app.saved.tests[L.id] = makeTest(L, app.saved.scores[L.id].tries); app.remember(); this.render(true); }, g.percent < PASS)]];
  }
}
