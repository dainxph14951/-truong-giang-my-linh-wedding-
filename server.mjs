import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { invitationSiteUrl, renderInvitation } from './scripts/render-invitation.mjs';
import wishes from './api/wishes.cjs';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
const compressedAssets = new Map();

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const contentFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'source/invitation.json');
// All configuration belongs to this project. Never read a sibling checkout.
const envFile = [path.resolve(root, '../.env')].find(existsSync);
if (envFile) {
  if (typeof process.loadEnvFile === 'function') process.loadEnvFile(envFile);
  else {
    // Node 18 compatibility for the simple KEY=value configuration used here.
    for (const line of (await readFile(envFile, 'utf8')).split(/\r?\n/)) {
      const match = /^(?:export\s+)?\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/.exec(line);
      if (!match || process.env[match[1]] !== undefined) continue;
      let value = match[2].trim();
      if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1).replace(/\\n/g, '\n').replace(/\\r/g, '\r');
      else if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
      else value = value.replace(/\s+#.*$/, '').trim();
      process.env[match[1]] = value;
    }
  }
}
const port = Number(process.env.PORT || 8010);
const local = `http://127.0.0.1:${port}`;
const siteUrl = invitationSiteUrl(process.env, local);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  if (pathname === '/api/wishes') {
    res.status = code => { res.statusCode = code; return res; };
    res.json = body => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(body)); };
    try {
      if (req.method === 'POST') {
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 8192) { res.status(413).json({ code: 'payload_too_large' }); return; }
          chunks.push(chunk);
        }
        req.body = Buffer.concat(chunks).toString('utf8');
      }
      delete req.headers['x-vercel-forwarded-for'];
      await wishes(req, res);
    } catch { if (!res.headersSent) res.status(500).json({ code: 'server_error' }); else res.end(); }
    return;
  }
  if (pathname.startsWith('/api/')) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Chức năng này chưa được hỗ trợ trong thiệp độc lập.' }));
    return;
  }
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
  const file = pathname === '/' || pathname === '/index.html' || pathname.replace(/\/$/, '') === '/hoai-chau/for/anh-dai'
    ? path.join(root, 'index.html') : path.resolve(root, '.' + pathname);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('Not a file');
    let body = await readFile(file);
    const ext = path.extname(file);
    if (file === path.join(root, 'index.html')) {
      try {
        const config = JSON.parse(await readFile(contentFile, 'utf8'));
        body = Buffer.from(renderInvitation(body.toString(), config, req.url, siteUrl));
      } catch (error) {
        console.error('Invalid invitation:', error.message);
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end('Không đọc được source/invitation.json. Kiểm tra cú pháp JSON và các trường bắt buộc.\n' + error.message);
        return;
      }
    }
    const headers = { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' ? 'private, no-store' : 'public, max-age=0, must-revalidate', 'Vary': 'Accept-Encoding', 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://res.cloudinary.com; img-src 'self' data: blob: https://res.cloudinary.com https://api.qrserver.com https://cdn.vietqr.io https://img.vietqr.io; font-src 'self' data:; media-src 'self' blob: https://res.cloudinary.com; worker-src 'self' blob:; frame-src https://www.google.com https://maps.google.com; object-src 'none'; base-uri 'self'" };
    if (ext !== '.html') {
      headers.ETag = '"' + createHash('sha256').update(body).digest('hex').slice(0, 24) + '"';
      if (req.headers['if-none-match'] === headers.ETag) { res.writeHead(304, headers).end(); return; }
    }
    if (['.html', '.js', '.css', '.json', '.svg', '.webmanifest'].includes(ext)
      && body.length > 1024 && /(?:^|,)\s*gzip\s*(?:,|$|;)/.test(req.headers['accept-encoding'] || '')
      && !/gzip\s*;\s*q=0(?:[,.\s]|$)/.test(req.headers['accept-encoding'] || '')) {
      if (ext === '.html') body = gzipSync(body);
      else {
        const cached = compressedAssets.get(file);
        if (cached?.etag === headers.ETag) body = cached.body;
        else { body = gzipSync(body); compressedAssets.set(file, { etag: headers.ETag, body }); }
      }
      headers['Content-Encoding'] = 'gzip';
    }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (range && ext === '.mp3') {
      const start = Number(range[1]); const end = Math.min(range[2] ? Number(range[2]) : body.length - 1, body.length - 1);
      if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${body.length}` }).end(); return; }
      res.writeHead(206, { ...headers, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${body.length}`, 'Content-Length': end - start + 1 });
      res.end(req.method === 'HEAD' ? undefined : body.subarray(start, end + 1));
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
    }
  } catch { console.log('Missing:', pathname); res.writeHead(404).end('Not found'); }
});
server.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`Thiệp Trường Giang & Mỹ Linh: http://127.0.0.1:${port}/`));
