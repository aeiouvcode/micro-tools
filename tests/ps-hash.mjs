// Prints the sha256 of 200 sampled payslip statements. Run under three TZ values; the hash must not move.
// The cases come from tests/ps-crosscheck.mjs, which is seeded, so the sample is the same every run.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { checkPayslip, statementText } from '../payslip.mjs';

const data = JSON.parse(readFileSync('/tmp/ps-cases.json', 'utf8'));
const h = createHash('sha256');
let n = 0;
for (const row of data.cases.slice(0, 200)) {
    const got = checkPayslip(row);
    // A HASH THAT SKIPS REFUSALS IS A HASH OF THE CLEAN CASES ONLY, and nothing in the file said so. The refusal
    // itself goes into the digest, so a change to an error message moves the hash like any other output.
    if (got.errors.length) { h.update(JSON.stringify(got.errors)); continue; }
    h.update(statementText(got, { date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
    n += 1;
}
process.stdout.write(`${h.digest('hex')} (${n} statements)\n`);
