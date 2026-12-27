// A server-rendered dashboard like those of ordinary React apps: a table, a filter, a dialog, a checked form.
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';

const rows = Array.from({ length: 300 }, (_, i) => ({ id: i, name: `Part ${(i * 7919) % 1000}`, qty: (i * 37) % 90, origin: ['FR', 'CA', 'US', 'DE'][i % 4] }));

export function App({ page }) {
  const [ready, setReady] = useState(false);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [mail, setMail] = useState('');
  const [sent, setSent] = useState('');
  const query = useDeferredValue(text);
  useEffect(() => setReady(true), []);
  const shown = useMemo(() => rows.filter((r) => r.name.includes(query)), [query]);
  return (
    <main data-ready={ready}>
      <nav>{[1, 2, 3, 4].map((n) => <a key={n} href={`/app/${n}`} id={`to${n}`}>Page {n}</a>)}</nav>
      <h1>Lots {page}</h1>
      <input id="filter" value={text} onChange={(e) => setText(e.target.value)} />
      <p id="count">{shown.length} rows</p>
      <button id="open" disabled={!ready} onClick={() => setOpen(true)}>New lot</button>
      {open && (
        <form role="dialog" onSubmit={(e) => { e.preventDefault(); setSent(mail); setOpen(false); }}>
          <input id="mail" type="email" value={mail} onChange={(e) => setMail(e.target.value)} />
          <button id="save" disabled={!mail.includes('@')}>Save</button>
        </form>
      )}
      <output id="sent">{sent}</output>
      <table><tbody>{shown.map((r) => (
        <tr key={r.id}><td>{r.name}</td><td>{r.qty}</td><td><span className="tag">{r.origin}</span></td><td><button className="row">Open</button></td></tr>
      ))}</tbody></table>
    </main>
  );
}
if (typeof document !== 'undefined') hydrateRoot(document.getElementById('root'), <App page={document.body.dataset.page} />);
