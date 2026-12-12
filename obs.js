/*
 * OBS tarayıcı kaynağı için küçük yerel sunucu
 * sadece 127.0.0.1'e bağlanıyo, yani başka bilgisayardan erişilemez
 * host başlığını da kontrol ediyoz (tarayıcıdan başka siteler bu adrese istek atamasın diye)
 *
 *   startObsServer({ port, rendererDir, getState }) -> Promise<{ publish(kanal, veri), close() }>
 *   OBS'te adres:  http://127.0.0.1:PORT
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};
// sadece bu dosyalar servis edilir, başka hiçbir yola dosya verilmez
const FILES = new Set(['/index.html', '/app.js', '/style.css', '/i18n.js', '/obs-bridge.js']);
const ICON = /^\/icons\/(kick|twitch|youtube|x)\.svg$/;

function startObsServer({ port, rendererDir, getState }) {
  return new Promise((resolve, reject) => {
    const clients = new Set();
    const hostOk = (h) => h === `127.0.0.1:${port}` || h === `localhost:${port}`;

    const server = http.createServer((req, res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'no-store');
      if (!hostOk(String(req.headers.host || ''))) { res.writeHead(403); return res.end('forbidden'); }
      if (req.method !== 'GET') { res.writeHead(405); return res.end(); }

      let p;
      try { p = new URL(req.url, 'http://127.0.0.1').pathname; } catch { res.writeHead(400); return res.end(); }
      if (p === '/') p = '/index.html';

      if (p === '/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
        res.write('retry: 2000\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (p === '/api/state') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(getState()));
      }
      if (FILES.has(p) || ICON.test(p)) {
        const file = path.join(rendererDir, p);
        fs.readFile(file, (err, data) => {
          if (err) { res.writeHead(404); return res.end(); }
          res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
          res.end(data);
        });
        return;
      }
      res.writeHead(404);
      res.end();
    });

    // bağlantı açık kalsın diye 20 sn'de bi boş satır yolla
    const beat = setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20000);

    server.once('error', (e) => { clearInterval(beat); reject(e); });
    server.listen(port, '127.0.0.1', () => {
      server.removeAllListeners('error');
      server.on('error', (e) => console.error('[obs]', e));
      resolve({
        publish(channel, payload) {
          if (!clients.size) return;
          const data = `event: ${channel}\ndata: ${JSON.stringify(payload)}\n\n`;
          for (const c of clients) c.write(data);
        },
        close() {
          clearInterval(beat);
          for (const c of clients) { try { c.end(); } catch {} }
          clients.clear();
          server.close();
        }
      });
    });
  });
}

module.exports = { startObsServer };
