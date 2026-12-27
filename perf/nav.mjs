// node perf/nav.mjs chromium stock [new]: navigations of many kinds, wait and processor time of the browser apart.
// TRACE=1 prints every protocol message, ONLY=name one case.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { chromium } from 'playwright';
const here = import.meta.dirname;
const { App } = await import('./out/ssr.mjs');
const js = readFileSync(join(here, 'out/app.js'));
const react = `<!doctype html><title>r</title><link rel=stylesheet href=/s.css?r><body data-page=1><div id=root>${renderToString(createElement(App, { page: '1' }))}</div><script src=/app.js></script>`;
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const font = readFileSync(join(here, 'out/f.woff2'));
const page = (body) => `<!doctype html><title>s</title>${body}<a href="/plain?b">b</a><form method=post action="/post"><button>send</button></form>`;
const n10 = [...Array(10).keys()];
const pages = {
  '/plain': page('<h1>Hello</h1>'),
  '/css': page('<link rel=stylesheet href=/s.css><h1>Hello</h1>'),
  '/scripts': page(n10.map((i) => `<script src=/s.js?${i}></script>`).join('')),
  '/defer': page(n10.map((i) => `<script defer src=/s.js?${i}></script>`).join('')),
  '/module': page('<script type=module src=/m0.js></script>'),
  '/images': page(n10.map((i) => `<img src=/i.png?${i}>`).join('')),
  '/frame': page('<iframe src=/plain></iframe>'),
  '/timers': page('<script>setTimeout(()=>setTimeout(()=>document.title="t",0),0)</script>'),
  '/fetch': page('<p id=o></p><script>onload=async()=>{for(let i=0;i<5;i++)await(await fetch("/json?"+i)).json();o.className="done"}</script>'),
  '/raf': page('<p id=o></p><script>requestAnimationFrame(()=>{o.className="done"})</script>'),
  '/react': react,
  '/import': page('<style>@import "/c1.css";</style><h1>Hello</h1>'),
  '/font': page('<style>@font-face{font-family:F;src:url(/f.woff2)}h1{font-family:F}</style><h1>Hello</h1>'),
  '/fontready': page('<style>@font-face{font-family:F;src:url(/f.woff2)}h1{font-family:F}</style><h1>Hello</h1><p id=o></p><script>document.fonts.ready.then(()=>o.className="done")</script>'),
  '/background': page('<style>h1{background:url(/i.png?bg)}</style><h1>Hello</h1>'),
  '/lazy': page('<img loading=lazy src=/i.png?lazy id=o onload="this.className=\'done\'">'),
  '/measure': page('<h1 id=t>Hello</h1><script>onload=()=>document.title=t.offsetWidth</script><img src=/i.png?m>'),
  '/async': page('<script async src=/s.js?async></script>'),
  '/inject': page('<script>const s=document.createElement("script");s.src="/s.js?inj";document.head.append(s)</script>'),
  '/dynamic': page('<p id=o></p><script type=module>const m=await import("/m3.js");o.className="done"</script>'),
  '/idle': page('<p id=o></p><script>requestIdleCallback(()=>{o.className="done"})</script>'),
  '/channel': page('<p id=o></p><script>const c=new MessageChannel;let i=0;c.port1.onmessage=()=>{if(++i<50)c.port2.postMessage(0);else o.className="done"};c.port2.postMessage(0)</script>'),
  '/observer': page('<p id=o>x</p><script>new IntersectionObserver(()=>{o.className="done"}).observe(o)</script>'),
  '/worker': page('<p id=o></p><script>new Worker("/w.js").onmessage=()=>{o.className="done"}</script>'),
  '/socket': page('<p id=o></p><script>new EventSource("/events").onmessage=(e)=>{e.target.close();o.className="done"}</script>'),
  '/postjson': page('<p id=o></p><script>fetch("/echo",{method:"POST",body:JSON.stringify({a:"x".repeat(3000)})}).then(r=>r.text()).then(()=>{o.className="done"})</script>'),
  '/meta': '<!doctype html><meta http-equiv=refresh content="0;url=/plain?meta">',
  '/jump': '<!doctype html><script>location.replace("/plain?jump")</script>',
};
const server = createServer((q, r) => {
  if (process.env.TRACE) console.error(new Date().toISOString(), 'SERVER', q.url);
  const path = q.url.split('?')[0];
  const send = (type, body, more = {}) => { r.writeHead(200, { 'content-type': type, 'cache-control': 'no-store', ...more }); r.end(body); };
  if (path === '/redirect') { r.writeHead(302, { location: '/plain' }); return r.end(); }
  if (path === '/post') { q.resume(); q.on('end', () => { r.writeHead(303, { location: '/plain?posted' }); r.end(); }); return; }
  if (path === '/app.js') return send('text/javascript', js, { 'cache-control': 'public, max-age=31536000, immutable' });
  if (path === '/s.css') return send('text/css', 'h1{color:red}');
  if (path === '/s.js') return send('text/javascript', 'window.k=(window.k||0)+1');
  if (/^\/m\d/.test(path)) { const i = +path[2]; return send('text/javascript', i < 4 ? `import '/m${i + 1}.js'` : 'document.title="m"'); }
  if (path === '/i.png') return send('image/png', png);
  if (path === '/c1.css') return send('text/css', '@import "/s.css";p{color:blue}');
  if (path === '/f.woff2') return send('font/woff2', font);
  if (path === '/w.js') return send('text/javascript', 'postMessage(1)');
  if (path === '/events') return send('text/event-stream', 'data: 1\n\n');
  if (path === '/echo') { q.resume(); return q.on('end', () => send('text/plain', 'ok')); }
  if (path === '/slow') return setTimeout(() => send('text/html', pages['/plain']), 20);
  if (path === '/stream') { r.writeHead(200, { 'content-type': 'text/html' }); r.write('<!doctype html><title>s</title><p>one<p>two'); return setTimeout(() => { r.write('<p>three'); setTimeout(() => r.end('<p>four'), 10); }, 10); }
  if (path === '/json') return send('application/json', '{}');
  if (pages[path]) return send('text/html', pages[path]);
  r.writeHead(404); r.end();
}).listen(0);
await new Promise((r) => server.once('listening', r));
const port0 = server.address().port, base = `http://127.0.0.1:${port0}`;
const stock = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const program = { stock: join(here, 'node_modules/@context-dot-dev', stock, 'bin/blood-browser'), new: process.env.NEW ?? join(here, 'new/bin/blood-browser') };
function cpu(root) {
  const all = readdirSync('/proc').filter((p) => /^\d+$/.test(p)).flatMap((p) => { try { const s = readFileSync(`/proc/${p}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); return [{ pid: +p, up: +f[1], t: +f[11] + +f[12] + +f[13] + +f[14] }]; } catch { return []; } });
  const mine = new Set([root]); let n;
  do { n = mine.size; for (const p of all) if (mine.has(p.up)) mine.add(p.pid); } while (mine.size !== n);
  return all.filter((p) => mine.has(p.pid)).reduce((s, p) => s + p.t, 0) * 10;
}
async function open(kind) {
  if (kind === 'chromium') { const s = await chromium.launchServer(); return { browser: await chromium.connect(s.wsEndpoint()), pid: s.process().pid, close: () => s.close() }; }
  const port = 20000 + Math.floor(Math.random() * 20000);
  const args = ['serve', '--cdp', '--port', String(port)];
  const p = process.env.STRACE ? spawn('strace', ['-f', '-ttt', '-T', '-s', '100', '-o', process.env.STRACE, program[kind], ...args], { stdio: 'ignore' }) : spawn(program[kind], args, { stdio: 'ignore' });
  for (;;) { try { await fetch(`http://127.0.0.1:${port}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
  return { browser: await chromium.connectOverCDP(`http://127.0.0.1:${port}`), pid: p.pid, close: () => p.kill() };
}
const cases = {};
for (const path of Object.keys(pages)) cases[`goto ${path}`] = (p) => p.goto(base + path);
cases['goto localhost'] = (p) => p.goto(`http://localhost:${port0}/plain`);
for (const path of ['/slow (20)', '/stream (20)']) cases['goto ' + path] = (p) => p.goto(base + path.split(' ')[0]);
for (const path of ['/meta', '/jump']) { delete cases['goto ' + path]; cases[`goto ${path} until there`] = async (p) => { await p.goto(base + path, { waitUntil: 'commit' }); await p.waitForURL('**/plain?*'); }; }
for (const path of Object.keys(pages)) if (pages[path].includes('id=o') && !['/fetch', '/raf'].includes(path)) cases[`goto ${path} until done`] = async (p) => { await p.goto(base + path); await p.evaluate(() => new Promise((ok) => { const f = () => { if (o.className === 'done') ok(); else setTimeout(f, 0); }; f(); })); };
cases['goto networkidle (500)'] = (p) => p.goto(base + '/plain', { waitUntil: 'networkidle' });
cases['four pages at once'] = async (p) => { const c = p.context(); const l = await Promise.all([1, 2, 3, 4].map(() => c.newPage())); await Promise.all(l.map((q) => q.goto(base + '/css'))); await Promise.all(l.map((q) => q.close())); };
cases['goto /redirect'] = (p) => p.goto(base + '/redirect');
cases['reload'] = async (p) => { await p.reload(); };
cases['goto, back'] = async (p) => { await p.goto(base + '/css'); await p.goBack(); };
cases['goto, link by script'] = async (p) => { await p.goto(base + '/plain'); await Promise.all([p.waitForURL('**/plain?b'), p.evaluate('document.querySelector("a").click()')]); };
cases['goto, form post'] = async (p) => { await p.goto(base + '/plain'); await Promise.all([p.waitForURL('**/plain?posted'), p.evaluate('document.querySelector("button").click()')]); };
cases['goto, link by click'] = async (p) => { await p.goto(base + '/plain'); await p.click('a'); await p.waitForURL('**/plain?b'); };
cases['goto /fetch until done'] = async (p) => { await p.goto(base + '/fetch'); await p.waitForSelector('#o.done', { state: 'attached' }); };
cases['goto /raf until done'] = async (p) => { await p.goto(base + '/raf'); await p.waitForSelector('#o.done', { state: 'attached' }); };
cases['goto /react until ready'] = async (p) => { await p.goto(base + '/react'); await p.waitForSelector('[data-ready=true]'); };
cases['new context, goto /css'] = async (p) => { const c = await p.context().browser().newContext(); await (await c.newPage()).goto(base + '/css'); await c.close(); };
cases['popup'] = async (p) => { const [q] = await Promise.all([p.waitForEvent('popup'), p.evaluate('void open("/plain")')]); await q.waitForLoadState(); await q.close(); };
const got = {}; const kinds = process.argv.slice(2), N = Number(process.env.N ?? 40);
for (const kind of kinds) {
  const o = await open(kind); const p = await (await o.browser.newContext()).newPage(); p.setDefaultTimeout(5000);
  await p.goto(base + '/plain');
  for (const [name, run] of Object.entries(cases)) {
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) continue;
    try {
      for (let i = 0; i < 3; i++) await run(p);
      const c = cpu(o.pid), t = [];
      for (let i = 0; i < N; i++) { if (process.env.TRACE) console.error(new Date().toISOString(), '=== round', i); const a = performance.now(); await run(p); t.push(performance.now() - a); }
      const all = t.reduce((a, b) => a + b) / N; t.sort((a, b) => a - b);
      (got[name] ??= {})[kind] = `${t[N >> 1].toFixed(1)}, worst ${t[N - 1].toFixed(0)}, cpu ${((cpu(o.pid) - c) / N).toFixed(1)}`;
    } catch (e) { (got[name] ??= {})[kind] = 'FAILED ' + String(e).split('\n')[0]; }
  }
  await o.browser.close().catch(() => {}); await o.close();
}
console.log(`| ms, median of ${N} | ${kinds.join(' | ')} |\n|---|${kinds.map(() => '--:|').join('')}`);
for (const [name, by] of Object.entries(got)) console.log(`| ${name} | ${kinds.map((k) => by[k] ?? '-').join(' | ')} |`);
server.close(); setTimeout(() => process.exit(0), 300);
