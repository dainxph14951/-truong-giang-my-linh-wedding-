import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { invitationSiteUrl, renderInvitation } from '../scripts/render-invitation.mjs';

const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const original = JSON.parse(await readFile(new URL('../source/invitation.json', import.meta.url), 'utf8'));

function packets(page) {
  return [...page.matchAll(/<script>self\.__next_f\.push\(([\s\S]*?)\)<\/script>/g)]
    .map(match => JSON.parse(match[1]))
    .filter(packet => packet[0] === 1)
    .flatMap(packet => packet[1].split('\n'))
    .flatMap(row => {
      try { return [JSON.parse(row.slice(row.indexOf(':') + 1))]; } catch { return []; }
    });
}

test('updated text, arrays and image links reach React and share metadata', () => {
  const config = structuredClone(original);
  config.guestInvite.name = 'Khách mới';
  const data = config.initialData.payload.data;
  data.basicInfo.groomFullName = 'Tên mới';
  data.introMent.description = 'Nội dung mới\nDòng thứ hai';
  data.gallery.images = ['/media/photos/new.jpg', 'https://example.com/new.jpg'];
  data.mainScreen.image = '/media/photos/cover.jpg';
  data.urlShare.title = 'Đám cưới mới';
  data.urlShare.image = '/media/photos/share.jpg';
  const page = renderInvitation(html, config);
  const rows = packets(page);
  const props = rows.find(row => row?.[3]?.initialData)?.[3];
  assert.deepEqual(props.initialData, config.initialData);
  assert.deepEqual(props.guestInvite, config.guestInvite);
  assert.ok(page.includes('<title>Thân mời Khách mới | Đám cưới mới</title>'));
  assert.ok(page.includes('property="og:image" content="/media/photos/share.jpg"'));
  const metadata = rows.find(row => Array.isArray(row?.[0]) && row.some(element => element?.[1] === 'title'));
  assert.equal(metadata.find(element => element[1] === 'title')[3].children, 'Thân mời Khách mới | Đám cưới mới');
  assert.equal(metadata.find(element => element[3]?.property === 'og:image')[3].content, '/media/photos/share.jpg');
});

test('custom text cannot break out of inline scripts or HTML attributes', () => {
  const config = structuredClone(original);
  const text = '</script><script>alert("x")</script> & < >\u2028';
  config.guestInvite.name = text;
  config.guestInvite.message = text;
  const page = renderInvitation(html, config);
  assert.ok(!page.includes(text));
  assert.ok(page.includes('&lt;/script&gt;'));
  const props = packets(page).find(row => row?.[3]?.initialData)?.[3];
  assert.equal(props.guestInvite.name, text);
  assert.equal(props.guestInvite.message, text);
});

test('missing configuration and changed template fail visibly', () => {
  assert.throws(() => renderInvitation(html, {}), /source\/invitation.json/);
  assert.throws(() => renderInvitation('<html></html>', original), /tìm thấy 0/);
});

test('guest links personalize React and share metadata for both source URL formats', () => {
  for (const query of ['?guest=Anh%20Nam', '?Anh%20Nam']) {
    const page = renderInvitation(html, original, '/' + query, 'https://wedding.test');
    const rows = packets(page);
    const props = rows.find(row => row?.[3]?.initialData)?.[3];
    assert.equal(props.guestInvite.name, 'Anh Nam');
    assert.ok(page.includes('<title>Thân mời Anh Nam | Trường Giang ♥ Mỹ Linh</title>'));
    assert.ok(page.includes('content="https://wedding.test/?Anh%20Nam"'));
    assert.ok(page.includes('href="https://wedding.test/?Anh%20Nam"'));
    assert.ok(page.includes('src="/wishes-client.js"'));
  }
  assert.equal(original.guestInvite.name, 'Quý khách');
});

test('Vercel share previews use the public production domain and preserve the guest name', () => {
  const local = 'http://127.0.0.1:8010';
  const vercel = { VERCEL_PROJECT_PRODUCTION_URL: 'wedding.vercel.app', VERCEL_URL: 'wedding-preview.vercel.app' };
  const base = invitationSiteUrl(vercel, local);
  assert.equal(base, 'https://wedding.vercel.app');
  assert.equal(invitationSiteUrl({ VERCEL_URL: vercel.VERCEL_URL }, local), 'https://wedding-preview.vercel.app');
  assert.equal(invitationSiteUrl({ ...vercel, SITE_URL: 'https://wedding.example' }, local), 'https://wedding.example');
  assert.equal(invitationSiteUrl({}, local), local);
  const page = renderInvitation(html, original, '/?guest=M%E1%BB%B9+Linh', base);
  const url = 'https://wedding.vercel.app/?M%E1%BB%B9%20Linh';
  assert.ok(page.includes(`rel="canonical" href="${url}"`));
  assert.ok(page.includes(`property="og:url" content="${url}"`));
  assert.ok(page.includes('<title>Thân mời Mỹ Linh | Trường Giang ♥ Mỹ Linh</title>'));
  assert.ok(page.includes('property="og:image"'));
});

test('malformed and unsafe guest names cannot corrupt inline data or leak to the next guest', () => {
  const page = renderInvitation(html, original, '/?guest=%3C%2Fscript%3E%00%20%20A', 'https://wedding.test');
  const props = packets(page).find(row => row?.[3]?.initialData)?.[3];
  assert.equal(props.guestInvite.name, '</script> A');
  assert.ok(!page.includes('</script> A'));
  const clean = renderInvitation(html, original, '/?%ZZ', 'https://wedding.test');
  assert.equal(packets(clean).find(row => row?.[3]?.initialData)?.[3].guestInvite.name, 'Quý khách');
});
