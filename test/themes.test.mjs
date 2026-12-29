import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { LOOKS, lookOf, lessonColors } from '../js/ui/themes.js';
const rgb = c => { if (c[0] === '#') return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); const [h, s, l] = c.match(/[\d.]+/g).map(Number), a = s / 100 * Math.min(l / 100, 1 - l / 100), f = n => { const k = (n + h / 30) % 12; return l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
const lum = c => { const [r, g, b] = rgb(c).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
const scenes = fs.readdirSync('scenes').filter(f => f.endsWith('.json')).map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(`scenes/${f}`))]);
test('every theme keeps lesson text and buttons readable, light and dark', () => {
  for (const id of Object.keys(LOOKS)) for (const dark of [false, true]) for (const [n, s] of scenes) {
    const c = lessonColors(id, dark, s.look), at = `${id} ${dark ? 'dark' : 'light'} ${n}`; assert.ok(ratio(c.bg, c.dark ? '#eef6fa' : '#2e1a16') >= 7, `${at}: text`); assert.ok(ratio(c.accent, c.dark ? '#1b1413' : '#ffffff') >= 4.5, `${at}: button ${ratio(c.accent, c.dark ? '#1b1413' : '#ffffff')}`); assert.ok(ratio(c.accent, c.bg) >= 3, `${at}: accent`);
  }
});
test('an unknown saved theme falls back to Classic', () => { assert.equal(lookOf('nope'), 'classic'); assert.equal(lookOf('constructor'), 'classic'); assert.equal(lookOf(undefined), 'classic'); });
test('every theme but Classic has its own drawings, font and styles', async () => {
  const { ART, ICON } = await import('../js/ui/art.js'), css = fs.readFileSync('css/app.css', 'utf8');
  for (const [id, t] of Object.entries(LOOKS)) if (id !== 'classic') { assert.ok(ART[id] && t.fonts && css.includes(`[data-look=${id}]`), id); if (ICON[id]) assert.ok(ART[id].startsWith('<g>') && ART[id].includes('</g>'), `${id} icon`); }
});
