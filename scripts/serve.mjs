import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.argv[2] ?? 4173);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
};

if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('Choose a port between 1 and 65535');

createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    const file = await realpath(resolve(root, pathname === '/' ? 'index.html' : `.${pathname}`));
    const fromRoot = relative(root, file);
    const contentType = contentTypes[extname(file)];
    if (isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith(`..${sep}`) || !contentType) {
      response.writeHead(404).end();
      return;
    }

    const content = await stat(file);
    if (!content.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': contentType, 'Content-Length': content.size });
    if (request.method === 'HEAD') response.end();
    else await pipeline(createReadStream(file), response);
  } catch {
    if (!response.headersSent && !response.destroyed) response.writeHead(404).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`StickerFit: http://127.0.0.1:${port}/viewer.html`));
