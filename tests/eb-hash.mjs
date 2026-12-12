// Prints the sha256 of 200 sampled bill statements. Run under three TZ values; the hash must not move.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { checkBill, statementText } from '../ebill.mjs';

const oracle = JSON.parse(execFileSync('python3', [new URL('eb-oracle.py', import.meta.url).pathname, '20261210', '5000'], { maxBuffer: 1 << 28 }).toString());
const h = createHash('sha256');
for (const row of oracle.slice(0, 200)) {
    const got = checkBill(row.input);
    if (got.errors.length) continue;
    h.update(statementText(got, { provider: 'State board', date: '10 Dec 2026', url: 'https://example.invalid/tool' }));
}
process.stdout.write(h.digest('hex'));
