// Local review of the production Expo export. Only the generated web files are served.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

const root = path.join(__dirname, 'dist');
if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error('Run npm run build:web before starting the preview.');
  process.exit(1);
}

const mime = {
  '.html': 'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2'
};
http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^[a-zA-Z0-9._/-]+$/.test(name) || name.includes('..') || !['GET','HEAD'].includes(request.method)) {
    response.writeHead(400).end();
    return;
  }
  const file = path.join(root, name);
  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
      'Cache-Control':'no-store',
      'Content-Length': stat.size
    });
    if (request.method==='HEAD') response.end();
    else fs.createReadStream(file).on('error',()=>response.destroy()).pipe(response);
  });
}).listen(8123,'127.0.0.1',()=>console.log('Production preview: http://127.0.0.1:8123/'));
