// Prints the sha256 of 200 sampled statements. Run under three TZ values; the hash must not move.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { computeHousehold, statementText } from '../household.mjs';

const oracle = JSON.parse(execFileSync('python3', [new URL('hh-oracle.py', import.meta.url).pathname, '20261210', '5000'], { maxBuffer: 1 << 28 }).toString());
const h = createHash('sha256');
for (let i = 0; i < 200; i += 1) {
    const got = computeHousehold(oracle[i].input);
    // A HASH THAT SKIPS REFUSALS IS A HASH OF THE CLEAN CASES ONLY, and nothing in the file said so. The refusal
    // itself goes into the digest, so a change to an error message moves the hash like any other output.
    if (got.errors.length) { h.update(JSON.stringify(got.errors)); continue; }
    for (const p of got.perPerson) h.update(statementText(p, got, { household: 'Flat 4B', date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
}
process.stdout.write(h.digest('hex'));
