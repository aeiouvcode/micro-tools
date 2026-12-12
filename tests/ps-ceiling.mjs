// The PF wage ceiling moved on 17 September 2026, which leaves a population mid-transition. This suite
// checks what the page says to each part of it, because the one thing this card must never do is tell a
// correct payslip that it is wrong.
//
// Run:  node tests/ps-ceiling.mjs
//
// The difference alone cannot tell an employer who has not applied the new ceiling from a payslip that is
// simply older than it, so the payslip's own month decides the sentence. Four cases, plus a control that
// proves the sentence is absent when the difference has nothing to do with the ceiling.
import { checkPayslip, statementText, CEILING_CHANGE } from '../payslip.mjs';

let fails = 0;
const check = (name, ok, detail) => {
  if (ok) { console.log(`ok   ${name}`); return; }
  fails += 1;
  console.log(`FAIL ${name}: ${JSON.stringify(detail)}`);
};

// A payslip whose PF is 12 percent of 15,000 = 1,800, with 25,000 entered as the ceiling. The page computes
// 3,000 on that ceiling, so it differs by 1,200 and the payslip has plainly applied the older ceiling.
const atOldCeiling = (month, printedPf = '1,800') => ({
  month,
  currency: '₹',
  gross: '40,000',
  base: '30,000',
  pfRate: '12',
  pfCeiling: '25,000',
  pfRounding: 'nearest',
  epsRate: '8.33',
  epsCap: '2,083',
  esiWages: '',
  esiRate: '0.75',
  esiCeiling: '21,000',
  esiRounding: 'up',
  empPfRate: '12',
  edliRate: '0.5',
  adminRate: '0.5',
  empEsiRate: '3.25',
  others: [],
  printed: { pf: printedPf },
});

// The ceiling change is a fact the page states, so the constant it states is checked here rather than
// assumed: if the notification moves again, this file is where the sentence has to change with it.
check('the constant carries the instrument the page cites', CEILING_CHANGE.instrument === 'S.O. 5109(E) dated 17 September 2026', CEILING_CHANGE.instrument);
check('the constant carries the ceiling that took effect', CEILING_CHANGE.amountPaise === 2500000n, String(CEILING_CHANGE.amountPaise));
check('the constant carries the ceiling it replaced', CEILING_CHANGE.previousPaise === 1500000n, String(CEILING_CHANGE.previousPaise));

const after = checkPayslip(atOldCeiling('2026-11'));
check('a payslip after the change is marked DIFFERS, not MATCH', after.kind === 'differs', after.kind);
check('it names the wage the payslip actually applied the rate to', /wage of ₹15,000/.test(after.ceilingNote || ''), after.ceilingNote);
check('it cites the instrument and its date', /S\.O\. 5109\(E\) dated 17 September 2026/.test(after.ceilingNote || ''), after.ceilingNote);
check('it says the question belongs to payroll rather than calling it an error', /question for payroll/.test(after.ceilingNote || '') && /rather than an arithmetic error/.test(after.ceilingNote || ''), after.ceilingNote);
check('the verdict line carries the note, so the reader meets it without scrolling', (after.verdictText || '').includes(after.ceilingNote || 'x'), after.verdictText && after.verdictText.slice(-160));

const before = checkPayslip(atOldCeiling('2026-06'));
check('a payslip from before the change gets the note too', Boolean(before.ceilingNote), before.ceilingNote);
check('and it says the older ceiling is the one that applied', /older ceiling is the one that applied to it and this is not an error/.test(before.ceilingNote || ''), before.ceilingNote);

const sameMonth = checkPayslip(atOldCeiling('2026-09'));
check('a payslip from the month of the change says to check the days it covers', /check which days the payslip covers/.test(sameMonth.ceilingNote || ''), sameMonth.ceilingNote);

// The control: a difference that is not a ceiling at all must not be dressed as one. 2,345 is not 12 percent
// of any round wage, so the page says nothing about the ceiling and the reader is left with the plain
// difference, which is the honest answer.
const unrelated = checkPayslip(atOldCeiling('2026-11', '2,345'));
check('a difference that is not a ceiling carries no ceiling note', unrelated.ceilingNote === null, unrelated.ceilingNote);
check('and it is still reported as a difference', unrelated.kind === 'differs', unrelated.kind);

