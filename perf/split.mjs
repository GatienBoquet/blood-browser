// perf script output on stdin: ms per dialog round, by the step of input and by what it was doing.
import { createInterface } from 'node:readline';
const hz = 5000, rounds = Number(process.env.ROUNDS);
const steps = ['user_down', 'user_up', 'user_move', 'user_text', 'hit_at', 'run_frame', 'runtime_command', 'Page.present', 'take_turn'];
const kinds = [['garbage collection', /engine_js\.(collection|mark_|sweep|last_chance|drain_marks)/], ['layout', /layout_layout\.|solve_requested/], ['style', /css_css\.|ensure_style/], ['DOM and other web APIs', /engine_web\.gen\./]];
const name = (s) => s.replace(/^blood\$/, '').replace(/\$[0-9a-f]{20,}.*$/, '').replace(/_[0-9a-f]{40,}$/, '');
const sum = {}, leaf = {}, below = {};
const take = (st) => { if (!st.length) return; // innermost first
  let step = 'other'; for (const s of steps) if (st.some((f) => f.endsWith('.' + s) || f.includes('.' + s))) { step = s; break; }
  let kind = kinds.find(([, r]) => st.some((f) => r.test(f)))?.[0];
  if (!kind) kind = st[0].endsWith('engine_js.dispatch') ? 'interpreter loop' : st.some((f) => f.endsWith('engine_js.dispatch')) ? 'other JavaScript runtime' : 'outside scripts';
  const add = (o, k) => o[k] = (o[k] ?? 0) + 1; add(sum[step] ??= {}, kind); add(leaf[step] ??= {}, st[0]);
  if (kind !== 'interpreter loop') for (const f of new Set(st)) add(below[step] ??= {}, f); };
let st = [];
for await (const l of createInterface({ input: process.stdin })) { const t = l.trim(); if (!t) { take(st); st = []; } else st.push(name(t.replace(/^[0-9a-f]+\s+/, ''))); }
take(st);
const ms = (n) => +(n * 1000 / hz / rounds).toFixed(3);
console.log('ms per round of the dialog case'); console.table(Object.fromEntries(Object.entries(sum).map(([s, o]) => [s, Object.fromEntries([...Object.entries(o), ['all', Object.values(o).reduce((a, b) => a + b, 0)]].map(([k, n]) => [k, ms(n)]))])));
for (const s of Object.keys(sum)) { console.log(`== ${s}: innermost`); for (const [f, n] of Object.entries(leaf[s]).sort((a, b) => b[1] - a[1]).slice(0, 14)) console.log(ms(n), f);
  console.log(`== ${s}: with callees, without the interpreter loop`); for (const [f, n] of Object.entries(below[s] ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 60)) console.log(ms(n), f); }
