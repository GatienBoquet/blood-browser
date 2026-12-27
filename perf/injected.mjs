// What Playwright itself evaluates while a test opens a page and goes on to a second: calls and characters.
process.env.DEBUG = 'pw:protocol'; process.env.DEBUG_COLORS = '0';
const seen = {}; const write = process.stderr.write.bind(process.stderr); let phase = 'start';
process.stderr.write = (s, ...r) => {
  const m = /SEND ► (\{.*)/s.exec(String(s));
  if (m) { const k = /"method":"([^"]+)"/.exec(m[1])?.[1]; const size = /length="?(\d+)/.exec(m[1]) ? 0 : m[1].length; const e = ((seen[phase] ??= {})[k] ??= []); e.push(size); }
  return true;
};
const { spawn } = await import('node:child_process');
const { createServer } = await import('node:http');
const { chromium } = (await import('playwright'));
const server = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>s</title><h1>Hello</h1><button>go</button>'); }).listen(0);
await new Promise((r) => server.once('listening', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const p = spawn(process.argv[2], ['serve', '--cdp', '--port', '39871'], { stdio: 'ignore' });
for (;;) { try { await fetch('http://127.0.0.1:39871/json/version'); break; } catch { await new Promise((r) => setTimeout(r, 5)); } }
const b = await chromium.connectOverCDP('http://127.0.0.1:39871');
const page = await (await b.newContext()).newPage();
for (const n of ['first page', 'second page']) { phase = n; await page.goto(url); await page.click('button'); await page.waitForSelector('h1'); }
for (const [ph, by] of Object.entries(seen)) for (const [k, l] of Object.entries(by)) console.log(ph, k, l.length, 'calls, characters:', l.join(' '));
p.kill(); process.exit(0);
