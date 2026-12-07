import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import vm from 'node:vm';
const dist = new URL('../dist/', import.meta.url);
async function files(dir) {
  const results = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
    if (entry.isDirectory()) results.push(...await files(file)); else results.push(file);
  }
  return results;
}

test('published assets contain no platform domain, analytics host or DevTools detection', async () => {
  for (const file of await files(dist)) {
    if (!/\.(html|js|css|json|svg|webmanifest)$/.test(file.pathname)) continue;
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, /mongmer\.com|googletagmanager\.com|vercel\.live|ondevtoolopen|disable-devtool/i, file.pathname);
  }
});

test('media uses the owner Cloudinary account and template effects remain local', async () => {
  const config = JSON.parse(await readFile(new URL('../source/invitation.json', import.meta.url), 'utf8'));
  const assets = [];
  const cloudinary = [];
  function visit(value) {
    if (Array.isArray(value)) value.forEach(visit);
    else if (value && typeof value === 'object') Object.values(value).forEach(visit);
    else if (typeof value === 'string') {
      if (value.startsWith('https://res.cloudinary.com/')) {
        assert.ok(value.startsWith('https://res.cloudinary.com/dvglujyon/'));
        cloudinary.push(value);
      }
      if (value.startsWith('/media/')) assets.push(value);
      else if (/^(uploads|templates|audio|card-assets|assets)\//.test(value)) assets.push('/media/' + value);
    }
  }
  visit(config);
  assert.ok(cloudinary.length >= 14);
  assert.ok(assets.length >= 3);
  for (const asset of assets) assert.ok((await stat(new URL(asset.slice(1).split('?')[0], dist))).size > 0, asset);
});

test('providers and analytics cannot import authentication, tracking or lock code', async () => {
  const ctx = vm.createContext({});
  vm.runInContext(await readFile(new URL('_next/static/chunks/0fkzmx7iwrw85.js', dist), 'utf8'), ctx);
  const chunk = ctx.TURBOPACK[0];
  for (const [id, name, expected] of [[140867, 'Providers', 'invitation'], [808409, 'GoogleAnalytics', null]]) {
    let exports;
    const index = chunk.findIndex(value => value === id && typeof chunk[chunk.indexOf(value) + 1] === 'function');
    chunk[index + 1]({ i() { throw Error('Unexpected dependency'); }, s(values) { exports = values; } });
    assert.equal(exports[0], name);
    assert.equal(exports[2]({ children: 'invitation' }), expected);
  }
});
