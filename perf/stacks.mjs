// Samples of `perf script` as a tree of the style, layout and DOM functions in each stack: percent of all samples.
import { readFileSync } from 'node:fs';
const KEEP = /layout_layout\.(solve_tree|Tree\.try|refusal|splice|resume|restyle_boxes|redo|revive|put_back|capture|overflow|emit|prepare|position|index_previous|save_inputs|Ctx\.(build|layout_root|layout_table|intrinsic))|css_css\.(Engine\.restyle|Engine\.style_all|restyle_plan|walk|forget)|engine_web\.(Element_|Node_|Range_|Document_|request_layout|note_changes|styles_changed|styles_before|patch_layout|rebind|style_images|run_frame|Page\.present|focus_fixup|input_focusable|hit|user_|geometry_box|pointer|edit_)/;
const root = { n: 0, kids: new Map() };
for (const block of readFileSync(0, 'utf8').split('\n\n')) {
  const names = block.split('\n').map((l) => l.trim().replace(/^[0-9a-f]+ /, '').replace(/^blood\$/, '').replace(/\$.*/, '')).filter(Boolean).reverse();
  if (!names.length) continue;
  let at = root; at.n++;
  let last = '';
  for (const n of names) if (KEEP.test(n) && n !== last) { last = n; if (!at.kids.has(n)) at.kids.set(n, { n: 0, kids: new Map() }); at = at.kids.get(n); at.n++; }
}
const show = (x, name, depth) => { if (x.n / root.n < 0.003) return; console.log(`${(100 * x.n / root.n).toFixed(1).padStart(5)} ${'  '.repeat(depth)}${name}`); for (const [k, v] of [...x.kids].sort((a, b) => b[1].n - a[1].n)) show(v, k, depth + 1); };
show(root, `${root.n} samples`, 0);
