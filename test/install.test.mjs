import test from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
const M = JSON.parse(fs.readFileSync('manifest.json', 'utf8')), page = fs.readFileSync('index.html', 'utf8');
test('the app can be installed', () => {
  assert.match(page, /<link rel="manifest" href="manifest\.json">/); assert.equal(M.display, 'standalone'); assert.ok(M.name && M.short_name);
  for (const k of ['id', 'start_url', 'scope']) assert.equal(M[k], './', `${k} must be relative: the site lives in a subfolder`);
  for (const i of M.icons) { const b = fs.readFileSync(i.src); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes, i.src); }
  for (const s of ['192x192', '512x512']) assert.ok(M.icons.some(i => i.sizes === s && !i.purpose), s);
});
