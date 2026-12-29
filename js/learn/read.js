// Turns a file into text, on the student's own device. The result is { text, pics, note }: `text` holds a mark such as
// \u0001 for every picture that still has to be read by the AI (photos and scanned pages), in the same order as `pics`.
export class ReadError extends Error {}
const no = m => { throw new ReadError(m); }, PIC = '\u0001', MAX = 100e6;
const NAMED = { lt: '<', gt: '>', quot: '"', apos: '’', nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', deg: '°', times: '×', eacute: 'é', copy: '©' };
const point = n => { try { return String.fromCodePoint(n); } catch { return ''; } };
export const decode = s => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => point(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => point(+d)).replace(/&([a-z]+);/gi, (m, n) => (n === 'amp' ? m : NAMED[n] ?? (globalThis.DOMParser ? new DOMParser().parseFromString(m, 'text/html').body.textContent : m))).replace(/&amp;/g, '&');
export const tidy = s => s.replace(/\r\n?/g, '\n').replace(/[\u0000\u0002-\u0008\u000b-\u001f\u007f\ufeff]/g, '').replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const bare = x => decode(x.replace(/<[^>]*>/g, '')), attr = (tag, name) => decode(tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`))?.[1] || '');

export function text(bytes) { // plain text in whatever encoding it uses
  const b = bytes; if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b);
  let s; try { s = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { s = new TextDecoder('windows-1252').decode(b); }
  const odd = (s.slice(0, 20000).match(/[\u0000-\u0008\u000e-\u001a\u001c-\u001f]/g) || []).length; if (odd > Math.min(s.length, 20000) / 200) no('This kind of file has no text to read. Try a PDF, a Word file or a photo of it.'); return s;
}
export const html = s => bare(s.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|head|nav|svg|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/\s+/g, ' ').replace(/<h[1-6]\b[^>]*>/gi, '\n\n# ').replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/t[dh]>/gi, ' | ').replace(/<br\b[^>]*>|<\/tr>/gi, '\n').replace(/<\/?(p|div|h[1-6]|ul|ol|table|section|article|blockquote|figcaption|dt|dd)\b[^>]*>/gi, '\n\n'));
export function rtf(s) {
  const skip = /^(fonttbl|colortbl|stylesheet|info|pict|object|themedata|header|footer|datastore|latentstyles|listtable|listoverridetable|rsidtbl|generator)$/, stack = []; let off = false, out = '', uc = 1, eat = 0;
  for (const m of s.matchAll(/\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|([^\\{}\r\n]+)/gi)) {
    if (m[5] === '{') stack.push([off, uc]); else if (m[5]) [off, uc] = stack.pop() || [false, 1];
    else if (m[4] === '*') off = true; else if (off) continue;
    else if (m[1]) { if (skip.test(m[1])) off = true; else if (m[1] === 'uc') uc = +m[2]; else if (m[1] === 'u') { out += point((+m[2] + 65536) % 65536); eat = uc; } else if (/^(par|line|row|sect|page)$/.test(m[1])) out += '\n'; else if (/^(tab|cell)$/.test(m[1])) out += '\t'; else out += { emdash: '—', endash: '–', rquote: '’', lquote: '‘', ldblquote: '“', rdblquote: '”', bullet: '•' }[m[1]] || ''; }
    else if (m[3]) { if (eat) eat--; else out += new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(m[3], 16)])); }
    else if (m[4]) { if ('\\{}'.includes(m[4])) out += m[4]; else if (m[4] === '~') out += ' '; } else { out += m[6].slice(eat); eat = Math.max(0, eat - m[6].length); }
  } return out;
}
const subtitles = s => s.replace(/^WEBVTT.*$/m, '').replace(/^\d+\s*$/gm, '').replace(/^.*-->.*$/gm, '').replace(/<[^>]+>/g, '').replace(/\n{2,}/g, '\n');

// ---- zip files, and the document formats that are zip files inside ----------
export async function unzip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) no('This file is damaged or incomplete.');
  const files = new Map(); let p = v.getUint32(e + 16, true), left = MAX; const n = v.getUint16(e + 10, true);
  for (let i = 0; i < n && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i++) {
    const flags = v.getUint16(p + 8, true), how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (name.endsWith('/')) continue;
    files.set(name, async () => {
      if (flags & 1) no('This file is locked with a password. Save a copy without one, then try again.');
      const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), raw = b.subarray(s, s + size); if (how === 0) return raw; if (how !== 8) no('This file is packed in a way that cannot be read here.');
      const r = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), all = []; let len = 0; // stops early on files that unpack to something enormous
      for (;;) { const { value, done } = await r.read(); if (done) break; len += value.length; left -= value.length; if (left < 0) { r.cancel(); no('This file is too large once unpacked.'); } all.push(value); }
      const out = new Uint8Array(len); let o = 0; for (const x of all) { out.set(x, o); o += x.length; } return out;
    });
  } return files;
}
const links = x => new Map([...x.matchAll(/<Relationship\b[^>]*>/g)].map(m => [attr(m[0], 'Id'), { to: attr(m[0], 'Target'), type: attr(m[0], 'Type') }]));
const join = (from, to) => { const out = to.startsWith('/') ? [] : from.split('/').slice(0, -1); for (const x of to.replace(/^\//, '').split('/')) if (x === '..') out.pop(); else if (x !== '.') out.push(x); return out.join('/'); };
async function office(z, name, step) {
  const get = async p => (z.has(p) ? new TextDecoder().decode(await z.get(p)()) : ''), rels = p => get(p.replace(/([^/]*)$/, '_rels/$1.rels')).then(links);
  if (z.has('word/document.xml')) {
    const body = x => bare(x.replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, '').replace(/<w:(instrText|delText)\b[^>]*>[\s\S]*?<\/w:\1>/g, '').replace(/<w:pStyle w:val="(?:Heading|Title)[^"]*"\s*\/>/g, '# ').replace(/<w:numPr>/g, '- ').replace(/<w:tab\s*\/>/g, '\t').replace(/<w:(br|cr)\b[^>]*>/g, '\n').replace(/<\/w:p>\s*<\/w:tc>/g, ' | ').replace(/<\/w:tr>/g, '\n').replace(/<\/w:p>/g, '\n\n'));
    return body(await get('word/document.xml')) + body(await get('word/footnotes.xml')) + body(await get('word/endnotes.xml'));
  }
  if (z.has('ppt/presentation.xml')) {
    const r = await rels('ppt/presentation.xml'), out = [], body = x => tidy(bare(x.replace(/<a:br\b[^>]*>|<\/a:p>/g, '\n').replace(/<\/a:tc>/g, ' | '))); let n = 0;
    for (const m of (await get('ppt/presentation.xml')).matchAll(/<p:sldId\b[^>]*>/g)) { const p = join('ppt/presentation.xml', r.get(attr(m[0], 'r:id'))?.to || ''); n++; step?.(`Reading slide ${n}`); const t = body(await get(p)), note = [...(await rels(p)).values()].find(x => x.type.endsWith('/notesSlide')); const s = note ? body((await get(join(p, note.to))).replace(/<p:sp>(?:(?!<\/p:sp>)[\s\S])*type="(?:sldNum|dt|ftr)"[\s\S]*?<\/p:sp>/g, '')) : ''; if (t || s) out.push(`Slide ${n}\n${t}${s ? `\nSpeaker notes: ${s}` : ''}`); }
    return out.join('\n\n');
  }
  if (z.has('xl/workbook.xml')) {
    const r = await rels('xl/workbook.xml'), shared = [...(await get('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => bare(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, ''))), out = [];
    for (const m of (await get('xl/workbook.xml')).matchAll(/<sheet\b[^>]*>/g)) {
      const rows = [...(await get(join('xl/workbook.xml', r.get(attr(m[0], 'r:id'))?.to || ''))).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map(x => { const line = []; for (const c of x[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const t = attr(` ${c[1]}`, 't'), v = bare((c[2] || '').replace(/<f\b[^>]*?(\/>|>[\s\S]*?<\/f>)/g, '')), i = [...(attr(` ${c[1]}`, 'r').match(/^[A-Z]+/)?.[0] || '')].reduce((a, k) => a * 26 + k.charCodeAt(0) - 64, 0) - 1; line[i < 0 ? line.length : i] = t === 's' ? shared[+v] : v; } return Array.from(line, k => k ?? '').join(' | '); }).filter(l => /[^ |]/.test(l));
      if (rows.length) out.push(`# Sheet: ${attr(m[0], 'name')}\n${rows.join('\n')}`);
    } return out.join('\n\n');
  }
  if (z.has('META-INF/container.xml') && !z.has('content.xml')) { // e-book
    const opf = attr((await get('META-INF/container.xml')).match(/<rootfile\b[^>]*>/)?.[0] || '', 'full-path'), x = await get(opf), items = new Map([...x.matchAll(/<(?:\w+:)?item\b[^>]*>/g)].map(m => [attr(m[0], 'id'), attr(m[0], 'href')])), out = [];
    for (const m of x.matchAll(/<(?:\w+:)?itemref\b[^>]*>/g)) out.push(html(await get(join(opf, decodeURIComponent(items.get(attr(m[0], 'idref')) || ''))))); return out.join('\n\n');
  }
  if (z.has('content.xml')) return bare((await get('content.xml')).replace(/<office:(automatic-styles|font-face-decls)>[\s\S]*?<\/office:\1>/g, '').replace(/<text:h\b[^>]*>/g, '# ').replace(/<text:tab\s*\/>/g, '\t').replace(/<text:s\b[^>]*>/g, ' ').replace(/<\/text:p>\s*<\/table:table-cell>/g, ' | ').replace(/<text:line-break\s*\/>|<\/table:table-row>/g, '\n').replace(/<\/text:[ph]>/g, '\n\n'));
  if ([...z.keys()].some(k => k.endsWith('.iwa'))) no('Pages, Keynote and Numbers files cannot be read. Export it as a PDF, then add that.');
  return null;
}

