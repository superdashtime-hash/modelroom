// The Stage owns everything that is the same for every subject: renderer, studio light, spring camera,
// picking, cross-section plane, hotspots and pinned notes. Models plug into it (see js/models/README.md).
import * as THREE from 'three';
import { OrbitControls } from '../../vendor/OrbitControls.js';
import { RoomEnvironment } from '../../vendor/RoomEnvironment.js';
import { createStore } from './store.js';
import { Doodle } from './doodle.js';

const RAD = Math.PI / 180;

export class Stage {
  constructor({ canvas, overlay, onSelect, onHotspot, onFrame, onAnnotate, onHover }) {
    Object.assign(this, { canvas, overlay, onSelect, onHotspot, onFrame, onAnnotate, onHover });
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.localClippingEnabled = true;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(r), .04).texture;
    this.camera = new THREE.PerspectiveCamera(35, 1, .05, 80);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: .08, minDistance: 1.2, maxDistance: 24, rotateSpeed: .8 });
    this.controls.addEventListener('start', () => { this.fly = null; this.rest(); });
    this.holder = new THREE.Group(); this.quiet = 0; this.sway = { w: 0, t: 0, at: 0 }; // entrance and idle motion live here, outside the models
    this.key = new THREE.DirectionalLight(0xffffff, 2.2); this.key.position.set(-3, 5, 4);
    this.key.castShadow = true; this.key.shadow.mapSize.set(1024, 1024); this.key.shadow.bias = -.0008; this.key.shadow.normalBias = .03;
    Object.assign(this.key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 1, far: 14 });
    this.rim = new THREE.DirectionalLight(0xffffff, 1.2); this.rim.position.set(4, 2, -4);
    this.scene.add(this.key, this.rim, this.holder);
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 99);
    this.ray = new THREE.Raycaster();
    this.insets = { left: 0, right: 0, top: 0, bottom: 0 };
    this.pins = []; this.notes = []; this.clock = new THREE.Clock(); this.rr = 0;
    this.motion = matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedOverride = null;
    this.bindPointer();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas.parentElement);
    r.setAnimationLoop(() => this.frame());
  }
  get reduced() { return this.reducedOverride ?? this.motion.matches; }

  async load(lesson, factory) {
    this.unload();
    const token = this.token = {};
    this.plane.normal.set(0, 0, -1); this.plane.constant = 99; // models may re-aim the cutting plane
    const model = await factory({ stage: this, plane: this.plane, data: lesson.model.data || {} });
    if (this.token !== token) return null;
    this.lesson = lesson; this.model = model; this.store = createStore(lesson);
    if (this.reduced) this.store.set({ playing: false });
    this.store.live.move = !this.reduced; model.update(this.store.live, 0); // so `measure` and anchors are valid from the first call
    this.holder.add(model.group); this.holder.scale.setScalar(1);
    this.key.intensity = lesson.look.keyLight ?? 2.2;
    this.scene.environment && (this.envLevel = lesson.look.environment ?? 1);
    model.group.traverse(o => { if (o.material && 'envMapIntensity' in o.material) o.material.envMapIntensity = this.envLevel; });
    this.plainLines(); this.buildPins();
    this.renderer.toneMappingExposure = lesson.look.exposure ?? 1;
    this.goTo(Object.keys(lesson.cameras)[0], true);
    return this.store;
  }
  // style: 'doodle' or anything else for the normal look. chalk: light ink, for dark pages.
  setStyle(style, chalk) { if (style !== 'doodle') { this.doodle?.dispose(); this.doodle = null; } else this.doodle ??= new Doodle(this.renderer); this.chalk = chalk; this.plainLines(); }
  // Lines, dots and labels are already drawings: keep them out of the depth picture so they do not get an outline of their own.
  plainLines() { this.model?.group.traverse(o => { if (o.isLine || o.isSprite || o.isPoints) for (const m of [].concat(o.material)) { m.userData.dw ??= m.depthWrite; m.depthWrite = m.userData.dw && !this.doodle; } }); }
  draw() { if (this.doodle) this.doodle.render(this.scene, this.camera, { chalk: this.chalk, t: this.reduced ? 0 : performance.now() / 1000 }); else this.renderer.render(this.scene, this.camera); }
  // Dark theme: ink lines and labels turn light so they still show. Colors that carry meaning stay as they are.
  tint(dark) {
    if (!this.model) return; const all = { graph: 1, circle: 1 }[this.lesson.model.type], only = { fraction: 'line', surface: 'axes' }[this.lesson.model.type], c = new THREE.Color(), hsl = {};
    const flip = m => { if (!m?.color) return; const u = m.userData; u.c0 ??= m.color.clone(); m.color.copy(u.c0); c.copy(u.c0).getHSL(hsl, THREE.SRGBColorSpace); if (dark && hsl.l < .36) m.color.setHSL(hsl.h, hsl.s * .6, .84 - hsl.l * .4, THREE.SRGBColorSpace); };
    const visit = (o, mesh) => { if (o.material && (mesh || o.isLine || o.isSprite)) [].concat(o.material).forEach(flip); };
    this.model.group.traverse(o => visit(o, all)); if (only) this.model.parts[only]?.traverse(o => visit(o, true));
  }
  // Slow devices get fewer pixels, then no shadows, instead of a stuttering model.
  pace(dt) {
    this.slow = (this.slow ?? 0) * .95 + (dt > .034 ? 1 : 0) * .05; this.frames = (this.frames || 0) + 1; if (this.slow < .6 || this.frames < 90) return;
    this.frames = 0; const r = this.renderer, p = r.getPixelRatio(); if (p > 1) { r.setPixelRatio(Math.max(1, p * .75)); this.resize(); } else if (this.key.castShadow) this.key.castShadow = false;
  }
  unload() {
    if (!this.model) return;
    this.holder.remove(this.model.group);
    this.model.group.traverse(o => { o.geometry?.dispose(); if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose(); m.dispose(); }); });
    this.model = null; this.overlay.replaceChildren(); this.pins = []; this.notes = [];
  }

  // ---- camera -------------------------------------------------------------
  goTo(cam, snap = false) {
    const k = typeof cam === 'string' ? this.lesson.cameras[cam] : cam;
    if (!k) return;
    this.lastCam = k; this.rest();
    this.fly = { az: k.azimuth * RAD, el: k.elevation * RAD, d: k.distance * this.fit(), t: new THREE.Vector3(...(k.target || [0, 0, 0])) };
    if (snap || this.reduced) this.stepCamera(1);
  }
  fit() { // keep the framing the author chose, whatever room the panels leave
    const { w, h } = this.size(), i = this.insets;
    return Math.min(5, Math.max(1, h / Math.max(80, Math.min(h - i.top - i.bottom, (w - i.left - i.right) * ({ 'blocks': .66, atom: .84 }[this.lesson?.model.type] || 1.02)))));
  }
  stepCamera(k) {
    const f = this.fly, c = this.camera, t = this.controls.target;
    const o = c.position.clone().sub(t); let d = o.length() || 5;
    let az = Math.atan2(o.x, o.z), el = Math.asin(Math.max(-1, Math.min(1, o.y / d)));
    let da = (f.az - az) % (2 * Math.PI); if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
    az += da * k; el += (f.el - el) * k; d += (f.d - d) * k; t.lerp(f.t, k);
    c.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(t);
    if (k === 1 || (Math.abs(da) < .001 && Math.abs(f.d - d) < .002 && t.distanceTo(f.t) < .001)) this.fly = null;
  }
  // The model swings in from the side when a topic opens. Points on it wait until it has arrived.
  arrive() {
    if (this.reduced || !this.model) return this.overlay.classList.remove('arriving');
    if (this.fly) this.stepCamera(1); const o = this.camera.position.clone().sub(this.controls.target), s = new THREE.Spherical().setFromVector3(o);
    const fly = { az: s.theta, el: Math.PI / 2 - s.phi, d: s.radius, t: this.controls.target.clone() }; s.theta -= this.lesson.model.type === 'globe' ? 1.9 : .75; s.radius *= 1.3;
    this.camera.position.setFromSpherical(s).add(this.controls.target); this.fly = fly; this.intro = 0; this.overlay.classList.add('arriving'); clearTimeout(this.late); this.late = setTimeout(() => this.overlay.classList.remove('arriving'), 900); // on slow machines, do not wait for the last frame
  }
  cheer() { if (!this.reduced) this.hop = 0; } // a small bounce when a challenge is solved
  rest() { this.quiet = 0; Object.assign(this.sway, { w: 0, t: 0, at: 0 }); }
  // Left alone, the view drifts a few degrees from side to side so the depth stays visible. It stops for the pointer, a selection
  // or a note, and never runs where the lesson reads the camera's own position (the globe).
  idle(dt) {
    const s = this.sway, ok = !this.reduced && !this.fly && !this.over && !this.annotating && !this.store.target.selected && this.lesson.model.type !== 'globe';
    this.quiet = ok ? this.quiet + dt : 0; s.w += ((this.quiet > 2.5 ? 1 : 0) - s.w) * (1 - Math.exp(-dt * 1.2)); if (this.quiet > 2.5) s.t += dt;
    if (s.w < .002) return; const at = .11 * s.w * Math.sin(s.t * .5), d = at - s.at; s.at = at;
    this.camera.position.sub(this.controls.target).applyAxisAngle(this.camera.up, d).add(this.controls.target);
  }
  breathe(dt) { // overall scale: grow in on arrival, bounce on success
    let k = 1; if (this.intro !== undefined) { this.intro += dt; const t = Math.min(1, this.intro / .8); k = .72 + .28 * (1 - (1 - t) ** 3); if (t === 1) { this.intro = undefined; this.overlay.classList.remove('arriving'); } }
    if (this.hop !== undefined) { this.hop += dt; const t = this.hop / .5; if (t >= 1) this.hop = undefined; else k *= 1 + .05 * Math.sin(Math.PI * t); }
    this.holder.scale.setScalar(this.reduced ? 1 : k); if (this.reduced) this.overlay.classList.remove('arriving');
  }
  nudge(dAz, dEl, zoom = 1) {
    const o = this.camera.position.clone().sub(this.controls.target), s = new THREE.Spherical().setFromVector3(o);
    s.theta += dAz; s.phi = Math.min(3, Math.max(.1, s.phi - dEl));
    s.radius = Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, s.radius * zoom));
    this.rest(); this.fly = { az: s.theta, el: Math.PI / 2 - s.phi, d: s.radius, t: this.controls.target.clone() };
  }
  size() { const p = this.canvas.parentElement; return { w: Math.max(1, p.clientWidth), h: Math.max(1, p.clientHeight) }; }
  setInsets(i) { this.insets = { ...this.insets, ...i }; this.resize(); if (this.lastCam) this.goTo(this.lastCam); }
  resize() {
    const { w, h } = this.size(), i = this.insets;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, (i.right - i.left) / 2, (i.bottom - i.top) / 2, w, h);
    this.camera.updateProjectionMatrix();
  }

  // ---- picking ------------------------------------------------------------
  hit(x, y) {
    const b = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((x - b.left) / b.width * 2 - 1, 1 - (y - b.top) / b.height * 2), this.camera);
    return this.firstHit();
  }
  firstHit() {
    const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    for (const h of this.ray.intersectObjects(this.model.pickables, true)) {
      if (!shown(h.object)) continue;
      if (h.object.material.clippingPlanes?.some(p => p.distanceToPoint(h.point) < 0)) continue;
      let o = h.object; while (o && !o.userData.part) o = o.parent;
      if (o) return { part: o.userData.part, object: o, point: h.point };
    }
    return null;
  }
  bindPointer() {
    let down = null, last = 0; this.canvas.addEventListener('pointerenter', e => { this.over = e.pointerType !== 'touch'; });
    this.canvas.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    this.canvas.addEventListener('pointerup', e => {
      if (!down || !this.model || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const h = this.hit(e.clientX, e.clientY);
      if (this.annotating) { if (h) this.onAnnotate(h, e); return; }
      this.onSelect(h?.part ?? null);
    });
    this.canvas.addEventListener('pointermove', e => {
      if (e.buttons || !this.model || e.pointerType === 'touch' || performance.now() - last < 50) return;
      last = performance.now();
      const h = this.hit(e.clientX, e.clientY);
      this.canvas.style.cursor = this.annotating ? 'crosshair' : h ? 'pointer' : 'grab';
      this.hover = h?.part ?? null; this.onHover?.(this.hover, e.clientX, e.clientY);
    });
    this.canvas.addEventListener('pointerleave', () => { this.over = false; this.hover = null; this.onHover?.(null); });
  }

  // ---- hotspots and notes ---------------------------------------------------
  buildPins() {
    this.pins = this.lesson.hotspots.map((h, i) => {
      const b = document.createElement('button');
      b.className = 'pin'; b.style.setProperty('--i', i); b.type = 'button'; b.dataset.part = h.part;
      b.setAttribute('aria-label', `${h.label}. ${h.alt}`);
      const s = document.createElement('span'); s.textContent = h.label; b.append(s);
      b.addEventListener('click', () => this.onHotspot(h, b));
      this.overlay.append(b);
      return { el: b, def: h, hidden: false };
    });
  }
  addNote(note) { // note: { id, part, local:[x,y,z], text }
    const b = document.createElement('button');
    b.className = 'pin note'; b.type = 'button'; b.setAttribute('aria-label', `Your note: ${note.text}`);
    const s = document.createElement('span'); s.textContent = note.text; b.append(s);
    b.addEventListener('click', () => this.onHotspot({ note, part: note.part, label: 'Your note' }, b));
    this.overlay.append(b);
    this.notes.push({ el: b, note });
  }
  removeNote(id) { this.notes = this.notes.filter(n => n.note.id !== id || (n.el.remove(), false)); }
  partObject(id) { return this.model.parts[id]; }
  place(el, p) {
    const { w, h } = this.size(), q = p.clone().project(this.camera);
    const x = (q.x + 1) / 2 * w, y = (1 - q.y) / 2 * h, i = this.insets;
    const off = q.z > 1 || x < i.left + 6 || x > w - i.right - 6 || y < i.top || y > h - i.bottom;
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    el.classList.toggle('flip', x > w - i.right - 170);
    return !off;
  }
  updatePins() {
    const L = this.store.live, p = new THREE.Vector3();
    this.pins.forEach((pin, n) => {
      const h = pin.def; if (this.model.anchor(h.id, p) === false) { pin.el.hidden = true; return; }
      const layerOn = !h.layer || L.layers[h.layer] > .5;
      const on = this.place(pin.el, p) && layerOn && !this.pinsHidden;
      pin.el.hidden = !on;
      if (on && n === this.rr % this.pins.length) { // one occlusion test per frame is plenty
        const d = p.clone().sub(this.camera.position), dist = d.length();
        this.ray.set(this.camera.position, d.normalize());
        const f = this.firstHit();
        pin.el.classList.toggle('behind', !!f && f.part !== h.part && f.point.distanceTo(this.camera.position) < dist - .12);
      }
      pin.el.classList.toggle('on', this.store.target.selected === h.part);
    });
    this.rr++;
    for (const n of this.notes) {
      const o = this.partObject(n.note.part); if (!o) continue;
      n.el.hidden = !this.place(n.el, o.localToWorld(p.set(...n.note.local))) || this.pinsHidden;
    }
  }

  // ---- loop -----------------------------------------------------------------
  frame() {
    const dt = Math.min(.05, this.clock.getDelta());
    if (this.paused) return; // the topics page is showing
    if (!this.model) { this.renderer.clear(); return; }
    this.pace(dt); const L = this.store.live, tl = this.lesson.timeline;
    L.move = !this.reduced; this.store.tick(dt, this.reduced);
    if (tl) {
      const info = this.model.timeline?.(L) || {}, max = info.max ?? tl.max, rate = info.rate ?? tl.rate;
      this.timeMax = max;
      if (L.playing) {
        L.time += dt * rate;
        if (L.time > max) { if (tl.loop) L.time = tl.min + (L.time - tl.min) % (max - tl.min); else { L.time = max; this.store.set({ playing: false }); } }
      }
      if (L.time > max) L.time = max;
      this.store.target.time = L.time;
    }
    if (this.fly) this.stepCamera(this.reduced ? 1 : 1 - Math.exp(-dt * 4.2));
    this.controls.update(); this.idle(dt); this.breathe(dt);
    this.camera.lookAt(this.controls.target); this.camera.updateMatrixWorld();
    this.model.update(L, dt);
    this.holder.updateMatrixWorld(true);
    this.glow(performance.now() / 1000);
    this.updatePins();
    this.draw();
    this.onFrame?.(L);
  }
  glow(t) {
    const L = this.store.live, sel = this.store.target.selected;
    for (const id in this.model.parts) {
      const base = L.highlight.has(id) ? (this.reduced ? .32 : .26 + .12 * Math.sin(t * 3.2)) : 0;
      const v = Math.max(base, sel === id ? .34 : 0, this.hover === id ? .16 : 0);
      const o = this.model.parts[id];
      if (o.userData.glow === v) continue;
      o.userData.glow = v;
      o.traverse(m => {
        if (!m.material?.emissive || (m !== o && m.userData.part && m.userData.part !== id)) return;
        const u = m.material.userData;
        u.em ??= m.material.emissive.clone(); u.ei ??= m.material.emissiveIntensity;
        if (v > 0) { m.material.emissive.set(this.lesson.look.accent); m.material.emissiveIntensity = v; }
        else { m.material.emissive.copy(u.em); m.material.emissiveIntensity = u.ei; }
      });
    }
  }
}
