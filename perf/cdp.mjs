// node perf/cdp.mjs stock chromium [new]: what one DevTools message costs, and what the browser asks a local server for.
// Raw sockets on this side, so the client's own work is small and the same for each browser.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { chromium } from 'playwright';

const here = import.meta.dirname;
const stock = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const program = { stock: join(here, 'node_modules/@context-dot-dev', stock, 'bin/blood-browser'), new: process.env.NEW ?? join(here, 'new/bin/blood-browser') };
/** The headless shell Playwright runs by default; `executablePath` names the full browser. */
function shell() {
  const root = join(homedir(), '.cache/ms-playwright'), dir = join(root, readdirSync(root).find((n) => n.startsWith('chromium_headless_shell')));
  const inner = join(dir, readdirSync(dir).find((n) => n.startsWith('chrome-')));
  return join(inner, readdirSync(inner).find((n) => /^(chrome-)?headless[-_]shell$/.test(n)));
}
const now = () => performance.now();
const pick = (l, p) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * p))];
const show = (l) => `p50 ${pick(l, 0.5).toFixed(3)} p95 ${pick(l, 0.95).toFixed(3)} max ${Math.max(...l).toFixed(3)}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const js = existsSync(join(here, 'out/app.js')) ? readFileSync(join(here, 'out/app.js')) : 'window.ok=1';
const seen = []; let sockets = 0;
const big = Buffer.from(Array.from({ length: 30000 }, (_, i) => `window.v${i}="part ${i * 7919 % 10007}";`).join('\n'));
const packed = { gzip: gzipSync(big), br: brotliCompressSync(big) };
let unchanged = 0;
const server = createServer((q, r) => {
  const [, kind, slow] = /^\/(slow|tag|gzip|br|plain)(\d*)\.js/.exec(q.url) ?? [];
  if (kind) {
    seen.push({ t: now(), url: q.url });
    if (kind === 'slow') { setTimeout(() => { r.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); r.end('window.n=1'); }, 20); return; }
    if (kind === 'tag') { if (q.headers['if-none-match'] === '"a"') { unchanged++; r.writeHead(304, { etag: '"a"' }); r.end(); } else { r.writeHead(200, { 'content-type': 'text/javascript', etag: '"a"', 'cache-control': 'no-cache' }); r.end('window.n=1'); } return; }
    const body = packed[kind] ?? big; r.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store', ...(packed[kind] ? { 'content-encoding': kind } : {}) }); r.end(body); return;
  }
  const many = { '/slowpage': 'slow', '/tagpage': 'tag', '/gzippage': 'gzip', '/brpage': 'br', '/plainpage': 'plain' }[q.url];
  if (many) { r.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' }); r.end('<!doctype html><title>m</title>' + Array.from({ length: { slow: 12, tag: 20 }[many] ?? 1 }, (_, i) => `<script src=/${many}${i}.js></script>`).join('')); return; }
  seen.push({ t: now(), url: q.url, port: q.socket.remotePort });
  const still = /^\/(app|s\d+)\.js/.test(q.url);
  const type = q.url.endsWith('.js') ? 'text/javascript' : q.url.endsWith('.css') ? 'text/css' : 'text/html';
  r.writeHead(200, { 'content-type': type, 'cache-control': still ? 'public, max-age=31536000, immutable' : 'no-store' });
  if (q.url === '/app.js') r.end(js);
  else if (still || q.url.endsWith('.js')) r.end('window.n=(window.n||0)+1');
  else if (q.url === '/scripts') r.end('<!doctype html><title>s</title>' + Array.from({ length: 20 }, (_, i) => `<script src=/s${i}.js></script>`).join('') + '<p>end');
  else if (q.url === '/fresh') r.end('<!doctype html><title>s</title>' + Array.from({ length: 20 }, (_, i) => `<script src=/fresh${i}.js></script>`).join('') + '<p>end');
  else if (q.url === '/app') r.end('<!doctype html><title>a</title><div id=root></div><script src=/app.js></script>');
  else r.end('<!doctype html><title>e</title><p>small');
}).on('connection', (s) => { sockets++; s.setNoDelay(true); }).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function dial(port, path) {
  const s = connect(port, '127.0.0.1'); s.setNoDelay(true);
  await new Promise((r, j) => { s.once('connect', r); s.once('error', j); });
  s.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n\r\n`);
  let rx = Buffer.alloc(0), open = false, id = 0, up; const waits = new Map(); const opened = new Promise((r) => { up = r; });
  const c = { events: [], reads: 0, on: null };
  s.on('data', (d) => {
    c.reads++; rx = rx.length ? Buffer.concat([rx, d]) : d;
    if (!open) { const e = rx.indexOf('\r\n\r\n'); if (e < 0) return; open = true; rx = rx.subarray(e + 4); up(); }
    for (;;) {
      if (rx.length < 2) return;
      let n = rx[1] & 127, at = 2;
      if (n === 126) { if (rx.length < 4) return; n = rx.readUInt16BE(2); at = 4; } else if (n === 127) { if (rx.length < 10) return; n = Number(rx.readBigUInt64BE(2)); at = 10; }
      if (rx.length < at + n) return;
      const m = JSON.parse(rx.subarray(at, at + n)); rx = rx.subarray(at + n);
      if (m.id) { waits.get(m.id)?.(m); waits.delete(m.id); } else { c.events.push({ t: now(), m }); c.on?.(m); }
    }
  });
  c.send = (method, params = {}, sessionId) => {
    const body = Buffer.from(JSON.stringify({ id: ++id, method, params, sessionId }));
    let head;
    if (body.length < 126) head = Buffer.from([0x81, 0x80 | body.length, 0, 0, 0, 0]);
    else if (body.length < 65536) { head = Buffer.alloc(8); head[0] = 0x81; head[1] = 0xFE; head.writeUInt16BE(body.length, 2); }
    else { head = Buffer.alloc(14); head[0] = 0x81; head[1] = 0xFF; head.writeBigUInt64BE(BigInt(body.length), 2); }
    const mine = id; s.write(Buffer.concat([head, body]));
    return new Promise((r, j) => waits.set(mine, (m) => (m.error ? j(new Error(m.error.message)) : r(m.result))));
  };
  c.close = () => s.destroy();
  await opened; return c;
}

