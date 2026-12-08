// Update the downloaded Next.js page before its client code hydrates.
// Editing only visible HTML would leave the old invitation in React's data.
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const scriptJson = value => JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export function invitationSiteUrl(env, fallback) {
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL;
  return env.SITE_URL?.trim() || (vercelHost ? `https://${vercelHost}` : fallback);
}

export function guestFromUrl(requestUrl) {
  const request = new URL(requestUrl, 'http://localhost');
  let raw = request.searchParams.get('guest') || '';
  if (!request.searchParams.has('guest') && request.search.length > 1 && !request.search.includes('=')) {
    try { raw = decodeURIComponent(request.search.slice(1).replace(/\+/g, ' ')); }
    catch { raw = ''; }
  }
  return Array.from(raw.normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/gu, ' ').trim()).slice(0, 100).join('');
}

export function renderInvitation(html, config, requestUrl, baseUrl = 'http://localhost') {
  const data = config?.initialData?.payload?.data;
  if (!data?.basicInfo || !config.guestInvite || !data.urlShare) {
    throw new Error('source/invitation.json cần có initialData.payload.data (basicInfo, urlShare) và guestInvite.');
  }
  const guestName = requestUrl ? guestFromUrl(requestUrl) : '';
  const guest = guestName ? { ...config.guestInvite, name: guestName } : config.guestInvite;
  const canonical = requestUrl ? new URL('/', baseUrl).href + (guestName ? '?' + encodeURIComponent(guestName) : '') : null;
  const title = [guest.inviteWord, guest.name].filter(Boolean).join(' ') + ' | ' + data.urlShare.title;
  const description = guestName
    ? `Trân trọng kính mời ${guestName} đến dự và chung vui cùng gia đình chúng tôi! Chạm mở thiệp, cùng chung vui.`
    : guest.message || data.urlShare.description;
  const imageKey = data.urlShare.image || '';
  const imagePath = /^(https?:\/\/|\/)/.test(imageKey) ? imageKey : '/media/' + imageKey;
  const image = requestUrl ? new URL(imagePath, baseUrl).href : imagePath;
  const metadata = {
    description, 'og:title': title, 'og:description': description,
    'og:image': image, 'og:image:secure_url': image, 'og:image:alt': title,
    'twitter:title': title, 'twitter:description': description, 'twitter:image': image,
  };
  if (canonical) metadata['og:url'] = canonical;
  let injected = 0;
  function updateTree(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      if (node[0] === '$' && node[3] && typeof node[3] === 'object') {
        const props = node[3];
        if ((node[1] === 'img' && /\/assets\/mongmer\//.test(props.src || '')) ||
            ['card-bottom-copyright', 'canvas-public-watermark', 'canvas-feed__brand'].includes(props.className)) {
          node.splice(0, node.length, '$', 'span', node[2], { hidden: true });
          return;
        }
        if (Object.hasOwn(props, 'initialData') && Object.hasOwn(props, 'guestInvite')) {
          props.initialData = config.initialData;
          props.guestInvite = guest;
          injected++;
          return;
        }
        if (node[1] === 'title') props.children = title;
        if (node[1] === 'link' && /(?:\/assets\/mongmer\/|\/favicon\.ico)/.test(props.href || '')) {
          // The metadata stream can otherwise restore removed favicon links.
          node.splice(0, node.length, '$', 'link', node[2], { rel: 'icon', href: 'data:,' });
          return;
        }
        if (node[1] === 'link' && props.rel === 'canonical' && canonical) props.href = canonical;
        if (node[1] === 'meta') {
          const key = props.property || props.name;
          if (Object.hasOwn(metadata, key)) props.content = metadata[key];
        }
      }
      node.forEach(updateTree);
    } else Object.values(node).forEach(updateTree);
  }
  html = html.replace(/<script\b[^>]*>([\s\S]*?)<\/script>/g, (tag, body) => {
    const match = /^self\.__next_f\.push\(([\s\S]*)\)$/.exec(body);
    if (!match) return tag;
    const packet = JSON.parse(match[1]);
    if (packet[0] !== 1 || typeof packet[1] !== 'string') return tag;
    packet[1] = packet[1].replace(/^:HL\["\/assets\/mongmer\/[^\n]*\n/gm, '');
    // JSON rows carry component props and metadata; leave module/import rows alone.
    packet[1] = packet[1].replace(/^([0-9a-f]+:)(\[[^\n]*|\{[^\n]*)$/gm, (row, prefix, json) => {
      let node;
      try { node = JSON.parse(json); } catch { return row; }
      updateTree(node);
      return prefix + JSON.stringify(node);
    });
    return '<script>self.__next_f.push(' + scriptJson(packet) + ')</script>';
  });
  if (injected !== 1) throw new Error(`Không tìm thấy đúng một bộ dữ liệu thiệp trong HTML (tìm thấy ${injected}).`);
  html = html.replace(/<link\b[^>]*href="(?:\/assets\/mongmer\/|\/favicon\.ico)[^>]*>/g, '');
  if (!html.includes('href="data:,"')) html = html.replace('<head>', '<head><link rel="icon" href="data:,"/>');
  if (!html.includes('src="/wishes-client.js"')) {
    html = html.replace(/<head>/, '<head><script src="/wishes-client.js"></script>');
  }
  if (!html.includes('rel="preconnect" href="https://res.cloudinary.com"')) {
    html = html.replace('<head>', '<head><link rel="preconnect" href="https://res.cloudinary.com"><link rel="dns-prefetch" href="//res.cloudinary.com">');
  }
  if (canonical) html = html.replace(/(<link\b[^>]*rel="canonical"[^>]*href=")[^"]*(")/, (_, start, end) => start + escapeHtml(canonical) + end);
  html = html.replace(/<title>[\s\S]*?<\/title>/, () => '<title>' + escapeHtml(title) + '</title>');
  return html.replace(/<meta\b[^>]*>/g, tag => {
    const key = /(?:name|property)="([^"]+)"/.exec(tag)?.[1];
    if (!Object.hasOwn(metadata, key)) return tag;
    return tag.replace(/content="[^"]*"/, () => 'content="' + escapeHtml(metadata[key]) + '"');
  });
}
