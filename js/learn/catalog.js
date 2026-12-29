// The curriculum map: levels -> subjects -> topics. A topic is either written in full (ready) or written chapter by chapter when opened.
export const slim = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const LOOKS = [['#d9d2e6', '#5b2f8a'], ['#d3dfe6', '#1d5a80'], ['#d6e2d3', '#2b6340'], ['#ecdcc4', '#8f4310'], ['#eccfca', '#9a2a2a'], ['#e3ddc6', '#6a5410'], ['#cfe0de', '#14605c'], ['#e6d3df', '#8a2560']];
export class Catalog {
  constructor(data) {
    this.levels = data.levels; this.scenes = data.scenes; this.topics = [];
    for (const L of data.levels) L.subjects.forEach((S, i) => S.topics.forEach(t => { Object.assign(t, { subject: S.name, level: L.id, levelName: L.id === 'ap' ? 'AP' : L.id.startsWith('year') ? `University ${L.name.toLowerCase()}` : L.name, grade: L.band, look: t.scene ? data.scenes[t.scene] : { backdrop: LOOKS[i % 8][0], tone: 'light', accent: LOOKS[i % 8][1] } }); this.topics.push(t); }));
    this.byId = new Map(this.topics.map(t => [t.id, t])); this.byLevel = new Map(this.levels.map(l => [l.id, l]));
    const age = t => t.level === 'ap' ? 12.5 : +t.level.split('-')[1] + (t.level.startsWith('year') ? 12.6 : 0); this.courses = data.courses.map(c => ({ ...c, topics: this.topics.filter(t => t.course === c.name).sort((a, b) => age(a) - age(b)) })); this.byCourse = new Map(this.courses.map(c => [c.id, c])); this.fields = [...new Set(this.courses.map(c => c.field))];
  }
  search(q) { // every word must start a word in the topic; title matches come first
    const w = slim(q).replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim().split(/\s+/).filter(Boolean); if (!w.length) return [];
    return this.topics.map(t => { const tidy = s => ` ${slim(s).replace(/[^\p{L}\p{N}+#]+/gu, ' ')}`, a = tidy(t.title), b = a + tidy(`${t.parts.join(' ')} ${t.course} ${t.subject} ${t.levelName}`); return w.every(x => b.includes(` ${x}`)) ? [w.every(x => a.includes(` ${x}`)) ? 0 : 1, t] : null; }).filter(Boolean).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  // Topics split by course, in the order the courses are taught.
  groups(topics) { return this.courses.map(c => [c, topics.filter(t => t.course === c.name)]).filter(x => x[1].length); }
  findCourses(q) { const w = slim(q).split(/[^\p{L}\p{N}]+/u).filter(Boolean); return w.length ? this.courses.filter(c => w.every(x => ` ${slim(c.name).replace(/[^\p{L}\p{N}]+/gu, ' ')}`.includes(` ${x}`))) : []; }
  // A lesson object for a topic that is not in the box: same shape as a topic file, with chapters filled in as they are written.
  shell(t, read) { return { id: t.id, title: t.title, subject: t.subject, grade: t.grade, level: t.level, levelName: t.levelName, parts: t.parts, written: true, summary: '', chapters: t.parts.map((title, i) => ({ id: t.chapters[i], title, activity: {}, ...read(t.id, t.chapters[i]) })) }; }
}
// Written chapters live in this browser. When it is full, the oldest go first.
const K = 'modelroom:chapter:';
export const shelf = {
  read(t, c) { try { return JSON.parse(localStorage.getItem(`${K}${t}/${c}`))?.c || null; } catch { return null; } },
  drop(t, c) { try { localStorage.removeItem(`${K}${t}/${c}`); } catch { /* private mode */ } },
  write(t, c, chapter) {
    const v = JSON.stringify({ at: Date.now(), c: chapter });
    for (let i = 0; i < 40; i++) try { localStorage.setItem(`${K}${t}/${c}`, v); return true; } catch {
      try { const old = Object.keys(localStorage).filter(k => k.startsWith(K) && !k.startsWith(`${K}${t}/`)).map(k => [JSON.parse(localStorage.getItem(k)).at, k]).sort((a, b) => a[0] - b[0])[0]; if (!old) return false; localStorage.removeItem(old[1]); } catch { return false; }
    } return false;
  },
};
