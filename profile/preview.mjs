// Local preview: the README layout in light and dark, side by side, at the
// width GitHub gives a profile README. Run `npm run preview` after rendering.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layout } from './lib/readme.mjs';
import { plan } from './render.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PORT = Number(process.env.PORT ?? 4173);
const README_WIDTH = 830; // content width of a README on a GitHub profile page
const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.png': 'image/png' };

async function page() {
  const { rows } = await plan();
  const pane = (mode, bg, fg, border) => `
  <section style="background:${bg};color:${fg}">
    <h2>${mode}</h2>
    <article style="border-color:${border}">${layout(rows, mode, '/')}</article>
  </section>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Profile cards preview</title>
<style>
  body{margin:0;font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;display:flex;flex-wrap:wrap;min-height:100vh}
  section{flex:1 1 ${README_WIDTH + 80}px;padding:24px 0 48px;display:flex;flex-direction:column;align-items:center}
  h2{font-weight:600;font-size:13px;letter-spacing:.08em;text-transform:uppercase;opacity:.6;margin:0 0 12px}
  article{box-sizing:content-box;width:${README_WIDTH}px;padding:24px;border:1px solid;border-radius:6px;
    font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}
  article div[align=center]{text-align:center}
  img{max-width:100%;box-sizing:content-box}
</style></head><body>
${pane('light', '#ffffff', '#1f2328', '#d1d9e0')}
${pane('dark', '#0d1117', '#f0f6fc', '#3d444d')}
</body></html>`;
}

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path === '/') {
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' });
      return res.end(await page());
    }
    const file = normalize(ROOT + path);
    if (!file.startsWith(ROOT + 'profile' + sep)) throw Object.assign(new Error('not found'), { code: 'ENOENT' });
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain' });
    res.end(e.code === 'ENOENT' ? 'Not found' : String(e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Preview: http://localhost:${PORT}/`));
