// node perf/syntax.mjs BROWSER: where a load of the React page goes, by the browser's own clock, median of 15.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { promisify } from 'node:util';
const { App } = await import('./out/ssr.mjs');
const body = renderToString(createElement(App, { page: '1' }));
const files = Object.fromEntries(['app', 'big'].map((n) => [`/${n}.js`, readFileSync(new URL(`out/${n}.js`, import.meta.url))]));
const server = createServer((q, r) => {
  if (files[q.url]) { r.writeHead(200, { 'content-type': 'text/javascript' }); return r.end(files[q.url]); }
  r.writeHead(200, { 'content-type': 'text/html' });
  r.end(`<!doctype html><title>1</title><body data-page=1><div id=root>${body}</div><script src=${q.url}.js></script>`);
}).listen(0);
await new Promise((r) => server.once('listening', r));
const run = promisify(execFile);
for (const n of ['app', 'big']) {
  const all = {};
  for (let i = 0; i < 15; i++) {
    const { stdout } = await run(process.argv[2], ['text', `http://127.0.0.1:${server.address().port}/${n}`, '--timings', '--json', '--allow-private-networks'].filter((a) => a !== process.env.WITHOUT), { maxBuffer: 1e8 });
    const t = JSON.parse(stdout).timings ?? JSON.parse(stdout)[0].timings;
    for (const [k, v] of Object.entries(t)) (all[k] ??= []).push(v);
  }
  console.log(`\n${n}.js, ${files[`/${n}.js`].length} bytes, ms:`);
  for (const [k, v] of Object.entries(all)) { v.sort((a, b) => a - b); const m = v[v.length >> 1]; if (m >= 200) console.log(`  ${k.padEnd(28)} ${(m / 1000).toFixed(2)}`); }
}
server.close();
