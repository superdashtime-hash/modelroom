// Lets server.mjs use NVIDIA's hosted models. It takes the same request as the Claude client, sends it to NVIDIA's
// chat API, and returns the reply in the same shape, so the rest of the server does not need to know which one is in use.
export const NVIDIA_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const text = c => (typeof c === 'string' ? c : c.filter(b => b.type === 'text').map(b => b.text).join(''));
export function toChat({ model, system, messages, tools, max_tokens, output_config }) {
  const out = system ? [{ role: 'system', content: system }] : [];
  for (const m of messages) {
    const blocks = Array.isArray(m.content) ? m.content : [], calls = blocks.filter(b => b.type === 'tool_use'), results = blocks.filter(b => b.type === 'tool_result');
    if (results.length) out.push(...results.map(b => ({ role: 'tool', tool_call_id: b.tool_use_id, content: b.is_error ? `Error: ${b.content}` : String(b.content) })));
    else out.push({ role: m.role, content: blocks.some(b => b.type === 'image') ? blocks.map(b => (b.type === 'image' ? { type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } } : { type: 'text', text: b.text })) : text(m.content), ...(calls.length ? { tool_calls: calls.map(b => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input) } })) } : {}) });
  }
  return {
    model, messages: out, stream: true, max_tokens: Math.min(max_tokens, 32000),
    ...(tools?.length ? { tools: tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } })) } : {}),
    ...(/nemotron-3/.test(model) ? { chat_template_kwargs: { enable_thinking: output_config?.effort !== 'low' } } : {}), // quick replies for the tutor, full reasoning for writing chapters
  };
}
export function nvidiaClient({ apiKey, baseURL = 'https://integrate.api.nvidia.com/v1' }) {
  async function run(body, signal, onText) {
    const r = await fetch(`${baseURL}/chat/completions`, { method: 'POST', signal, headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify(toChat(body)) });
    if (!r.ok) throw Object.assign(new Error(`NVIDIA ${r.status}: ${(await r.text()).slice(0, 300)}`), { status: 502, code: { 401: 'bad_key', 402: 'bad_key', 403: 'bad_key', 429: 'rate_limited' }[r.status] || 'failed' });
    let rest = '', said = '', stop = null; const calls = [];
    const line = l => {
      if (!l.startsWith('data:')) return; const d = l.slice(5).trim(); if (!d || d === '[DONE]') return; const v = JSON.parse(d); if (v.error) throw new Error(`NVIDIA: ${JSON.stringify(v.error).slice(0, 300)}`);
      const c = v.choices?.[0]; if (!c) return; if (c.delta?.content) { said += c.delta.content; onText(c.delta.content); } // reasoning arrives in its own field and is not shown
      for (const t of c.delta?.tool_calls || []) { const k = calls[t.index ?? 0] ??= { id: '', name: '', args: '' }; if (t.id) k.id = t.id; if (t.function?.name) k.name = t.function.name; k.args += t.function?.arguments || ''; }
      if (c.finish_reason) stop = c.finish_reason;
    };
    for await (const part of r.body.pipeThrough(new TextDecoderStream())) { rest += part; const ls = rest.split('\n'); rest = ls.pop(); ls.forEach(line); } line(rest);
    if (!stop) throw new Error('NVIDIA: the reply was cut off');
    const used = stop === 'length' ? [] : calls.filter(Boolean); // a reply that ran out of room may hold half a tool call
    return { stop_reason: used.length ? 'tool_use' : { stop: 'end_turn', tool_calls: 'end_turn', length: 'max_tokens', content_filter: 'refusal' }[stop] || stop, content: [...(said ? [{ type: 'text', text: said }] : []), ...used.map((k, i) => ({ type: 'tool_use', id: k.id || `call_${i}`, name: k.name, input: JSON.parse(k.args || '{}') }))] };
  }
  return { beta: { messages: { stream(body, { signal } = {}) { const on = []; return { on(_, f) { on.push(f); return this; }, finalMessage: () => run(body, signal, t => on.forEach(f => f(t))) }; } } } };
}
