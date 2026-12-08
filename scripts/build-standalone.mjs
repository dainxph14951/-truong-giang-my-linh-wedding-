// Prepare the checked-in browser assets for independent hosting. No downloads.
import { readFile, writeFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { adaptImageUrls, adaptLocationMaps, adaptWishesApi, removePlatformBranding } from './client-assets.mjs';
import { invitationSiteUrl, renderInvitation } from './render-invitation.mjs';
import { adaptCloudinaryPerformance } from './cloudinary-assets.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const providerStub = 'e=>{e.s(["Providers",0,function({children}){return children}],140867)}';
const authStub = `(e,t,r)=>{Object.defineProperty(r,"__esModule",{value:true});Object.assign(r,{
  useSession:()=>({data:null,status:"unauthenticated",update:async()=>null}),
  SessionProvider:({children})=>children,
  getSession:async()=>null,getCsrfToken:async()=>null,getProviders:async()=>({}),
  signOut:async()=>({url:"/"}),signIn:async()=>{throw new Error("Đăng nhập không được sử dụng trong thiệp độc lập.")}
})}`;
function removePlatformProviders(source) {
  const context = vm.createContext({});
  vm.runInContext(source, context, { timeout: 3000 });
  for (const chunk of context.TURBOPACK || []) {
    for (let i = 0; i < chunk.length; i++) {
      if (typeof chunk[i] !== 'function') continue;
      const factory = chunk[i].toString();
      if (factory.includes('"Providers",0')) source = source.replace(factory, providerStub);
      if (factory.includes('"GoogleAnalytics",0')) source = source.replace(factory, 'e=>{e.s(["GoogleAnalytics",0,function(){return null}],808409)}');
      if (chunk[i - 1] === 561082) source = source.replace(factory, authStub);
      if (chunk[i - 1] === 691560) source = source.replace(factory, 'e=>{e.s(["IS_STAGING",0,true,"SITE_URL",0,globalThis.location?.origin||"http://localhost"])}');
    }
  }
  return source;
}
function localUrls(source) {
  return source
    .replaceAll('https://api.mongmer.com', '/api')
    .replaceAll('https://img.mongmer.com', '/media')
    .replaceAll('https://assets.mongmer.com', '/media')
    .replaceAll('https://www.facebook.com/hello.mongmer', '/')
    .replaceAll('https://mongmer.com', 'http://localhost')
    .replaceAll('mongmer.com', 'localhost')
    .replaceAll('Mộng Mer', 'Thiệp cưới')
    .replaceAll('Mộng mer', 'Thiệp cưới');
}
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { await walk(file); continue; }
    if (!['.html', '.js', '.css', '.json', '.webmanifest', '.svg'].includes(path.extname(file))) continue;
    let source = await readFile(file, 'utf8');
    if (entry.name === '0fkzmx7iwrw85.js' || entry.name === '0zpd6tu0l25rb.js') source = removePlatformProviders(source);
    if (entry.name === '18186x41ilqot.js') {
      source = '(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,933370,(e,t,n)=>{t.exports=Object.assign(function(){},{isRunning:false,isSuspend:true,DetectorType:{}})}]);';
    }
    if (file.includes('/_next/static/chunks/') && file.endsWith('.js')) {
      source = adaptCloudinaryPerformance(removePlatformBranding(adaptWishesApi(adaptImageUrls(source))));
      source = adaptLocationMaps(source);
    }
    if (entry.name === 'site.webmanifest') {
      const manifest = JSON.parse(source);
      manifest.icons = [];
      source = JSON.stringify(manifest, null, 2) + '\n';
    }
    // This is a local client-rendered app, not an SSR response from the original
    // platform. Mount its React tree directly instead of hydrating stale markup.
    if (entry.name === '0cbmzj5s41l8b.js') source = source.replace('"__next_error__"===document.documentElement.id?', 'true?');
    if (entry.name.startsWith('turbopack-')) source = source.replace(/;\(function\(\)\{try\{if\(typeof document==="undefined"[\s\S]*$/, '');
    // Remove analytics preload tags; analytics providers themselves were removed above.
    if (file.endsWith('.html')) source = source.replace(/<link\b[^>]*href="https:\/\/www\.googletagmanager\.com[^>]*\/>/g, '');
    source = localUrls(source);
    // Inert analytics helper URLs in unused shared modules are kept local, too.
    source = source.replaceAll('https://www.googletagmanager.com', '/disabled-analytics');
    await writeFile(file, source);
  }
}
await walk(dist);
for (const asset of ['favicon.ico', 'assets/mongmer/pop/logo-horizontal.png', 'assets/mongmer/pop/icon-32.png', 'assets/mongmer/pop/icon-180.png', 'assets/mongmer/pop/icon-512.png']) {
  await rm(path.join(dist, asset), { force: true });
}
const config = JSON.parse(await readFile(path.join(root, 'source/invitation.json'), 'utf8'));
const htmlPath = path.join(dist, 'index.html');
const siteUrl = invitationSiteUrl(process.env, 'https://truong-giang-my-linh-wedding.vercel.app');
await writeFile(htmlPath, renderInvitation(await readFile(htmlPath, 'utf8'), config, '/', siteUrl));
console.log('Standalone assets prepared. Platform dependencies removed; personal media uses your Cloudinary CDN.');
