// Hand-worked fixtures for the settlement page. Each expected figure is written as
// the arithmetic that produces it, so the number can be checked by hand without
// running anything. The 20,000-case oracle in tests/oracle.py is the broad check;
// this file is the one a reader can follow.
//
// Run:  node tests/fixtures.mjs
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../move-out-settlement.html', import.meta.url), 'utf8');
const embedded = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])[0];
const { settlement, statementText } = new Function(embedded + '; return {settlement, statementText};')();

const cases = [
  {
    name: '18 of 31 days, actual days: 45,000 x 18 / 31 = 26,129.032258 -> 26,129.03',
    input: { currency: '₹', rent: '45,000', lastDay: '2026-03-18', method: 'actual', rentPaid: '0', deposit: '90,000', deductions: [{ label: 'Cleaning', amount: '3,500' }], credits: [], hasNotice: false },
    net: 6037097n, // 90,000.00 - 3,500.00 - 26,129.03 = 60,370.97
  },
  {
    name: 'banker 30-day month: 45,000 x 18 / 30 = 27,000.00 exactly',
    input: { currency: '₹', rent: '45,000', lastDay: '2026-03-18', method: 'thirty', rentPaid: '0', deposit: '90,000', deductions: [], credits: [], hasNotice: false },
    net: 6300000n, // 90,000.00 - 27,000.00 = 63,000.00
  },
  {
    name: 'annualised 365: 45,000 x 12 x 18 / 365 = 26,630.136986 -> 26,630.14',
    input: { currency: '₹', rent: '45,000', lastDay: '2026-03-18', method: 'annual', rentPaid: '0', deposit: '90,000', deductions: [], credits: [], hasNotice: false },
    net: 6336986n, // 90,000.00 - 26,630.14 = 63,369.86
  },
  {
    name: 'full month charged then capped: 31 of 31 days at the 30-day rate = 46,500.00, capped at 45,000.00',
    input: { currency: '₹', rent: '45,000', lastDay: '2026-03-31', method: 'thirty', rentPaid: '0', deposit: '45,000', deductions: [], credits: [], hasNotice: false },
    net: 0n, // 45,000.00 - 45,000.00 (capped) = 0.00
  },
  {
    name: 'notice served in full: 10 Feb to 18 Mar is 37 days, 30 required, no shortfall',
    input: { currency: '₹', rent: '45,000', lastDay: '2026-03-18', method: 'actual', rentPaid: '45,000', deposit: '0', deductions: [], credits: [], hasNotice: true, noticeRequired: 30, noticeGiven: '2026-02-10' },
    net: 4500000n - 2612903n, // 45,000.00 paid - 26,129.03 charged = 18,870.97
  },
  {
    name: 'notice short: 30 required, 10 served, 20 short at 45,000 / 31 = 1,451.612903 -> 29,032.26',
    input: { currency: '₹', rent: '45,000', lastDay: '2026-03-18', method: 'actual', rentPaid: '45,000', deposit: '0', deductions: [], credits: [], hasNotice: true, noticeRequired: 30, noticeGiven: '2026-03-09' },
    net: 4500000n - 2612903n - 2903226n, // 45,000.00 - 26,129.03 - 29,032.26 = -10,161.29
  },
];

let fails = 0;
for (const c of cases) {
  const got = settlement(c.input);
  if (!got.ok) { fails += 1; console.log(`FAIL ${c.name}: refused, ${got.error}`); continue; }
  if (got.netMinor !== c.net) { fails += 1; console.log(`FAIL ${c.name}: net ${got.netMinor}, expected ${c.net}`); continue; }
  if (!statementText(got).includes(got.netText)) { fails += 1; console.log(`FAIL ${c.name}: statement does not carry the net`); continue; }
  console.log(`ok   ${c.name} -> ${got.netText}`);
}
console.log(`\n${cases.length - fails}/${cases.length} hand-worked fixtures`);
process.exit(fails === 0 ? 0 : 1);
