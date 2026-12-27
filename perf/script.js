// blood-browser run: the steps with 0.1.4's own page object. At most 256 calls a second are allowed.
const out = {}, med = (l) => l.sort((a, b) => a - b)[l.length >> 1];
const time = async (n, f) => { const t = Date.now(); await f(); (out[n] ??= []).push(Date.now() - t); };
for (let i = 0; i < 25; i++) {
  if (i % 8 === 7) await page.wait(1000);
  await time('goto', () => page.goto('BASE/app/1'));
  await time('dialog and form', async () => {
    await page.wait('#open:not([disabled])'); await page.click('#open'); await page.fill('#mail', `a${i}@b.c`); await page.click('#save'); await page.wait({ selector: '#sent', text: `a${i}@b.c` });
  });
}
return Object.entries(out).map(([n, l]) => `${n}: median ${med(l)} ms`).join('; ');
