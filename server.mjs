// Serves the app and keeps the AI key (Claude, or NVIDIA through nvidia.mjs). The key is read from the environment (or .env) and never leaves this process.
// POST /api/tutor, /api/write and /api/own answer with one JSON object per line, so text shows up as it is written.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath, pathToFileURL } from 'node:url';
import Anthropic from '@anthropic-ai/sdk';
import { nvidiaClient, NVIDIA_MODEL } from './nvidia.mjs';
import { instructions } from './js/tutor/context.js'; import { Catalog } from './js/learn/catalog.js'; import { writeChapter } from './js/learn/writer.js'; import { JOBS, SCENES, accept } from './js/learn/own.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OPEN = new Set(['icons', 'manifest.json', 'sw.js', 'css', 'js', 'scenes', 'topics', 'data', 'vendor']); // the only folders a browser may read
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
const fail = (status, code) => Object.assign(new Error(code), { status, code });

export function createServer({ client = null, model = 'claude-opus-5-6', perMinute = 12, perDay = 500, trustProxy = false } = {}) {
  const extra = !/^claude-(opus|sonnet|fable)/.test(model) ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }; // if a safety check stops a harmless question, another model answers it
  const stream = (body, signal) => client.beta.messages.stream({ model, thinking: { type: 'adaptive' }, ...extra, ...body }, { signal });

  // ---- limits: this key pays for every visitor ---------------------------
  let day = '', used = 0, recent = new Map();
  const spend = req => {
    const today = new Date().toISOString().slice(0, 10), minute = Math.floor(Date.now() / 60000); if (today !== day) { day = today; used = 0; }
    if (recent.minute !== minute) { recent = new Map(); recent.minute = minute; }
    const who = (trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress, n = (recent.get(who) || 0) + 1; recent.set(who, n);
    if (n > perMinute) throw fail(429, 'rate_limited'); if (used >= perDay) throw fail(429, 'daily_limit'); used++;
  };

  // ---- tutor --------------------------------------------------------------
  const ids = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length < 60).slice(0, 60) : []);
  function tutorRequest(b) {
    if (!['elementary', 'middle', 'high', 'university'].includes(b?.grade) || !Array.isArray(b.history) || !b.history.length || b.history.length > 12) throw fail(400, 'bad_request');
    const messages = b.history.map((m, i) => { if (m?.role !== (i % 2 === b.history.length % 2 ? 'assistant' : 'user') || typeof m.content !== 'string' || !m.content.trim() || m.content.length > 6000) throw fail(400, 'bad_request'); return { role: m.role, content: m.content }; });
    if (messages[0].role !== 'user') messages.shift();
    messages.at(-1).content = `SCENE:\n${JSON.stringify(b.scene ?? {})}\n\nSTUDENT SAYS:\n${messages.at(-1).content}`;
    // Tool calls run in the browser, which sends Claude's own blocks back unchanged with the results.
    const turn = Array.isArray(b.turn) ? b.turn : []; if (turn.length > 8 || turn.length % 2 || turn.some((m, i) => m?.role !== (i % 2 ? 'user' : 'assistant') || !Array.isArray(m.content) || (i % 2 && m.content.some(c => c?.type !== 'tool_result')))) throw fail(400, 'bad_request');
    const parts = ids(b.can?.parts), sliders = ids(b.can?.sliders), tools = [];
    if (parts.length) tools.push({ name: 'point_at', description: 'Highlight a part of the model to draw the student’s attention to it.', eager_input_streaming: true, input_schema: { type: 'object', properties: { id: { type: 'string', enum: parts } }, required: ['id'] } });
    if (sliders.length) tools.push({ name: 'move_slider', description: 'Set one slider to show an effect. Refused while a slider challenge is unsolved.', eager_input_streaming: true, input_schema: { type: 'object', properties: { id: { type: 'string', enum: sliders }, value: { type: 'number' } }, required: ['id', 'value'] } });
    return { max_tokens: 8000, output_config: { effort: 'low' }, system: instructions(b.grade, !!b.plain), messages: [...messages, ...turn.map(m => ({ role: m.role, content: m.content }))], ...(tools.length ? { tools } : {}) };
  }
  async function tutor(b, send, signal) {
    const s = stream(tutorRequest(b), signal); s.on('text', t => send({ text: t }));
    const m = await s.finalMessage(); if (m.stop_reason === 'refusal') return send({ done: true, stop: 'refusal' });
    send({ done: true, stop: m.stop_reason, content: m.stop_reason === 'tool_use' ? m.content : undefined });
  }

  // ---- chapters that are on the map but not in the box ----------------------
  const read = p => JSON.parse(fs.readFileSync(path.join(ROOT, p))); let catalog;
  async function write(b, send, signal) { // the prompts are built here, so this cannot be used to ask for anything else
    const T = (catalog ??= new Catalog(read('topics/index.json'))).byId.get(b?.topic), i = b?.chapter; if (!T || T.ready || !Number.isInteger(i) || !T.parts[i]) throw fail(400, 'bad_request');
    await steady(send, async () => ({ chapter: await writeChapter(asker(signal), T, i, T.scene ? read(`scenes/${T.scene}.json`) : null, stage => send({ stage })) }));
  }
  const asker = signal => async (prompt, { images = [], plain = false } = {}) => {
    const content = images.length ? [...images.map(data => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } })), { type: 'text', text: prompt }] : prompt;
    const m = await stream({ max_tokens: 64000, output_config: { effort: plain ? 'low' : 'medium' }, messages: [{ role: 'user', content }] }, signal).finalMessage(); if (m.stop_reason !== 'end_turn') throw Object.assign(new Error(`stopped: ${m.stop_reason}`), m.stop_reason === 'refusal' ? { code: 'refused' } : {});
    const t = m.content.filter(c => c.type === 'text').map(c => c.text).join(''); return plain ? t : JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  };
  async function steady(send, job) { const beat = setInterval(() => send({}), 15000); try { send({ done: true, ...await job() }); } finally { clearInterval(beat); } } // keeps hosts from closing a quiet connection
  // ---- lessons from a student's own file or text: the prompts are built here too, with the text marked as material ------
  async function own(b, send, signal) {
    const a = accept(b?.job, b?.args); if (!a) throw fail(400, 'bad_request'); const S = b.job === 'chapter' && Object.hasOwn(SCENES, b.scene ?? '') ? read(`scenes/${b.scene}.json`) : null;
    await steady(send, async () => { try { return { result: await JOBS[b.job](asker(signal), a, S, stage => send({ stage })) }; } catch (e) { if (e.code === 'nothing') return { nothing: e.say }; throw e; } });
  }

  const code = e => ['rate_limited', 'daily_limit', 'bad_request', 'bad_key', 'refused'].includes(e.code) ? e.code : e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError ? 'bad_key' : e instanceof Anthropic.RateLimitError ? 'rate_limited' : 'failed';
  async function body(req, most) { const all = []; let n = 0; for await (const c of req) { n += c.length; if (n > most) throw fail(413, 'bad_request'); all.push(c); } try { return JSON.parse(Buffer.concat(all)); } catch { throw fail(400, 'bad_request'); } }
  const json = (res, status, v) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)); };

  async function api(req, res, name) {
    if (name === 'status' && req.method === 'GET') return json(res, 200, { ai: !!client });
    const run = { tutor, write, own }[name]; if (!run || req.method !== 'POST') return json(res, 404, { error: 'not_found' });
    if (!client) return json(res, 503, { error: 'no_key' });
    const from = req.headers.origin; if (from && URL.parse(from)?.host !== req.headers.host) return json(res, 403, { error: 'other_site' }); // other websites may not spend this key
    const stop = new AbortController(); res.on('close', () => stop.abort());
    const send = v => { if (res.destroyed) return; if (!res.headersSent) res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); res.write(JSON.stringify(v) + '\n'); };
    try { const b = await body(req, name === 'own' ? 13e6 : 300000); spend(req); await run(b, send, stop.signal); res.end(); } catch (e) {
      if (stop.signal.aborted) return; if (!e.code || e.status >= 500) console.error(name, e.status || '', e.message);
      if (res.headersSent) { send({ error: code(e) }); res.end(); } else json(res, e instanceof Anthropic.APIError || !e.status ? 502 : e.status, { error: code(e) });
    }
  }
  const packed = new Map(); // text files, compressed once each
  function file(req, res, p) {
    const rel = p === '/' ? 'index.html' : path.posix.normalize(p).slice(1), full = path.join(ROOT, rel), ok = rel === 'index.html' || (OPEN.has(rel.split('/')[0]) && !rel.split('/').some(x => x.startsWith('.')) && !rel.includes('\\'));
    if (!ok || !['GET', 'HEAD'].includes(req.method)) return json(res, 404, { error: 'not_found' });
    fs.stat(full, (err, st) => { if (err || !st.isFile()) return json(res, 404, { error: 'not_found' });
      const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`, h = { 'content-type': TYPES[path.extname(full)] || 'application/octet-stream', 'cache-control': 'no-cache', etag: tag, 'x-content-type-options': 'nosniff' };
      if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
      if (/\.(js|css|json|html|svg|txt)$/.test(full) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        const go = z => { res.writeHead(200, { ...h, 'content-encoding': 'gzip', vary: 'accept-encoding', 'content-length': z.length }); res.end(req.method === 'HEAD' ? undefined : z); }, old = packed.get(rel); if (old?.tag === tag) return go(old.z);
        return fs.readFile(full, (e, raw) => e ? json(res, 404, { error: 'not_found' }) : zlib.gzip(raw, (e2, z) => { if (e2) return res.destroy(); packed.set(rel, { tag, z }); go(z); }));
      }
      res.writeHead(200, { ...h, 'content-length': st.size }); if (req.method === 'HEAD') return res.end(); fs.createReadStream(full).on('error', () => res.destroy()).pipe(res); });
  }
  return http.createServer((req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return json(res, 400, { error: 'bad_request' }); } if (p.includes('\0')) return json(res, 400, { error: 'bad_request' });
    if (p.startsWith('/api/')) api(req, res, p.slice(5)); else file(req, res, p);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* no .env file: use the real environment */ }
  const E = process.env, key = E.ANTHROPIC_API_KEY?.trim(), nv = !key && E.NVIDIA_API_KEY?.trim(), port = +E.PORT || 5173;
  createServer({ client: key ? new Anthropic({ apiKey: key }) : nv ? nvidiaClient({ apiKey: nv }) : null, model: (nv ? E.NVIDIA_MODEL || NVIDIA_MODEL : E.CLAUDE_MODEL) || undefined, perMinute: +E.LIMIT_PER_MINUTE || undefined, perDay: +E.LIMIT_PER_DAY || undefined, trustProxy: E.TRUST_PROXY === '1' })
    .listen(port, () => console.log(`Modelroom: http://localhost:${port}  (AI ${key ? 'on, Claude' : nv ? 'on, NVIDIA' : 'off: no API key'})`));
}
