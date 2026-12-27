// Scene state. `target` is what the learner (or lesson, or tutor) asked for;
// `live` eases toward it every frame, and is what models draw and measure.
export function createStore(lesson) {
  const params = {}, layers = {}, layerLive = {};
  for (const p of lesson.params) params[p.id] = p.default;
  for (const l of lesson.layers) { layers[l.id] = l.default; layerLive[l.id] = l.default ? 1 : 0; }
  const discrete = new Set(lesson.params.filter(p => p.discrete).map(p => p.id));
  const st = lesson.stage;
  const target = {
    params, layers,
    explode: 0,
    section: st.section?.default ?? 0,
    time: lesson.timeline?.default ?? 0,
    playing: !!lesson.timeline?.autoplay,
    selected: null,
  };
  const live = { ...target, params: { ...params }, layers: layerLive, highlight: new Set() };
  const subs = new Set();
  const store = {
    target, live,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    emit(why) { subs.forEach(fn => fn(why)); },
    // patch: { params, layers, explode, section, time, playing, selected } — the same shape a lesson step's `set` uses.
    set(patch, why = 'user') {
      for (const [k, v] of Object.entries(patch)) {
        if (k === 'params') {
          for (const [id, val] of Object.entries(v)) {
            const def = lesson.params.find(p => p.id === id);
            if (def) params[id] = Math.min(def.max, Math.max(def.min, +val));
          }
        } else if (k === 'layers') {
          for (const id in v) if (id in layers) layers[id] = !!v[id];
        } else target[k] = v;
      }
      if ('time' in patch) live.time = patch.time;
      if ('playing' in patch) live.playing = patch.playing;
      if ('selected' in patch) live.selected = patch.selected;
      store.emit(why);
    },
    tick(dt, reduced) {
      const k = reduced ? 1 : 1 - Math.exp(-dt * 7);
      const ease = (a, b) => (Math.abs(b - a) < 1e-4 ? b : a + (b - a) * k);
      for (const id in params) live.params[id] = discrete.has(id) ? params[id] : ease(live.params[id], params[id]);
      for (const id in layers) layerLive[id] = ease(layerLive[id], layers[id] ? 1 : 0);
      live.explode = ease(live.explode, target.explode);
      live.section = ease(live.section, target.section);
    },
  };
  return store;
}
