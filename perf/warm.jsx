// The warm render of rerender.mjs without a browser: React updates one state of a page with 300 rows that stay
// the same. Runs on the tree of bench/js/dom.js; TURNS renders, the result is a check of what is on the page.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
const rows = Array.from({ length: 300 }, (_, i) => ({ id: i, name: `Part ${(i * 7919) % 1000}`, qty: (i * 37) % 90, origin: ['FR', 'CA', 'US', 'DE'][i % 4] }));
let toggle;
function App({ page }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState('');
  toggle = () => { setOpen((o) => !o); setSent('x'); };
  return (
    <main data-ready={true}>
      <nav>{[1, 2, 3, 4].map((n) => <a key={n} href={`/app/${n}`} id={`to${n}`}>Page {n}</a>)}</nav>
      <h1>Lots {page}</h1>
      <p id="count">{rows.length} rows</p>
      <button id="open" onClick={() => setOpen(true)}>New lot</button>
      {open && <form role="dialog" onSubmit={() => setOpen(false)}><button id="save" disabled={!sent.includes('@')}>Save</button></form>}
      <output id="sent">{sent}</output>
      <table><tbody>{rows.map((r) => (
        <tr key={r.id}><td>{r.name}</td><td>{r.qty}</td><td><span className="tag">{r.origin}</span></td><td><button className="row">Open</button></td></tr>
      ))}</tbody></table>
    </main>
  );
}
flushSync(() => createRoot(root).render(<App page="1" />));
for (let i = 0; i < TURNS; i++) flushSync(toggle);
const count = (n) => 1 + n.childNodes.reduce((a, c) => a + count(c), 0);
globalThis.result = count(root) + ' nodes';