async function start(kind) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const args = kind === 'chromium' ? ['--headless', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cdp-'))}`, 'about:blank'] : ['serve', '--cdp', '--port', String(port)];
  const p = spawn(kind === 'chromium' ? shell() : program[kind], args, { stdio: 'ignore' });
  let v; for (let i = 0; ; i++) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch (e) { if (i > 3000) throw e; await sleep(3); } }
  return { pid: p.pid, c: await dial(port, new URL(v.webSocketDebuggerUrl).pathname), kill: () => p.kill('SIGKILL') };
}
async function page(c) {
  const { browserContextId } = await c.send('Target.createBrowserContext');
  const { targetId } = await c.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
  return { sid: sessionId, browserContextId };
}
async function go(c, sid, url) {
  const loaded = new Promise((r) => { c.on = (m) => { if (m.sessionId === sid && m.method === 'Page.loadEventFired') { c.on = null; r(); } }; });
  const t = now(); await c.send('Page.navigate', { url }, sid); await loaded; return now() - t;
}

const phases = {
  async messages(kind, c) {
    const { sid } = await page(c);
    const loop = async (name, method, params, s, n = 1000) => { const l = []; for (let i = 0; i < n + 50; i++) { const t = now(); await c.send(method, params, s); if (i >= 50) l.push(now() - t); } console.log(`${kind} | ${name} | ${show(l)}`); };
    await loop('Browser.getVersion (front only)', 'Browser.getVersion', {});
    await loop("evaluate '1', blank page", 'Runtime.evaluate', { expression: '1' }, sid);
    for (const d of ['Page', 'Runtime', 'Network', 'Log']) await c.send(d + '.enable', {}, sid);
    await loop("evaluate '1', domains on", 'Runtime.evaluate', { expression: '1' }, sid);
    await go(c, sid, base + '/app'); await sleep(300);
    await loop("evaluate '1', React page", 'Runtime.evaluate', { expression: '1' }, sid);
    await loop('evaluate returning 100 kB', 'Runtime.evaluate', { expression: '"x".repeat(100000)' }, sid, 200);
    const l = []; for (let i = 0; i < 200; i++) { await sleep(2); const t = now(); await c.send('Runtime.evaluate', { expression: '1' }, sid); l.push(now() - t); }
    console.log(`${kind} | evaluate after 2 ms of silence | ${show(l)}`);
    const gap = []; for (let i = 0; i < 30; i++) { await sleep(60); const t = now(); await c.send('Runtime.evaluate', { expression: '1' }, sid); gap.push(now() - t); }
    console.log(`${kind} | evaluate after 60 ms of silence | ${show(gap)}`);
    const b = []; for (let i = 0; i < 50; i++) { const t = now(); await Promise.all(Array.from({ length: 50 }, () => c.send('Runtime.evaluate', { expression: '1' }, sid))); b.push(now() - t); }
    console.log(`${kind} | 50 evaluates at once | ${show(b)}`);
    const e = []; for (let i = 0; i < 50; i++) { c.events.length = 0; const r = c.reads; const t = now(); await c.send('Runtime.evaluate', { expression: 'for(let i=0;i<20;i++)console.log(i)' }, sid); e.push(now() - t); if (i === 49) console.log(`${kind} | events of 20 console.log: ${c.events.length} in ${c.reads - r} reads`); }
    console.log(`${kind} | evaluate with 20 console events | ${show(e)}`);
    // Two pages busy, one asked.
    const busy = await Promise.all([page(c), page(c)]);
    for (const x of busy) await c.send('Runtime.evaluate', { expression: 'setInterval(()=>{const t=performance.now();while(performance.now()-t<5);},0);0' }, x.sid);
    await loop("evaluate '1', two other pages busy", 'Runtime.evaluate', { expression: '1' }, sid);
    await c.send('Runtime.evaluate', { expression: 'setInterval(()=>{},0);0' }, sid);
    await loop("evaluate '1', own timers running", 'Runtime.evaluate', { expression: '1' }, sid, 300);
  },
  // Playwright sends its 330 kB of page script to each new document. Carried here, not run.
  async large(kind, c) {
    const { sid } = await page(c);
    const bundle = readFileSync(join(here, 'node_modules/playwright-core/lib/coreBundle.js'), 'utf8');
    let real = ''; for (const m of bundle.matchAll(/source\d*\s*=\s*(['"])/g)) { let i = m.index + m[0].length; const a = i; while (bundle[i] !== m[1]) i += bundle[i] === '\\' ? 2 : 1; if (i - a > real.length) real = bundle.slice(a, i); }
    real = Function(`return '${real}'`)();
    if (real.length < 200_000) throw new Error('no page script found');
    const run = async (name, method, params, s, n = 60) => { const l = []; for (let i = 0; i < n; i++) { await sleep(3); const t = now(); await c.send(method, params, s); if (i >= 10) l.push(now() - t); } console.log(`${kind} | ${name} | ${show(l)}`); };
    await run("evaluate '1'", 'Runtime.evaluate', { expression: '1' }, sid);
    await run(`${real.length} bytes, front process only`, 'Browser.getVersion', { junk: real });
    await run(`${real.length} bytes, to the page, not parsed`, 'Runtime.discardConsoleEntries', { junk: real }, sid);
    await run('the same without escapes', 'Runtime.discardConsoleEntries', { junk: 'x'.repeat(real.length) }, sid);
    await run('parsed, not run', 'Runtime.evaluate', { expression: `(function(){const module={};${real}});1` }, sid, 30);
    await run('parsed and run', 'Runtime.evaluate', { expression: `(function(){const module={};${real}})();1` }, sid, 30);
  },
  async network(kind, c) {
    for (const path of (process.env.PATHS ?? '/,/app,/scripts,/fresh').split(',')) {
      const { sid } = await page(c);
      for (const d of ['Page', 'Runtime', 'Network']) await c.send(d + '.enable', {}, sid);
      const first = []; const again = []; let asked = 0, dials = 0;
      first.push(await go(c, sid, base + path));
      const s0 = seen.length, k0 = sockets;
      for (let i = 0; i < 20; i++) again.push(await go(c, sid, base + path));
      asked = seen.length - s0; dials = sockets - k0;
      console.log(`${kind} | navigate ${path} until load | first ${first[0].toFixed(1)} | again ${show(again)} | requests ${asked / 20}, new connections ${dials / 20} per load, ${unchanged} answers 304 so far`);
    }
    const { sid } = await page(c);
    await go2(c, sid);
    const f = await c.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async()=>{const out={};for(const u of ['/x.css','/s0.js']){const l=[];for(let i=0;i<200;i++){const t=performance.now();await (await fetch(u)).text();l.push(performance.now()-t)}l.sort((a,b)=>a-b);out[u]=[l[100],l[190]]}return JSON.stringify(out)})()` }, sid);
    console.log(`${kind} | 200 fetches in turn, p50 and p95 (x.css no-store, s0.js immutable) | ${f.result.value}`);
  },
};
async function go2(c, sid) { await c.send('Page.enable', {}, sid); await go(c, sid, base + '/'); }

const names = (process.env.PHASES ?? 'messages,network').split(',');
for (const kind of process.argv.slice(2)) {
  for (const name of names) { const o = await start(kind); try { await phases[name](kind, o.c); } catch (e) { console.log(kind, name, 'FAILED', e.message); } o.c.close(); o.kill(); await sleep(200); }
}
process.exit(0);
