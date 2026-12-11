// The counter is built to the branch and switched off. This test is the proof that "off" means the
// pages are unchanged, byte for byte, so nobody has to take the flag's word for it.
//
// Run:  node tests/analytics-flag.mjs
//
// Five things, and the first is the one that matters while the flag is off:
//   1. flag off: every page written is identical to the page in the tree
//   2. flag on, goatcounter: exactly one counter tag per page, the vendor's own snippet
//   3. flag on, cloudflare: exactly one beacon per page, carrying the token
//   4. flag on with no site code or token: the build refuses rather than shipping a broken counter
//   5. the tree and the flag agree: no page carries a counter today
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..');
const PAGES = readdirSync(ROOT).filter((n) => extname(n) === '.html').sort();
const EXPECTED = Number(process.env.EXPECTED_PAGES || 38);
const sha = (text) => createHash('sha256').update(text).digest('hex');

let fails = 0;
let checks = 0;
const check = (name, ok, detail) => {
  checks += 1;
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

const configPath = join(ROOT, 'analytics.json');
const original = readFileSync(configPath, 'utf8');
const writeConfig = (config) => execFileSync('node', ['-e',
  `require('fs').writeFileSync(${JSON.stringify(configPath)}, ${JSON.stringify(JSON.stringify(config, null, 2))})`]);

const build = (config) => {
  writeConfig(config);
  const out = mkdtempSync(join(tmpdir(), 'analytics-'));
  try {
    execFileSync('node', [join(ROOT, 'analytics.mjs'), '--out', out], { stdio: 'pipe' });
    return out;
  } catch (error) {
    // A build that refuses is a result to report, not a reason to stop the run: the later checks
    // still have to say whether the tree agrees with the flag.
    return { failed: String(error.stderr || error.message).trim() };
  }
};

try {
  // 1. off means unchanged
  const offDir = build({ enabled: false, provider: 'goatcounter', site: '', token: '' });
  if (offDir.failed) { check('the build runs with the flag off', false, offDir.failed); }
  const differ = PAGES.filter((name) => sha(readFileSync(join(ROOT, name), 'utf8')) !== sha(readFileSync(join(offDir, name), 'utf8')));
  check('with the flag off, every page is byte-identical to the tree', differ.length === 0, differ);
  check(`all ${EXPECTED} pages were written`, readdirSync(offDir).filter((n) => n.endsWith('.html')).length >= EXPECTED, readdirSync(offDir).length);
  rmSync(offDir, { recursive: true, force: true });

  // 2. goatcounter
  const gcDir = build({ enabled: true, provider: 'goatcounter', site: 'microtools', token: '' });
  if (gcDir.failed) { check('the build runs with goatcounter enabled', false, gcDir.failed); }
  const gcPages = PAGES.map((name) => ({ name, html: readFileSync(join(gcDir, name), 'utf8') }));
  const gcBad = gcPages.filter(({ html }) => (html.match(/data-goatcounter/g) || []).length !== 1
    || (html.match(/gc\.zgo\.at\/count\.js/g) || []).length !== 1);
  check('goatcounter: exactly one counter tag on every page', gcBad.length === 0, gcBad.map((x) => x.name));
  check('goatcounter: the tag is the vendor snippet, unmodified',
    gcPages.every(({ html }) => html.includes('<script data-goatcounter="https://microtools.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>')));
  check('goatcounter: the tag sits immediately before </body>',
    gcPages.every(({ html }) => html.includes('count.js"></script></body>')));
  rmSync(gcDir, { recursive: true, force: true });

  // 3. cloudflare
  const cfDir = build({ enabled: true, provider: 'cloudflare', site: '', token: 'abc123' });
  if (cfDir.failed) { check('the build runs with cloudflare enabled', false, cfDir.failed); }
  const cfPages = PAGES.map((name) => ({ name, html: readFileSync(join(cfDir, name), 'utf8') }));
  const cfBad = cfPages.filter(({ html }) => (html.match(/cloudflareinsights\.com\/beacon/g) || []).length !== 1);
  check('cloudflare: exactly one beacon on every page', cfBad.length === 0, cfBad.map((x) => x.name));
  check('cloudflare: the beacon carries the token', cfPages.every(({ html }) => html.includes('"token":"abc123"')));
  rmSync(cfDir, { recursive: true, force: true });

  // 4. refuse to build a counter with nothing to report to
  let refused = false;
  try {
    writeConfig({ enabled: true, provider: 'goatcounter', site: '', token: '' });
    const out = mkdtempSync(join(tmpdir(), 'analytics-'));
    execFileSync('node', [join(ROOT, 'analytics.mjs'), '--out', out], { stdio: 'pipe' });
    rmSync(out, { recursive: true, force: true });
  } catch (error) {
    refused = /site code/.test(String(error.stderr || error.message));
  }
  check('an enabled counter with no site code is refused, not shipped empty', refused);

  // 5. the tree and the flag agree today
  writeConfig({ enabled: false, provider: 'goatcounter', site: '', token: '' });
  const carrying = PAGES.filter((name) => /data-goatcounter|cloudflareinsights\.com\/beacon/.test(readFileSync(join(ROOT, name), 'utf8')));
  check('no page in the tree carries a counter today', carrying.length === 0, carrying);
  let checkRun = '';
  let checkOk = false;
  try {
    checkRun = execFileSync('node', [join(ROOT, 'analytics.mjs'), '--check'], { encoding: 'utf8' });
    checkOk = /flag off; \d+ pages agree/.test(checkRun);
  } catch (error) {
    checkRun = String(error.stdout || error.stderr || error.message).trim();
  }
  check('analytics.mjs --check agrees with the tree', checkOk, checkRun);
} finally {
  execFileSync('node', ['-e', `require('fs').writeFileSync(${JSON.stringify(configPath)}, ${JSON.stringify(original)})`]);
}

if (checks < 10) { console.log(`only ${checks} of 10 checks ran`); process.exit(1); }
console.log(fails === 0 ? `\nall ${checks} analytics flag checks passed` : `\n${fails} analytics flag checks failed`);
process.exit(fails === 0 ? 0 : 1);
