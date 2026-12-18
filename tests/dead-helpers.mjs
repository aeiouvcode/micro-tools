// Every function in the built pages and the engines whose name says it is a user-facing control, and how many times each
// is referred to anywhere outside its own definition. A zero is a control that exists and is not wired. A handler passed
// WITHOUT parentheses is still a use, so the count looks for the bare name and not only for a call - which is how the
// move-out page's copy button was found by hand on 17 Dec: fallbackCopy() was present with no caller at all.
//
// WHAT A ZERO MEANS, AND WHAT IT DOES NOT - both limits stated here because the number will travel without this file:
//   It finds DEAD ROOTS, not dead code. If a lost control's handler calls two helpers, the handler has no references and
//   is flagged, but each helper has one reference - from the dead handler - and is not. A chain of dead code reads as
//   alive below its root. That is enough, because the root is the thing to find, but "0 with no reference" means "no
//   dead roots on this tree", never "no dead code".
//   The count is TEXTUAL. A function whose only remaining caller sits inside a string, a comment, or a block that is
//   never executed counts as live. So a zero is strong and a non-zero is weak.
//
// PROVEN ON A KNOWN POSITIVE before it was trusted: appending `function copyNeverUsed(){}` to gratuity-check.html made it
// report "DEAD gratuity-check.html: copyNeverUsed", and restoring the page returned it to 0. A sweep that has never
// reported anything is a claim, not an instrument.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd();
const files = readdirSync(root).filter((f) => /\.(html|mjs)$/.test(f));
const NAMES = /^(copy|download|export|save|share|print|generate)/i;
const sources = new Map(files.map((f) => [f, readFileSync(join(root, f), 'utf8')]));
const rows = [];
for (const [file, text] of sources) {
  const defs = [...text.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]);
  for (const name of new Set(defs)) {
    if (!NAMES.test(name)) continue;
    let uses = 0;
    for (const [other, otherText] of sources) {
      const re = new RegExp(`\\b${name}\\b`, 'g');
      const hits = (otherText.match(re) || []).length;
      uses += other === file ? hits - 1 : hits;
    }
    rows.push({ file, name, uses });
  }
}
rows.sort((a, b) => a.uses - b.uses || a.file.localeCompare(b.file));
const dead = rows.filter((r) => r.uses === 0);
console.log(`dead-helpers: ${rows.length} definition(s) matching a control name across ${new Set(rows.map((r) => r.file)).size} file(s), ${dead.length} with no reference outside their own definition`);
for (const r of dead) console.log(`  DEAD ${r.file}: ${r.name}`);
for (const r of rows.filter((x) => x.uses > 0 && x.uses < 3)) console.log(`  thin ${r.file}: ${r.name} (${r.uses})`);
if (dead.length) { console.error('dead-helpers: a control exists and nothing refers to it'); process.exit(1); }
