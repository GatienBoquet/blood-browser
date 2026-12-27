// The steps of bench.mjs for `blood-browser run`, which 0.1.4 already has. The browser allows 256 calls a second.
const LOOPS = 20, out = {};
const until = (test) => page.evaluate(`new Promise(r=>{const t=()=>{${test}};if(t())return r(1);const o=new MutationObserver(()=>{if(t()){o.disconnect();r(1)}});o.observe(document,{subtree:true,childList:true,attributes:true,characterData:true})})`);
const ready = () => page.wait('[data-ready=true]');
const text = (id, s) => until(`return document.getElementById('${id}')?.textContent===${JSON.stringify(s)}`);
const cases = {
  'small page: goto, click, read': async () => { await page.goto('BASE/'); await page.click('button'); if (await page.evaluate("document.querySelector('button').textContent") !== 'done') throw new Error('click'); },
  'React page: goto until hydrated': async (i) => { await page.goto(`BASE/app/${1 + i % 4}`); await ready(); },
  'React page: link to the next page': async (i) => { await page.click(`#to${1 + (i + 1) % 4}`); await until(`return document.querySelector('h1').textContent==='Lots ${1 + (i + 1) % 4}'`); await ready(); },
  'React page: filter 300 rows': async (i) => { await page.fill('#filter', String(i % 10)); await until("return document.getElementById('count').textContent!=='300 rows'"); await page.fill('#filter', ''); await text('count', '300 rows'); },
  'React page: dialog and form': async (i) => { await page.click('#open'); await page.fill('#mail', `a${i}@b.c`); await page.click('#save'); await text('sent', `a${i}@b.c`); },
};
for (const [name, run] of Object.entries(cases)) {
  for (let i = 0; i < 3; i++) await run(i);
  await page.wait(1050);
  const t = Date.now(); for (let i = 0; i < LOOPS; i++) await run(i); out[name] = (Date.now() - t) / LOOPS;
  await page.wait(1050);
}
return JSON.stringify(out);
