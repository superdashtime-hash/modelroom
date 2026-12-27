// Talks to server.mjs, which holds the API key. Without that server (a plain file host), `connected` is false and the app uses its built-in hints.
export const connected = window.claude ? Promise.resolve(false) : fetch('api/status').then(r => r.ok ? r.json() : null).then(s => s?.ai === true).catch(() => false);
export async function call(name, body, on, signal) { // on(line) for every line; resolves with the last one
  const r = await fetch(`api/${name}`, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const bad = code => Object.assign(new Error(code), { code }); if (!r.ok) throw bad((await r.json().catch(() => ({}))).error || 'failed');
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = '', last = null;
  for (;;) {
    const { value, done } = await reader.read(); rest += value || ''; const lines = rest.split('\n'); rest = lines.pop();
    for (const l of lines) if (l) { const v = JSON.parse(l); if (v.error) throw bad(v.error); if (v.done) last = v; else on(v); }
    if (done) break;
  }
  if (!last) throw bad('failed'); return last;
}
