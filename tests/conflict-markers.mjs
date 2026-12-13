// A green suite built on a tree that still has conflict markers in it means nothing.
//
// tests/updated.json was once committed with <<<<<<< Updated upstream inside it. nav.mjs threw while
// parsing it, and seven suites failed for that one cause. This suite makes that failure say its own
// name instead of arriving as six builder errors and a hash mismatch.
//
// Run:  node tests/conflict-markers.mjs
//       node tests/conflict-markers.mjs --selftest   (proves the scan can report a hit)
//
// A file is a hit only when it holds BOTH an opening marker line and a closing marker line, so a
// markdown setext underline of ======= is not mistaken for a conflict.
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const OPEN = /^<{7}(?: |$)/;
const CLOSE = /^>{7}(?: |$)/;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'shots']);
const BINARY = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.woff', '.woff2', '.ttf', '.zip', '.bundle', '.mp4']);

export function scan(root) {
    const hits = [];
    const walk = (dir) => {
        for (const name of readdirSync(dir)) {
            const path = join(dir, name);
            const st = statSync(path);
            if (st.isDirectory()) {
                if (!SKIP_DIRS.has(name)) walk(path);
                continue;
            }
            if (BINARY.has(extname(name).toLowerCase())) continue;
            if (st.size > 4_000_000) continue;
            let text;
            try {
                text = readFileSync(path, 'utf8');
            } catch {
                continue;
            }
            if (!text.includes('<<<<<<<') || !text.includes('>>>>>>>')) continue;
            const lines = text.split('\n');
            let open = -1;
            let close = -1;
            lines.forEach((line, i) => {
                if (open < 0 && OPEN.test(line)) open = i + 1;
                if (CLOSE.test(line)) close = i + 1;
            });
            if (open > 0 && close > open) hits.push({ file: relative(root, path), open, close });
        }
    };
    walk(root);
    return hits;
}

function selftest() {
    const clean = mkdtempSync(join(tmpdir(), 'cm-clean-'));
    writeFileSync(join(clean, 'page.html'), '<p>no markers here</p>\n');
    writeFileSync(join(clean, 'heading.md'), 'Title\n=======\n\nbody\n');
    if (scan(clean).length !== 0) {
        console.error('conflict-markers selftest: a clean tree with a setext heading was reported as a conflict');
        process.exit(1);
    }
    const dirty = mkdtempSync(join(tmpdir(), 'cm-dirty-'));
    mkdirSync(join(dirty, 'tests'));
    writeFileSync(join(dirty, 'tests', 'updated.json'), '{\n<<<<<<< Updated upstream\n"a": 1\n=======\n"a": 2\n>>>>>>> Stashed changes\n}\n');
    const found = scan(dirty);
    if (found.length !== 1 || found[0].file !== join('tests', 'updated.json')) {
        console.error(`conflict-markers selftest: a seeded conflict in tests/updated.json was not reported (found ${found.length})`);
        process.exit(1);
    }
    console.log('conflict-markers selftest: a clean tree reports nothing, a seeded conflict is reported with its file');
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv.includes('--selftest')) {
    selftest();
    process.exit(0);
}
const hits = scan(root);
if (hits.length) {
    for (const h of hits) console.error(`conflict markers: ${h.file} lines ${h.open}-${h.close}`);
    console.error(`conflict-markers: ${hits.length} file(s) carry conflict markers; the suite is not green until they are gone`);
    process.exit(1);
}
console.log('conflict-markers: no file in the tree carries conflict markers');
