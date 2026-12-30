import { chromium } from 'playwright'; import { spawn } from 'node:child_process'; import http from 'node:http';
const html = `<!doctype html><input type=file id=f><p id=o></p><script>f.onchange=()=>{o.textContent=f.files[0].name+' '+f.files[0].size}</script>`;
const srv = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(html) }); await new Promise(r => srv.listen(8145, r));
const med = a => a.sort((x, y) => x - y)[a.length >> 1];
async function go(name, b) { const row = []; let c, p; const fresh = async () => { await c?.close(); c = await b.newContext(); p = await c.newPage(); await p.goto('http://localhost:8145/') };
  for (const mb of [1, 10, 36]) { const buffer = Buffer.alloc(mb * 1048576, 7), t = [];
    for (let i = 0; i < 5; i++) { await fresh(); const s = performance.now(); await p.setInputFiles('#f', { name: 'a.pdf', mimeType: 'application/pdf', buffer }); t.push(performance.now() - s) }
    const ok = await p.evaluate(async () => { const u = new Uint8Array(await f.files[0].arrayBuffer()); return u.length + ':' + u.every(x => x === 7) }); if (ok !== mb * 1048576 + ':true') throw Error(ok); row.push(mb + ' MB ' + med(t).toFixed(0)) }
  await fresh(); const d = await p.evaluate(() => { const s = '\0'.repeat(1e7), t = performance.now(); Uint8Array.from(s, c => c.charCodeAt(0)); return performance.now() - t }); console.log('RESULT', name, row.join(', '), '| from() 10M chars', d.toFixed(0)); await c.close() }
for (let round = 0; round < 2; round++) { const b = await chromium.launch(); await go('chromium', b); await b.close();
  for (const [name, bin] of [['before', process.argv[2]], ['after', process.argv[3]]]) { const s = spawn(bin, ['serve', '--cdp', '--port', '9444'], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 1500)); const k = await chromium.connectOverCDP('http://127.0.0.1:9444'); await go(name, k); await k.close(); s.kill(); await new Promise(r => setTimeout(r, 500)) } }
srv.close();
