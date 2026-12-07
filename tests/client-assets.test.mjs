import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { optimizeCloudinaryImage } from '../scripts/cloudinary-assets.mjs';
import { adaptImageUrls } from '../scripts/client-assets.mjs';

// Execute the actual downloaded asset module, including its original helpers.
function loadAssetHelpers(source) {
  const context = vm.createContext({ URL, URLSearchParams });
  vm.runInContext(source, context);
  const modules = {};
  const moduleApi = {
    i(id) {
      if (id === 950382) return { default: { env: {} } };
      if (id === 620237) return { BRAND_CDN_DEFAULT: '/media' };
      throw new Error(`Unexpected dependency ${id}`);
    },
    s(exports, id = 46401) {
      modules[id] = {};
      for (let index = 0; index < exports.length; index += 3) {
        modules[id][exports[index]] = exports[index + 2];
      }
    },
  };
  const chunk = context.TURBOPACK[0];
  chunk.find(item => typeof item === 'function')(moduleApi);
  return modules[46401];
}

for (const filename of ['0ba11va~nzerr.js', '10zb4snxdls8w.js']) {
  test(`${filename}: preserve configured photos through normalization and display`, async () => {
    const source = await readFile(new URL(`../dist/_next/static/chunks/${filename}`, import.meta.url), 'utf8');
    const helpers = loadAssetHelpers(adaptImageUrls(source));
    const config = JSON.parse(await readFile(new URL('../source/invitation.json', import.meta.url), 'utf8'));
    const data = config.initialData.payload.data;
    const urls = [data.mainScreen.image, data.introMent.image, data.endingPhoto.image,
      data.profile.groom.imageObjectUrl, data.profile.bride.imageObjectUrl,
      ...data.gallery.images, ...data.account.groups.flatMap(group => group.accounts.map(account => account.qrImageUrl)),
      '/media/photos/cover.jpg', 'http://127.0.0.1:8010/media/photos/cover.jpg'];
    for (const url of urls) {
      for (const name of ['normalizeImageKeyForStore', 'normalizeNullableImageKeyForStore', 'toFileKeyForSave']) {
        assert.equal(helpers[name](url), url);
        assert.equal(helpers.displayImageUrl(helpers[name](url)), optimizeCloudinaryImage(url));
      }
    }
    assert.equal(helpers.normalizeImageKeyForStore('uploads/photo.jpg?crop=1,2,3,4'), 'uploads/photo.jpg?crop=1,2,3,4');
    assert.equal(helpers.staticAssetUrl('/media/photos/cover.jpg'), '/media/photos/cover.jpg');
    assert.equal(helpers.displayImageUrl('templates/photo.jpg'), '/media/templates/photo.jpg');
    assert.equal(helpers.normalizeImageKeyForStore(null), '');
    assert.equal(helpers.normalizeNullableImageKeyForStore(''), null);
    assert.equal(helpers.normalizeImageKeyForStore('javascript:alert(1)'), '');
    assert.equal(helpers.normalizeImageKeyForStore('//example.com/photo.jpg'), '');
  });
}
