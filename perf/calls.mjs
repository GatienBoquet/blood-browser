// node perf/calls.mjs stock chromium: where a Playwright test's waiting goes. A relay in a thread of its own stamps
// each DevTools message; from them: time some command was unanswered (the browser's turn), and the rest (the client's).
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect, createServer as tcp } from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

/** The headless shell Playwright runs by default; `executablePath` names the full browser. */
function shell() {
  const root = join(homedir(), '.cache/ms-playwright'), dir = join(root, readdirSync(root).find((n) => n.startsWith('chromium_headless_shell')));
  const inner = join(dir, readdirSync(dir).find((n) => n.startsWith('chrome-')));
  return join(inner, readdirSync(inner).find((n) => /^(chrome-)?headless[-_]shell$/.test(n)));
}
/** Nanoseconds the threads of a process and all below it have run. */
function ran(root) {
  const all = readdirSync('/proc').filter((p) => /^\d+$/.test(p)).flatMap((p) => { try { const s = readFileSync(`/proc/${p}/stat`, 'utf8'); return [[+p, +s.slice(s.lastIndexOf(')') + 2).split(' ')[1]]]; } catch { return []; } });
  const mine = new Set([root]); let n; do { n = mine.size; for (const [p, up] of all) if (mine.has(up)) mine.add(p); } while (n !== mine.size);
  let ns = 0; for (const p of mine) try { for (const t of readdirSync(`/proc/${p}/task`)) ns += +readFileSync(`/proc/${p}/task/${t}/schedstat`, 'utf8').split(' ')[0]; } catch {}
  return ns;
}
if (!isMainThread) {
  let log = [];
  const s = tcp((a) => {
    a.setNoDelay(true); const b = connect(workerData.port, '127.0.0.1'); b.setNoDelay(true);
    a.on('data', (d) => { log.push([performance.timeOrigin + performance.now(), 0, d]); b.write(d); });
    b.on('data', (d) => { log.push([performance.timeOrigin + performance.now(), 1, d]); a.write(d); });
    for (const x of [a, b]) { x.on('close', () => { a.destroy(); b.destroy(); }); x.on('error', () => {}); }
  }).listen(0, '127.0.0.1', () => parentPort.postMessage(s.address().port));
  parentPort.on('message', () => { parentPort.postMessage(log); log = []; });
} else {
  const { createElement } = await import('react'); const { renderToString } = await import('react-dom/server'); const { chromium } = await import('playwright');
  const here = import.meta.dirname; const { App } = await import('./out/ssr.mjs'); const js = readFileSync(join(here, 'out/app.js'));
  const html = `<!doctype html><title>1</title><body data-page=1><div id=root>${renderToString(createElement(App, { page: '1' }))}</div><script src=/app.js></script>`;
  const server = createServer((q, r) => { r.writeHead(200, { 'content-type': q.url === '/app.js' ? 'text/javascript' : 'text/html', 'cache-control': q.url === '/app.js' ? 'max-age=31536000, immutable' : 'no-store' }); r.end(q.url === '/app.js' ? js : html); }).listen(0);
  await new Promise((r) => server.once('listening', r)); const base = `http://127.0.0.1:${server.address().port}`;
  const dir = readdirSync(join(here, 'node_modules/@context-dot-dev')).find((n) => /linux/.test(n));
  const bin = { stock: join(here, 'node_modules/@context-dot-dev', dir, 'bin/blood-browser'), new: join(here, 'new/bin/blood-browser') };
  for (const kind of process.argv.slice(2)) {
    const port = 20000 + Math.floor(Math.random() * 20000);
    const p = spawn(kind === 'chromium' ? shell() : bin[kind], kind === 'chromium' ? ['--headless', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'c-'))}`] : ['serve', '--cdp', '--port', String(port)], { stdio: 'ignore' });
    let v; for (;;) { try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
    const w = new Worker(new URL(import.meta.url), { workerData: { port } }); const via = await new Promise((r) => w.once('message', r));
    const b = await chromium.connectOverCDP(`ws://127.0.0.1:${via}${new URL(v.webSocketDebuggerUrl).pathname}`);
    const take = () => new Promise((r) => { w.once('message', r); w.postMessage(0); });
    const c0 = await b.newContext(); const pg = await c0.newPage(); await pg.goto(base);
    const steps = {
      'new context and page': async () => { const c = await b.newContext(); await c.newPage(); await c.close(); },
      'goto': () => pg.goto(base), 'click': () => pg.click('#open'), 'fill': () => pg.fill('#mail', 'a@b.c'), 'click save': () => pg.click('#save'),
      'evaluate': () => pg.evaluate(() => 1), 'textContent': () => pg.textContent('h1'),
    };
    const sum = {};
    for (let i = 0; i < 25; i++) for (const [n, f] of Object.entries(steps)) {
      await take(); const c0 = ran(p.pid); const t = performance.timeOrigin + performance.now(); await f(); const e = performance.timeOrigin + performance.now(); const cpu = (ran(p.pid) - c0) / 1e6; const log = await take();
      if (i < 5) continue;
      const s = (sum[n] ??= { ms: [], theirs: [], sent: 0, got: 0, bytes: 0, by: {}, cpu: [], slow: [] }); s.ms.push(e - t); s.cpu.push(cpu);
      let tx = Buffer.alloc(0), rx = Buffer.alloc(0), open = new Map(), since = 0, wait = 0;
      for (const [at, back, chunk] of log) {
        let buf = Buffer.concat([back ? rx : tx, Buffer.from(chunk)]);
        for (;;) {
          if (buf.length < 2) break; let len = buf[1] & 127, o = 2;
          if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); o = 4; } else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); o = 10; }
          const m = back ? null : buf.subarray(o, o + 4); if (!back) o += 4; if (buf.length < o + len) break;
          const d = Buffer.from(buf.subarray(o, o + len)); if (m) for (let k = 0; k < d.length; k++) d[k] ^= m[k & 3];
          buf = buf.subarray(o + len); let j; try { j = JSON.parse(d); } catch { continue; }
          if (!back) { if (!open.size) since = at; open.set(j.id, [j.method, at, (JSON.stringify(j.params) ?? "").slice(-260)]); s.sent++; }
          else { s.got++; s.bytes += len; if (j.id && open.has(j.id)) { const [name, a] = open.get(j.id); (s.by[name] ??= []).push(at - a); if (at - a > 2 && i === 24) s.slow.push(`${(at - a).toFixed(1)} ${name} ${open.get(j.id)[2]}`); open.delete(j.id); if (!open.size) wait += at - since; } }
        }
        if (back) rx = buf; else tx = buf;
      }
      s.theirs.push(wait);
    }
    const med = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
    for (const [n, s] of Object.entries(sum)) {
      const k = s.ms.length;
      console.log(`${kind} | ${n} | ${med(s.ms).toFixed(2)} ms, a command unanswered ${med(s.theirs).toFixed(2)}, browser cpu ${med(s.cpu).toFixed(2)} | ${s.sent / k} sent, ${s.got / k} received, ${Math.round(s.bytes / k)} bytes | ${Object.entries(s.by).map(([m, l]) => [m, l.length / k, med(l)]).sort((a, b) => b[1] * b[2] - a[1] * a[2]).slice(0, 7).map(([m, c, t]) => `${m} x${c} ${t.toFixed(2)}`).join(', ')}`);
      for (const x of s.slow) console.log(`${kind} |   slow: ${x}`);
    }
    await b.close().catch(() => {}); p.kill('SIGKILL'); await w.terminate();
  }
  process.exit(0);
}
