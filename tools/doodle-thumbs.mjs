// Redraws the topic pictures for the Doodle theme: node tools/doodle-thumbs.mjs [http://localhost:5173]
// Needs Playwright (npx playwright install chromium) and the app running at that address.
import fs from 'node:fs'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), base = process.argv[2] || 'http://localhost:5173', out = new URL('../scenes/thumbs/doodle/', import.meta.url);
const pick = { 'place-value': 'place-value-1000' }; // where the first topic would make a poor picture
fs.mkdirSync(out, { recursive: true }); const topics = JSON.parse(fs.readFileSync(new URL('../topics/index.json', import.meta.url))), first = {};
(function walk(o) { if (o && typeof o === 'object') { if (typeof o.scene === 'string' && o.id) first[o.scene] ??= o.id; Object.values(o).forEach(walk); } })(topics);
Object.assign(first, pick); const have = fs.readdirSync(new URL('../scenes/thumbs/', import.meta.url)).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5)).filter(s => first[s]), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const one = async s => {
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); await p.addInitScript(() => localStorage.setItem('modelroom', JSON.stringify({ coached: true, still: true, theme: 'light', look: 'doodle' })));
  await p.goto(`${base}/#${first[s]}`); await p.waitForFunction(() => window.modelroom?.rail?.lesson && !document.body.classList.contains('busy'), null, { timeout: 25000 }); await p.waitForTimeout(900);
  const url = await p.evaluate(() => { const S = window.modelroom.stage, i = S.insets, c = S.canvas, k = c.width / c.clientWidth; S.draw(); const w = c.clientWidth - i.left - i.right, h = c.clientHeight - i.top - i.bottom, n = Math.min(w, h) * 1.04, x = i.left + (w - n) / 2, y = i.top + (h - n) / 2, o = document.createElement('canvas'); o.width = o.height = 264; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x * k, y * k, n * k, n * k, 0, 0, 264, 264); return o.toDataURL('image/webp', .86); });
  fs.writeFileSync(new URL(`${s}.webp`, out), Buffer.from(url.split(',')[1], 'base64')); await p.close();
};
await Promise.all([0, 1, 2, 3].map(async () => { while (have.length) { const s = have.pop(); await one(s).catch(e => console.error(s, e.message)); } })); await b.close();
