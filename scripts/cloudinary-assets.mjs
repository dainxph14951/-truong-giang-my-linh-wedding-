// Keep configured originals intact; optimize only URLs used to display photos.
export function optimizeCloudinaryImage(value) {
  if (typeof value !== 'string' || !value.startsWith('https://res.cloudinary.com/')
    || !value.includes('/image/upload/') || !/\.(jpe?g|webp)(?:\?|$)/i.test(value)
    || value.includes('c_crop')) return value;
  const width = Math.min(1200, Math.max(480, Math.ceil(Math.min(globalThis.innerWidth || 430, 600)
    * Math.min(globalThis.devicePixelRatio || 2, 2) / 160) * 160));
  const parts = value.split('/image/upload/');
  let suffix = parts[1];
  if (/^c_limit,w_\d+\//.test(suffix)) suffix = suffix.replace(/^c_limit,w_\d+\//, '');
  suffix = suffix.replace(/^f_auto\//, '').replace(/^q_auto(?::[^/]+)?\//, '');
  return parts[0] + '/image/upload/c_limit,w_' + width + '/f_auto/q_auto/' + suffix;
}

export function adaptCloudinaryPerformance(source) {
  if (source.includes('/* cloudinary-performance */')) return source;
  let adapted = source.replace(/("displayImageUrl",0,function\(([A-Za-z_$][\w$]*)\)\{)/g,
    (_, prefix, parameter) => prefix + parameter + '=(' + optimizeCloudinaryImage.toString() + ')(' + parameter + ');');
  // The cover is immediately useful; gallery thumbnails may wait until nearby.
  adapted = adapted.replaceAll('className:"main-image",src:', 'className:"main-image",fetchPriority:"high",decoding:"async",src:')
    .replaceAll('children:(0,t.jsx)("img",{src:e,alt:""})', 'children:(0,t.jsx)("img",{loading:"lazy",decoding:"async",src:e,alt:""})')
    .replace(/preload:"public"===([a-zA-Z_$][\w$]*)\?"auto":"none"/g, 'preload:"public"===$1?"metadata":"none"');
  return adapted === source ? source : '/* cloudinary-performance */' + adapted;
}
