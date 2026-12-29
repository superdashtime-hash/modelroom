// The student's own lessons, with their source text. Kept in this browser (IndexedDB, since they are too big for localStorage).
const all = new Map(); let db = null;
const wait = r => new Promise((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
const run = (mode, f) => wait(f(db.transaction('own', mode).objectStore('own')));
export const library = {
  lasts: false, // false when this browser will not keep them, as in some private windows
  async open() { try { const r = indexedDB.open('modelroom', 1); r.onupgradeneeded = () => r.result.createObjectStore('own', { keyPath: 'id' }); db = await Promise.race([wait(r), new Promise((_, bad) => setTimeout(() => bad(new Error('slow')), 3000))]); for (const x of await run('readonly', s => s.getAll())) all.set(x.id, x); this.lasts = true; } catch (e) { console.warn('library', e?.message); db = null; } },
  list() { return [...all.values()].sort((a, b) => b.at - a.at); }, get(id) { return all.get(id); },
  async put(x) { all.set(x.id, x); if (!db) return false; try { await run('readwrite', s => s.put(x)); return true; } catch (e) { console.warn('library', e?.message); return false; } },
  async drop(id) { all.delete(id); if (db) await run('readwrite', s => s.delete(id)).catch(() => {}); },
};
