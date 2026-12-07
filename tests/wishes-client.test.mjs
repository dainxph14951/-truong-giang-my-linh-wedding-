import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { adaptWishesApi } from '../scripts/client-assets.mjs';

const source = await readFile(new URL('../dist/wishes-client.js', import.meta.url), 'utf8');
function client(fetch) {
  const context = vm.createContext({ fetch, crypto: { randomUUID }, AbortController, setTimeout, clearTimeout });
  vm.runInContext(source, context);
  return { context, api: context.weddingWishes };
}

test('the actual downloaded guestbook module uses the adapter without changing UI components', async () => {
  const { context, api } = client(() => { throw Error('Unexpected request'); });
  const chunk = await readFile(new URL('../dist/_next/static/chunks/0iznm7ninsytb.js', import.meta.url), 'utf8');
  vm.runInContext(adaptWishesApi(chunk), context);
  const factory = context.TURBOPACK[0].find(item => typeof item === 'function' && item.toString().includes('fetchGuestbookEntries'));
  let exports;
  factory({ i: () => ({}), s: values => { exports = values; } });
  assert.equal(exports[2], api.list);
  assert.equal(exports[5], api.submit);
});

test('all pages of stored wishes are loaded and mapped to the existing UI format', async () => {
  const urls = [];
  const { api } = client(async url => {
    urls.push(url);
    const count = urls.length === 1 ? 100 : 1;
    return { ok: true, json: async () => ({ wishes: Array.from({ length: count }, (_, i) => ({
      id: String(urls.length * 100 + i), name: 'Khách', message: 'Hạnh phúc ♥', created_at: '2027-01-17T00:00:00Z',
    })) }) };
  });
  const rows = await api.list('original-card');
  assert.equal(rows.length, 101);
  assert.equal(rows[0].createdAt, '2027-01-17T00:00:00Z');
  assert.deepEqual(urls, ['/api/wishes?offset=0', '/api/wishes?offset=100']);
});

test('retry reuses the UUID; success requires a matching database receipt', async () => {
  const sent = [];
  const { api } = client(async (url, options) => {
    assert.equal(url, '/api/wishes');
    const body = JSON.parse(options.body);
    sent.push(body);
    return { ok: true, json: async () => ({ saved: true, id: sent.length === 1 ? 'wrong' : body.id }) };
  });
  const input = { name: '  Bạn thân ', message: ' Chúc hạnh phúc ♥ ', inviteId: 'old-invite' };
  await assert.rejects(api.submit('old-card', input), /Chưa thể xác nhận/);
  const saved = await api.submit('old-card', input);
  assert.equal(saved.id, sent[0].id);
  assert.deepEqual(sent[0], sent[1]);
  assert.equal(saved.name, 'Bạn thân');
  assert.equal(saved.message, 'Chúc hạnh phúc ♥');
  assert.ok(!Object.hasOwn(sent[0], 'inviteId'));
  assert.ok(saved.createdAt);
});

test('API errors remain visible through the existing form', async () => {
  const { api } = client(async () => ({ ok: false, json: async () => ({ code: 'rate_limited' }) }));
  await assert.rejects(api.submit('card', { name: 'A', message: 'B' }), /30 giây/);
});