const matching = checkPayslip({ ...atOldCeiling('2026-11'), printed: { pf: '3,000' } });
check('a payslip at the new ceiling is a match and carries no note', matching.kind === 'match' && matching.ceilingNote === null, { kind: matching.kind, note: matching.ceilingNote });

const statement = statementText(after, { date: '12 December 2026', url: 'https://aeiouvcode.github.io/micro-tools/payslip-deduction-check.html' });
check('the statement a reader forwards carries the note', statement.includes('S.O. 5109(E)'), statement.slice(-400));


// ---------------------------------------------------------------- the pill and the count
// The body says a ceiling difference is a question for payroll rather than an arithmetic error, and the badge
// above it said DIFFERS with a count of lines. These assert that the headline agrees with the paragraph, and
// that a difference with one cause is not reported as several findings.
{
    const oldCeiling = checkPayslip({
        month: '2026-11', currency: '₹', base: '30000', pfRate: '12', pfCeiling: '25000', pfRounding: 'nearest',
        epsRate: '8.33', epsCap: '2083', esiWages: '', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
        empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25', others: [],
        printed: { pf: '1800', empPf: '1800', total: '1800' },
    });
    check('a difference the ceiling explains is not badged as a finding against the payslip',
        oldCeiling.verdict === 'ASK PAYROLL ABOUT THE CEILING' && oldCeiling.verdictKind === 'ceiling',
        { verdict: oldCeiling.verdict, verdictKind: oldCeiling.verdictKind });
    check('the paragraph and the badge say the same thing about it',
        /a question for payroll, and this is that question rather than an arithmetic error/.test(oldCeiling.verdictText),
        oldCeiling.verdictText.slice(-160));
    check('one cause with several consequences is counted as one difference',
        /one difference with 3 consequences rather than 3 findings/.test(oldCeiling.verdictText)
        && !/3 of the \d+ figures checked do not agree/.test(oldCeiling.verdictText),
        oldCeiling.verdictText.slice(0, 300));

    const plain = checkPayslip({
        month: '2026-11', currency: '₹', base: '30000', pfRate: '12', pfCeiling: '', pfRounding: 'nearest',
        epsRate: '8.33', epsCap: '2083', esiWages: '', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
        empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25', others: [],
        printed: { pf: '3500' },
    });
    check('a difference with nothing explaining it is still DIFFERS, and says how many figures',
        plain.verdict === 'DIFFERS' && plain.verdictKind === 'differs'
        && /The 1 figure checked does not agree/.test(plain.verdictText) && !/1 of the 1/.test(plain.verdictText),
        { verdict: plain.verdict, text: plain.verdictText.slice(0, 200) });
    // The label is a column name - "PF, your share" - and the sentence used to put it after "On" and before "the
    // lines come to", which reads "On PF, your share the lines come to". The label now stands as the subject.
    check('the sentence reads with the column name as its subject',
        /^PF, your share comes to ₹3,600\.00 on the figures entered above/.test(plain.verdictText)
        && !/your share the lines/.test(plain.verdictText),
        plain.verdictText.slice(0, 160));

    // Two differing figures off one base is one consequence, and a single consequence is not "the other 1 figures".
    const pair = checkPayslip({
        month: '2026-11', currency: '₹', base: '30000', pfRate: '12', pfCeiling: '25000', pfRounding: 'nearest',
        epsRate: '8.33', epsCap: '2083', esiWages: '', esiRate: '0.75', esiCeiling: '21000', esiRounding: 'up',
        empPfRate: '12', edliRate: '0.5', adminRate: '0.5', empEsiRate: '3.25', others: [],
        printed: { pf: '1800', empPf: '1800' },
    });
    check('one other consequence is a figure, not "the other 1 figures"',
        /One other figure that does not agree follows from the same cause/.test(pair.verdictText)
        && !/other 1 figure/.test(pair.verdictText),
        pair.verdictText.slice(0, 400));
}

console.log(fails === 0 ? '\nps-ceiling: the ceiling change is named for every part of the population, and not named where it does not apply' : `\nps-ceiling: ${fails} check(s) failed`);
process.exit(fails === 0 ? 0 : 1);
