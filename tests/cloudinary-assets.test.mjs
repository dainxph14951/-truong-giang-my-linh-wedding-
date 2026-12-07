import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeCloudinaryImage, adaptCloudinaryPerformance } from '../scripts/cloudinary-assets.mjs';

test('photo transforms resize without compounding existing transformations', () => {
  const input = 'https://res.cloudinary.com/dvglujyon/image/upload/c_limit,w_2400/f_auto/q_auto/v1/photo.jpg';
  const optimized = optimizeCloudinaryImage(input);
  assert.equal(optimized, 'https://res.cloudinary.com/dvglujyon/image/upload/c_limit,w_960/f_auto/q_auto/v1/photo.jpg');
  assert.equal(optimizeCloudinaryImage(optimized), optimized);
});

test('cropped share images, QR codes, music and local assets stay intact', () => {
  for (const url of [
    'https://res.cloudinary.com/dvglujyon/image/upload/c_crop,g_north,w_4132,h_2169/c_scale,w_1200,h_630/q_auto:good/v1/share.jpg',
    'https://res.cloudinary.com/dvglujyon/image/upload/v1/qr.png',
    'https://res.cloudinary.com/dvglujyon/video/upload/v1/music.mp3',
    '/media/local.webp',
  ]) assert.equal(optimizeCloudinaryImage(url), url);
});

test('compiled asset performance patches are safe to build repeatedly', () => {
  const input = '"displayImageUrl",0,function(t){return t},"other",0,1';
  const patched = adaptCloudinaryPerformance(input);
  assert.ok(patched.includes('t=(function optimizeCloudinaryImage'));
  assert.equal(adaptCloudinaryPerformance(patched), patched);
});
