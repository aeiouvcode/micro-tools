// Regenerate everything a page change reaches, in the order that cannot leave a stale artefact behind.
//
// Run:  node rebuild-page.mjs gr
//       node rebuild-page.mjs gr --check-only
//
// Why this exists: on 16 December a change to the gratuity page left settlement-lines.html describing the old page, and
// six suites that check the gratuity page itself were green. The two steps that get missed - nav.mjs and build-agg.mjs -
// are the two that write files nobody edits by hand and no page suite reads. A paragraph of instructions can be half
// followed; this cannot, because it stops at the first bad step and runs them in one fixed order.
//
// The page is named by its short code, the same one the build and template files use: gr, hb, np, agg and so on.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const code = process.argv[2];
const checkOnly = process.argv.includes('--check-only');

if (!code || code.startsWith('-')) {
  console.error('rebuild-page: name the page code, e.g. node rebuild-page.mjs gr');
  process.exit(2);
}

const build = join(here, 'tests', `build-${code}.mjs`);
if (!existsSync(build)) {
  console.error(`rebuild-page: no ${build}. Known builders: see tests/build-*.mjs`);
  process.exit(2);
}

function run(label, args) {
  process.stdout.write(`rebuild-page: ${label} ... `);
  const result = spawnSync(process.execPath, args, { cwd: here, encoding: 'utf8' });
  if (result.status !== 0) {
    console.log('FAILED');
    process.stdout.write(result.stdout || '');
    process.stderr.write(result.stderr || '');
    console.error(`rebuild-page: stopped at "${label}". Nothing after it ran, which is the point.`);
    process.exit(1);
  }
  console.log('ok');
  const line = (result.stdout || '').trim().split('\n').pop();
  if (line) console.log(`  ${line}`);
}

// 1. The page itself.
if (!checkOnly) run(`build ${code}`, [build]);
// 2. The aggregate is derived from the pages: a page change invalidates it even when no aggregate was touched.
if (!checkOnly) run('build-agg', [join(here, 'tests', 'build-agg.mjs')]);
// 3. nav runs AFTER the aggregate, not before: build-agg writes settlement-lines.html from scratch, so a nav pass
//    that ran first is thrown away with the page. This order was wrong in the first version of this script and the
//    build-agg --check below refused it, which is the whole argument for the script existing.
if (!checkOnly) run('nav', [join(here, 'tests', 'nav.mjs')]);
// 4. Both generators must reproduce what is on disk, byte for byte, with two builds agreeing.
run(`build ${code} --check`, [build, '--check']);
run('build-agg --check', [join(here, 'tests', 'build-agg.mjs'), '--check']);
// 5. The page's own suites, then the fleet checks that count every page.
const own = [`${code}-page.mjs`, `${code}-crosscheck.mjs`, `${code}-prorata.mjs`].map((f) => join(here, 'tests', f));
for (const suite of own) if (existsSync(suite)) run(suite.split('/').pop(), [suite]);
for (const fleet of ['money-format.mjs', 'phone-gate.mjs']) {
  const suite = join(here, 'tests', fleet);
  if (existsSync(suite)) run(fleet, [suite]);
}

console.log('rebuild-page: every artefact this page reaches is regenerated and checked.');
