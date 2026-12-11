// Build credit-card-interest-check.html from tests/template-cc.html and the engine in cc-interest.mjs.
//
// Run:  node tests/build-cc.mjs            write the page
//       node tests/build-cc.mjs --check    assert the page on disk is what this build produces
//
// The engine is inlined rather than fetched, because a second request per page is the one budget this
// lane protects. Its module syntax is stripped and the result is asserted to carry no import or export:
// a page that silently lost its arithmetic would still render, which is the failure mode to refuse.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const templatePath = join(here, 'template-cc.html');
const enginePath = join(root, 'cc-interest.mjs');
const outPath = join(root, 'credit-card-interest-check.html');

const template = readFileSync(templatePath, 'utf8');
const engineSource = readFileSync(enginePath, 'utf8');

const engine = engineSource
  .replace(/^export const /gm, 'const ')
  .replace(/^export function /gm, 'function ')
  .replace(/^import[\s\S]*?from '[^']+';\n/gm, '');

if (/^\s*(import|export)\s/m.test(engine)) throw new Error('build-cc: an import or export survived in the inlined engine');
if (!/function computeInterest\(/.test(engine)) throw new Error('build-cc: the engine lost computeInterest');
if (!/function survey\(/.test(engine)) throw new Error('build-cc: the engine lost survey');

const page = template.replace('/*__ENGINE__*/', () => engine.trim());
if (page.includes('__ENGINE__')) throw new Error('build-cc: the engine placeholder was not replaced');
if (!page.includes('</head>')) throw new Error('build-cc: the template has no </head>, so the nav style would have nowhere to land');

const check = process.argv.includes('--check');
if (check) {
  if (!existsSync(outPath)) throw new Error('build-cc: the page does not exist yet');
  const onDisk = readFileSync(outPath, 'utf8');
  if (onDisk !== page) {
    throw new Error(`build-cc: the page on disk is not what this build produces (${Buffer.byteLength(onDisk)} on disk, ${Buffer.byteLength(page)} built)`);
  }
  console.log(`build-cc: page on disk matches the generator byte for byte (${Buffer.byteLength(page)} bytes)`);
} else {
  writeFileSync(outPath, page);
  console.log(`build-cc: wrote ${outPath} (${Buffer.byteLength(page)} bytes)`);
}
