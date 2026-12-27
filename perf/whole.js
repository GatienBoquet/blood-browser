// One whole test, alone in a browser of its own.
await page.goto('BASE/app/1'); await page.wait('#open:not([disabled])'); await page.click('#open'); await page.fill('#mail', 'x@y.z'); await page.click('#save'); await page.wait({ selector: '#sent', text: 'x@y.z' });