// ---- PDF ----------------------------------------------------------------------
let engine; const pdfjs = () => (engine ??= import('../../vendor/pdf.min.js').then(m => { m.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf.worker.min.js', import.meta.url).href; return m; }).catch(e => { engine = null; throw e; }));
const SCANS = 40;
async function pdf(bytes, step) {
  const lib = await pdfjs(), task = lib.getDocument({ data: bytes.slice(), isEvalSupported: false, verbosity: 0 }); let doc; try { doc = await task.promise; } catch (e) { no(e?.name === 'PasswordException' ? 'This PDF is locked with a password. Save a copy without one, then try again.' : 'This PDF is damaged and could not be opened.'); }
  const out = [], pics = [], missed = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      step?.(`Reading page ${n} of ${doc.numPages}`); const page = await doc.getPage(n), { items } = await page.getTextContent(); let s = '', y = null, h = 10;
      for (const i of items) { if (i.str === undefined) continue; const now = i.transform[5]; if (y !== null && s && !s.endsWith('\n') && Math.abs(y - now) > h * .5) s += '\n'; if (y !== null && y - now > h * 1.9 && !s.endsWith('\n\n')) s += '\n'; s += i.str; if (i.hasEOL) s += '\n'; if (i.str.trim()) { y = now; h = i.height || h; } }
      s = tidy(s.replaceAll(PIC, '').replace(/(\p{Ll})-\n(\p{Ll})/gu, '$1$2')); // words split across two lines
      if (s.replace(/\s/g, '').length < 40) { const p = pics.length < SCANS ? await draw(page) : 'more'; if (p === 'more') missed.push(n); else if (p) { pics.push(p); s += `\n${PIC}`; } }
      out.push(s); page.cleanup();
    }
  } finally { task.destroy(); }
  return { text: out.join('\n\n'), pics, note: missed.length ? `Only the first ${SCANS} scanned pages can be read. Pages after ${missed[0] - 1} that have no text were left out.` : '' };
}
const jpeg = c => new Promise(r => c.toBlob(r, 'image/jpeg', .85));
async function draw(page) { // null for a blank page
  const a = page.getViewport({ scale: 1 }), v = page.getViewport({ scale: Math.min(3, 1500 / Math.max(a.width, a.height)) }), c = Object.assign(document.createElement('canvas'), { width: Math.ceil(v.width), height: Math.ceil(v.height) }), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: g, viewport: v }).promise;
  const d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 0; i < d.length; i += 64) if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) ink++; return ink > d.length / 64 / 2000 ? jpeg(c) : null;
}
async function photo(file) {
  const url = URL.createObjectURL(file), i = new Image(); try { i.src = url; await i.decode(); } catch { no(/hei[cf]/i.test(file.name + file.type) ? 'This browser cannot open HEIC photos. Take a screenshot of it, or save it as JPEG.' : 'This picture could not be opened.'); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  const w = i.naturalWidth || 1200, h = i.naturalHeight || 900, k = Math.min(1, 1600 / Math.max(w, h)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return jpeg(c);
}

// ---- any file --------------------------------------------------------------------
const ext = n => (n.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase(), PHOTO = /^(jpe?g|png|webp|gif|bmp|avif|hei[cf]|svg|tiff?)$/, MEDIA = /^(mp[34]|m4[av]|mov|avi|mkv|webm|wav|ogg|flac|aac|wmv)$/;
export async function readFile(file, step) {
  const x = ext(file.name); if (file.size > MAX) no('This file is over 100 MB. Split it, or paste the part you need.'); if (!file.size) no('This file is empty.');
  if (MEDIA.test(x) || /^(audio|video)\//.test(file.type)) no('Sound and video cannot be read. Paste the transcript instead, or add its subtitles file (.srt or .vtt).');
  if (PHOTO.test(x) || file.type.startsWith('image/')) return { text: PIC, pics: [await photo(file)], note: '' };
  return readBytes(new Uint8Array(await file.arrayBuffer()), file.name, step);
}
export async function readBytes(b, name, step, deep = true) {
  const x = ext(name), head = String.fromCharCode(...b.subarray(0, 1024)), done = (t, note = '') => { const s = tidy(t.replaceAll(PIC, '')); if (!s) no('No words were found in this file.'); return { text: s, pics: [], note }; };
  if (head.includes('%PDF-')) { const r = await pdf(b, step); if (!r.text.trim()) no('No words were found in this file.'); return r; }
  if (head.startsWith('\xd0\xcf\x11\xe0')) no('This is an older Office file, or one locked with a password. Open it and save it as .docx, .pptx, .xlsx or PDF, then add that.');
  if (head.startsWith('PK')) {
    const z = await unzip(b), t = await office(z, name, step); if (t !== null) return done(t); if (!deep) no('A zip inside a zip cannot be read.');
    const out = [], pics = [], left = []; let n = 0;
    for (const [p, get] of z) { if (/(^|\/)(\.|__MACOSX|node_modules\/)/.test(p)) continue; if (++n > 60) { left.push(p); continue; } step?.(`Reading ${p.split('/').pop()}`); try { const d = await get(), r = PHOTO.test(ext(p)) ? { text: PIC, pics: [await photo(new File([d], p, { type: `image/${ext(p) === 'svg' ? 'svg+xml' : ext(p)}` }))] } : MEDIA.test(ext(p)) ? no('sound') : await readBytes(d, p, null, false); out.push(`=== ${p} ===\n${r.text}`); pics.push(...r.pics); } catch (e) { if (!(e instanceof ReadError)) throw e; left.push(p); } }
    if (!out.length) no('Nothing in this zip file could be read.'); return { text: out.join('\n\n'), pics, note: left.length ? `${left.length} ${left.length === 1 ? 'file' : 'files'} in the zip could not be read and ${left.length === 1 ? 'was' : 'were'} left out.` : '' };
  }
  const s = text(b);
  if (/^\s*\{\\rtf/.test(s)) return done(rtf(s)); if (/^(html?|xhtml)$/.test(x) || /^\s*(<!doctype html|<html)/i.test(s)) return done(html(s)); if (/^(srt|vtt)$/.test(x)) return done(subtitles(s));
  if (x === 'ipynb') try { return done(JSON.parse(s).cells.map(c => [].concat(c.source).join('')).join('\n\n')); } catch (e) { if (e instanceof ReadError) throw e; }
  return done(s);
}
