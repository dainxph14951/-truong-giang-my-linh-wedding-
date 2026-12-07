// The downloaded app normalizes image keys before rendering. Its CDN-only
// normalizers discard otherwise valid external and local image URLs.
export function adaptImageUrls(source) {
  if (!source.includes('/* local-asset-paths */')) {
    const updated = source.replace(/("(?:staticAssetUrl|fileKeyToUrl)",0,)([A-Za-z_$][\w$]*)(?=,|\])/g,
      (_, prefix, original) => `${prefix}function(value){return typeof value==="string"&&value.startsWith("/")&&!value.startsWith("//")?value:${original}(value)}`)
      .replace(/("displayOriginalImageUrl",0,function\(e\)\{)/g, '$1if(typeof e==="string"&&e.startsWith("/media/"))return e.split("?")[0];');
    if (updated !== source) source = '/* local-asset-paths */' + updated;
  }
  if (source.includes('/* local-image-urls-v2 */')) return source;
  if (source.includes('/* local-image-urls */')) {
    return '/* local-image-urls-v2 */' + source
      .replaceAll('function(value){return (', 'function(value){if(typeof value==="string"&&value.startsWith("/media/"))return value;return (')
      .replace(/("displayImageUrl",0,function\(e\)\{)/g, '$1if(typeof e==="string"&&e.startsWith("/media/"))return e;');
  }
  const adapted = source.replace(
    /("(normalizeImageKeyForStore|normalizeNullableImageKeyForStore|toFileKeyForSave)",0,)(function\([^)]*\)\{[^{}]*\}|[A-Za-z_$][\w$]*)(?=,)/g,
    (_match, prefix, name, original) => {
      const empty = name === 'normalizeNullableImageKeyForStore' ? 'null' : '""';
      return `${prefix}function(value){if(typeof value==="string"&&value.startsWith("/media/"))return value;return (${original})(value)||(/^(https?:\\/\\/|\\/(?!\\/))/i.test(value||"")?value:${empty})}`;
    },
  );
  return adapted === source ? source : '/* local-image-urls-v2 */' + adapted.replace(/("displayImageUrl",0,function\(e\)\{)/g, '$1if(typeof e==="string"&&e.startsWith("/media/"))return e;');
}

export function adaptWishesApi(source) {
  return source
    .replace(/("fetchGuestbookEntries",0,)[A-Za-z_$][\w$]*(?=,|\])/g, '$1globalThis.weddingWishes.list')
    .replace(/("submitGuestbookEntry",0,)[A-Za-z_$][\w$]*(?=,|\])/g, '$1globalThis.weddingWishes.submit');
}

// A venue can use a pinned location for its map and a Google Maps share link for directions.
export function adaptLocationMaps(source) {
  return source
    .replace('mapHeight:r}=e,s=a.displayAddress.trim()', 'mapHeight:r}=e,s=a.mapQuery?.trim()||a.displayAddress.trim()')
    .replace('className:"nav-row",children:(0,t.jsx)("a",{href:c,', String.raw`className:"nav-row",children:(0,t.jsx)("a",{href:/^https:\/\/maps\.app\.goo\.gl\/[A-Za-z0-9]+$/.test(a.directionsUrl)?a.directionsUrl:c,`);
}

// Remove the template provider's marks from the compiled React components,
// including the small logo embedded in the desktop sharing QR code.
export function removePlatformBranding(source) {
  return source
    .replace(/("(?:BrandWordmark|EndingWordmarkLogo)",0,)function\(e\)\{let\{[^}]*\}=e;return\(0,[\w$]+\.jsx\)\("img",\{[^}]*\}\)\}/g, '$1function(){return null}')
    .replace(/,imageSettings:\{src:[\w$]+\.SITE_LOGO_ICON_SRC,height:\d+,width:\d+,excavate:!0\}/g, '')
    .replace(/\(0,([\w$]+)\.jsx\)\("div",\{className:"logo",children:\(0,\1\.jsx\)\([\w$]+\.EndingWordmarkLogo,\{\}\)\}\)/g, 'null')
    .replace(/\(0,([\w$]+)\.jsx\)\("a",\{className:"canvas-feed__brand",[^{}]*children:\(0,\1\.jsx\)\("img",\{[^{}]*\}\)\}\)/g, 'null')
    .replace('x=!l&&(!m||!u)', 'x=!1')
    .replaceAll('hideWatermark:eo', 'hideWatermark:!0');
}
