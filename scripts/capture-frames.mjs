// Capture the three ledger frames, and refuse when the order is wrong.
//
// Frames must be captured AFTER the suites that rebuild pages: a suite rebuilds a page, so a frame captured before
// the suite run is older than the page it claims to show. STALE caught that once because STALE exists, but a rule
// that depends on the runner remembering an order is a habit, not an invariant. This refuses instead.
//
// Run:  node scripts/capture-frames.mjs [--force]
import puppeteer from 'puppeteer-core';
import { keyedTree } from '../tests/tree-key.mjs';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const page = join(root, 'credit-card-interest-check.html');
const STAMP = '/tmp/gate-ledger-suites.stamp';

const pages = readdirSync(root).filter((n) => n.endsWith('.html'));
const newest = pages.map((n) => ({ n, t: statSync(join(root, n)).mtimeMs })).sort((a, b) => b.t - a.t)[0];
const stampT = existsSync(STAMP) ? statSync(STAMP).mtimeMs : 0;
if (newest.t > stampT && !process.argv.includes('--force')) {
  console.log(`capture-frames: REFUSING - ${newest.n} was written at ${new Date(newest.t).toISOString()} and the suite run finished at ${stampT ? new Date(stampT).toISOString() : 'never (no stamp)'}.`);
  console.log('capture-frames: frames captured now would be older than a page the suites rebuilt. Run the suites first, then capture.');
  process.exit(1);
}

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
for (const [w, h, out] of [[390, 844, '/downloads/shots/ledger-390.png'], [1280, 800, '/downloads/shots/ledger-1280.png'], [412, 915, '/downloads/shots/ledger-pixel.png']]) {
  const tab = await browser.newPage();
  await tab.setViewport({ width: w, height: h, deviceScaleFactor: 2, isMobile: w < 800, hasTouch: w < 800 });
  await tab.goto('file://' + page, { waitUntil: 'load' });
  await tab.screenshot({ path: out });
  const sw = await tab.evaluate(() => document.documentElement.scrollWidth);
  console.log(`${out} ${w}x${h} scrollWidth ${sw}`);
  await tab.close();
}
await browser.close();
console.log(`capture-frames: newest page ${newest.n} at ${new Date(newest.t).toISOString()}, suite stamp ${stampT ? new Date(stampT).toISOString() : 'none'}, frames captured after it`);

// THE FRAME CARRIES THE TREE IT WAS CAPTURED AGAINST. A frame newer than the suite on a tree that has since moved is fresh
// and about a different object; the key beside it is what lets the gate tell those apart. One implementation, shared with
// the gate, so "the same tree" is one computation.
{
  const { writeFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const { dirname, join } = await import('node:path');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const key = keyedTree(root);
  const frames = ['/downloads/shots/ledger-390.png', '/downloads/shots/ledger-1280.png', '/downloads/shots/ledger-pixel.png'];
  for (const f of frames) writeFileSync(`${f}.key`, key + '\n');
  console.log(`capture-frames: ${frames.length} frame(s) keyed to tree ${key}`);
}
