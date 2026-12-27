// Where a Playwright test's time goes, and what is left without Playwright: node perf/split.mjs stock chromium
// 1. Playwright: wall, client processor time, browser processor time; then again with every message stamped.
// 2. The same steps by a bare DevTools client: no injected script, no frames waited for, waits by MutationObserver.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const here = import.meta.dirname;
let wire = null, injected = null; globalThis.__wire = (d, m) => { wire?.push([performance.now(), d, m]); if (d === 'send' && !injected && JSON.stringify(m.params ?? {}).length > 100000) { injected = m; const a = m.params.arguments?.find((x) => typeof x.value === 'string' && x.value.length > 100000); injected.text = a ? a.value : m.params.functionDeclaration ?? m.params.expression; if (injected.text.startsWith('(') === false && m.params.functionDeclaration) injected.text = `(${injected.text})`; } };
const { chromium } = createRequire(import.meta.url)('playwright');
const now = () => performance.now(), sleep = (n) => new Promise((r) => setTimeout(r, n));
const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
const site = spawn(process.execPath, [join(here, 'serve.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });
const base = `http://127.0.0.1:${String(await new Promise((r) => site.stdout.once('data', r))).trim()}`;
const dir = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
const stock = join(here, 'node_modules/@context-dot-dev', dir, 'bin/blood-browser');
/** Processor ms of a process and all below it, those that ended included (ticks of 10 ms: divide over many runs). */
function ran(root) {
  const all = readdirSync('/proc').filter((p) => /^\d+$/.test(p)).flatMap((p) => { try { const s = readFileSync(`/proc/${p}/stat`, 'utf8'); const f = s.slice(s.lastIndexOf(')') + 2).split(' '); return [[+p, +f[1], +f[11] + +f[12] + +f[13] + +f[14]]]; } catch { return []; } });
  const mine = new Set([root]); let n; do { n = mine.size; for (const [p, up] of all) if (mine.has(up)) mine.add(p); } while (n !== mine.size);
  return all.filter((p) => mine.has(p[0])).reduce((a, p) => a + p[2], 0) * 10;
}
/** The headless shell that Playwright runs by default. */
function shell() {
  const root = join(homedir(), '.cache/ms-playwright'), dir = join(root, readdirSync(root).find((n) => n.startsWith('chromium_headless_shell'))), inner = join(dir, readdirSync(dir).find((n) => n.startsWith('chrome-')));
  return join(inner, readdirSync(inner).find((n) => /^(chrome-)?headless[-_]shell$/.test(n)));
}
async function open(kind) {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const p = kind === 'chromium'
    ? spawn(shell(), ['--headless', '--no-sandbox', '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'c-'))}`], { stdio: 'ignore' })
    : spawn(stock, ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
  for (let i = 0; ; i++) try { const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); return { p, ws: v.webSocketDebuggerUrl }; } catch (e) { if (i > 3000) throw e; await sleep(3); }
}
const dialog = async (page, i) => { await page.click('#open'); await page.fill('#mail', `a${i}@b.c`); await page.click('#save'); await page.waitForSelector(`#sent:text("a${i}@b.c")`); };
const cases = {
  'dialog and form': (b, page, i) => dialog(page, i),
  'whole test': async (b, _, i) => { const c = await b.newContext(); const page = await c.newPage(); await page.goto(`${base}/app/1`); await dialog(page, i); await c.close(); },
};
// ---- the bare client
class Bare {
  static async to(url) { const c = new Bare(); c.n = 0; c.want = new Map(); c.on = []; c.ws = new WebSocket(url); await new Promise((r) => { c.ws.onopen = r; }); c.ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const w = c.want.get(m.id); c.want.delete(m.id); m.error ? w[1](new Error(`${w[2]}: ${m.error.message}`)) : w[0](m.result); } else c.on = c.on.filter((h) => !(h[0] === m.method && h[1] === m.sessionId && (h[2](m.params), true))); }; return c; }
  send(method, params = {}, sessionId) { return new Promise((r, j) => { const id = ++this.n; this.want.set(id, [r, j, method]); this.ws.send(JSON.stringify({ id, method, params, sessionId })); }); }
  once(method, s) { return new Promise((r) => this.on.push([method, s, r])); }
  async js(s, expression) { const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, s); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails)); return r.result.value; }
}
const until = (test, give) => `new Promise(r=>{const t=()=>{${test}};const g=e=>(${give});let e=t();if(e)return r(g(e));const o=new MutationObserver(()=>{if(e=t()){o.disconnect();r(g(e))}});o.observe(document,{subtree:true,childList:true,attributes:true,characterData:true})})`;
const place = (sel) => until(`const e=document.querySelector('${sel}');return e&&!e.disabled&&e.getBoundingClientRect().width>0?e:null`, `(b=>[b.x+b.width/2,b.y+b.height/2])(e.getBoundingClientRect())`);
async function bareClick(c, s, sel) { const [x, y] = await c.js(s, place(sel)); await Promise.all([c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, s), c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }, s), c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, s)]); }
async function bareDialog(c, s, i, T) {
  await T('click open', () => bareClick(c, s, '#open'));
  await T('fill', async () => { await c.js(s, until(`return document.querySelector('#mail')`, `(e.select(),e.focus(),1)`)); await c.send('Input.insertText', { text: `a${i}@b.c` }, s); });
  await T('click save', () => bareClick(c, s, '#save'));
  await T('wait sent', () => c.js(s, until(`const e=document.querySelector('#sent');return e&&e.textContent==='a${i}@b.c'?e:null`, '1')));
}
async function bareOpen(c, T) {
  const { browserContextId } = await T('context', () => c.send('Target.createBrowserContext'));
  const s = await T('page', async () => { const { targetId } = await c.send('Target.createTarget', { url: 'about:blank', browserContextId }); const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true }); await c.send('Page.enable', {}, sessionId); return sessionId; });
  await T('goto until load', async () => { const l = c.once('Page.loadEventFired', s); await c.send('Page.navigate', { url: `${base}/app/1` }, s); await l; });
  await T('until hydrated', () => c.js(s, until(`return document.querySelector('[data-ready=true]')`, '1')));
  return { s, browserContextId };
}
const N = 40, plain = (n, f) => f();
for (const kind of process.argv.slice(2)) {
  let { p, ws } = await open(kind); const b = await chromium.connectOverCDP(ws); const page = await (await b.newContext()).newPage(); await page.goto(`${base}/app/1`);
  for (const [name, run] of Object.entries(cases)) {
    for (let i = 0; i < 10; i++) await run(b, page, i);
    const c0 = process.cpuUsage(), k0 = ran(p.pid), t0 = now(); for (let i = 0; i < N; i++) await run(b, page, i);
    const wall = (now() - t0) / N, u = process.cpuUsage(c0), node = (u.user + u.system) / 1e3 / N, cpu = (ran(p.pid) - k0) / N;
    console.log(`${kind} | Playwright | ${name}: ${wall.toFixed(1)} ms, client cpu ${node.toFixed(1)}, browser cpu ${cpu.toFixed(1)}, idle at least ${(wall - node - cpu).toFixed(1)}`);
    const rows = [];
    for (let i = 0; i < N; i++) { wire = []; await run(b, page, i); rows.push(wire); wire = null; }
    const by = {}; let count = 0, busy = 0;
    for (const log of rows) { const open = new Map(); let since = 0;
      for (const [at, d, m] of log) if (d === 'send') { const text = JSON.stringify(m.params ?? {}); const src = m.params?.functionDeclaration ?? m.params?.expression ?? '';
          const what = text.length > 100000 ? 'INJECTED SCRIPT' : /checkElementStates/.test(text) ? (/"stable"/.test(text) ? 'checkElementStates with stable' : 'checkElementStates') : /setupHitTargetInterceptor/.test(text) ? 'setupHitTargetInterceptor' : m.method + (src.length && src.length < 60 ? '' : '');
          if (!open.size) since = at; open.set(m.id, [what, at]); count++; }
        else if (m.id && open.has(m.id)) { const [w, a] = open.get(m.id); (by[w] ??= []).push(at - a); open.delete(m.id); if (!open.size) busy += at - since; } }
    console.log(`  ${(count / N).toFixed(1)} commands, one unanswered for ${(busy / N).toFixed(1)} ms per run; per run, summed: ` + Object.entries(by).map(([w, l]) => [w, l.length / N, l.reduce((a, x) => a + x, 0) / N, med(l)]).sort((a, z) => z[2] - a[2]).slice(0, 14).map(([w, n, s, m]) => `${w} x${n.toFixed(1)} = ${s.toFixed(1)} (median ${m.toFixed(2)})`).join('; '));
  }
  await b.close().catch(() => {}); p.kill('SIGKILL');
  if (process.env.ONLY) continue;
  ({ p, ws } = await open(kind)); const c = await Bare.to(ws); const kept = await bareOpen(c, plain);
  for (const [name, run] of Object.entries({
    'dialog and form': (T, i) => bareDialog(c, kept.s, i, T),
    'whole test': async (T, i) => { const o = await bareOpen(c, T); await bareDialog(c, o.s, i, T); await T('close', () => c.send('Target.disposeBrowserContext', { browserContextId: o.browserContextId })); },
  })) {
    for (let i = 0; i < 10; i++) await run(plain, i);
    const c0 = process.cpuUsage(), k0 = ran(p.pid), t0 = now(); for (let i = 0; i < N; i++) await run(plain, i);
    const wall = (now() - t0) / N, u = process.cpuUsage(c0), node = (u.user + u.system) / 1e3 / N, cpu = (ran(p.pid) - k0) / N;
    const steps = {}; const T = async (n, f) => { const t = now(); const v = await f(); (steps[n] ??= []).push(now() - t); return v; }; for (let i = 0; i < N; i++) await run(T, i);
    console.log(`${kind} | bare client | ${name}: ${wall.toFixed(1)} ms, client cpu ${node.toFixed(1)}, browser cpu ${cpu.toFixed(1)}; medians: ${Object.entries(steps).map(([n, l]) => `${n} ${med(l).toFixed(1)}`).join(', ')}`);
  }
  // What the page's own work is made of, as the browser counts it.
  const parts = {}, keys = ['ScriptDuration', 'RecalcStyleDuration', 'LayoutDuration', 'TaskDuration'];
  for (let i = 0; i < N; i++) {
    const o = await bareOpen(c, plain); await c.send('Performance.enable', {}, o.s);
    const read = async () => Object.fromEntries((await c.send('Performance.getMetrics', {}, o.s)).metrics.map((m) => [m.name, m.value * 1000]));
    const zero = await read(); await bareDialog(c, o.s, i, plain); const end = await read();
    for (const k of keys) { (parts[`until hydrated ${k}`] ??= []).push(zero[k]); (parts[`dialog ${k}`] ??= []).push(end[k] - zero[k]); }
    // Playwright's injected script alone, in a world of its own on the ready page, and an empty one beside it.
    if (injected) for (const [n, empty] of [['world with nothing', true], ['world with the injected script', false], ['again in another world', false]]) {
      const { frameTree } = await c.send('Page.getFrameTree', {}, o.s); const t = now();
      const { executionContextId } = await c.send('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: n }, o.s);
      const q = { ...injected.params, returnByValue: false }; delete q.uniqueContextId; delete q.objectId; q.arguments = q.arguments?.map((a) => a.objectId ? { value: 0 } : a);
      if (injected.method === 'Runtime.evaluate') q.contextId = executionContextId; else q.executionContextId = executionContextId;
      if (empty) await c.send('Runtime.evaluate', { expression: '1', contextId: executionContextId }, o.s);
      else { const e = q.functionDeclaration ? null : await c.send('Runtime.evaluate', q, o.s); if (!e) { await c.send('Runtime.evaluate', { expression: injected.text, contextId: executionContextId }, o.s); } else if (e.exceptionDetails) (parts['injected script threw'] ??= []).push(0); }
      (parts[n] ??= []).push(now() - t);
    }
    await c.send('Target.disposeBrowserContext', { browserContextId: o.browserContextId });
  }
  console.log(`${kind} | in the page, medians: ${Object.entries(parts).map(([n, l]) => `${n} ${med(l).toFixed(1)}`).join('; ')}; injected via ${injected?.method} ${JSON.stringify(injected?.params)?.length}`);
  c.ws.close(); p.kill('SIGKILL');
}
site.kill(); process.exit(0);
