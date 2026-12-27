// The pages of bench.mjs, in a process of their own so that a client's processor time is only its own. Prints its port.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
const here = import.meta.dirname;
const { App } = await import('./out/ssr.mjs');
const js = readFileSync(join(here, 'out/app.js'));
const css = 'body{font:14px sans-serif}nav{display:flex;gap:8px}table{border-collapse:collapse;width:100%}td{border:1px solid #ddd;padding:4px}.tag{border-radius:4px;background:#eef;padding:2px 6px}[role=dialog]{position:fixed;inset:20% 30%;background:#fff;padding:20px}';
const html = [1, 2, 3, 4].map((n) => `<!doctype html><title>${n}</title><link rel=stylesheet href=/app.css><body data-page=${n}><div id=root>${renderToString(createElement(App, { page: String(n) }))}</div><script src=/app.js></script>`);
const server = createServer((q, r) => {
  const send = (type, body) => { r.writeHead(200, { 'content-type': type, 'cache-control': q.url.startsWith('/app.') ? 'public, max-age=31536000, immutable' : 'no-store' }); r.end(body); };
  if (q.url === '/app.js') send('text/javascript', js);
  else if (q.url === '/app.css') send('text/css', css);
  else if (q.url.startsWith('/app/')) send('text/html', html[q.url.slice(5) - 1]);
  else send('text/html', '<!doctype html><title>s</title><h1>Hello</h1><button onclick="this.textContent=\'done\'">go</button>');
}).listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => console.log(server.address().port));
