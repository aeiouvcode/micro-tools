// The professional tax table, checked against the schedule it was read from rather than against itself.
//
// Run:  node tests/pt-state.mjs
//
// The cases are the boundary of every band in reads/pt-maharashtra-2026-12-17.json, plus the two things a plausible
// table would get wrong: the February instalment (Rs 300, not Rs 200) and the women's exemption at Rs 25,000 where
// the men's stops at Rs 7,500. The refusal cases matter as much: a state with no read schedule must refuse by name.
import { professionalTax, STATES } from '../professional-tax.mjs';

let failures = 0;
const check = (name, ok, detail) => {
  if (!ok) { failures += 1; console.log(`FAIL  ${name}  ${JSON.stringify(detail)}`); }
  else console.log(`pass  ${name}`);
};
const rupees = (paise) => Number(paise) / 100;

const cases = [
  { name: 'men, at the exemption limit', category: 'men', salary: 7500, perMonth: 0, february: 0, annual: 0 },
  { name: 'men, a rupee above it', category: 'men', salary: 7501, perMonth: 175, february: 175, annual: 2100 },
  { name: 'men, at the top of the middle band', category: 'men', salary: 10000, perMonth: 175, february: 175, annual: 2100 },
  { name: 'men, a rupee into the top band', category: 'men', salary: 10001, perMonth: 200, february: 300, annual: 2500 },
  { name: 'men, far into the top band', category: 'men', salary: 250000, perMonth: 200, february: 300, annual: 2500 },
  { name: 'women, at their exemption limit', category: 'women', salary: 25000, perMonth: 0, february: 0, annual: 0 },
  { name: 'women, a rupee above it', category: 'women', salary: 25001, perMonth: 200, february: 300, annual: 2500 },
];

for (const c of cases) {
  const r = professionalTax({ state: 'MH', category: c.category, monthlySalary: String(c.salary) });
  check(`${c.name}: monthly ${c.perMonth}`, rupees(r.perMonth) === c.perMonth, { got: rupees(r.perMonth) });
  check(`${c.name}: February ${c.february}`, rupees(r.february) === c.february, { got: rupees(r.february) });
  check(`${c.name}: annual ${c.annual}`, rupees(r.annual) === c.annual, { got: rupees(r.annual) });
}

// The identity that a tool dividing the annual figure by twelve would break.
const top = professionalTax({ state: 'MH', category: 'men', monthlySalary: '10001' });
check('the top band is 200 for eleven months plus 300 in February', Number(top.perMonth) * 11 + Number(top.february) === Number(top.annual), { perMonth: String(top.perMonth), february: String(top.february), annual: String(top.annual) });
check('the top band is not the annual figure divided by twelve', Number(top.perMonth) * 12 !== Number(top.annual), { perMonth: String(top.perMonth), annual: String(top.annual) });

// Refusals: by name, and for the right reason.
const karnataka = professionalTax({ state: 'Karnataka', category: 'men', monthlySalary: '30000' });
check('a state with no read schedule is refused, and the refusal names it', karnataka.refused === true && /Karnataka/.test(karnataka.reason), { reason: karnataka.reason });
const noState = professionalTax({ category: 'men', monthlySalary: '30000' });
check('no state chosen is refused with a reason', noState.refused === true && /Choose a state/.test(noState.reason), { reason: noState.reason });
const noCategory = professionalTax({ state: 'MH', monthlySalary: '30000' });
check('no category chosen is refused, and says why the question is asked', noCategory.refused === true && /differs by category/.test(noCategory.reason), { reason: noCategory.reason });
const badSalary = professionalTax({ state: 'MH', category: 'men', monthlySalary: 'abc' });
check('a salary that is not an amount is refused', badSalary.refused === true && /amount/.test(badSalary.reason), { reason: badSalary.reason });

// The module must not carry a schedule without saying where it came from and when it was read.
for (const [code, s] of Object.entries(STATES)) {
  check(`${code} carries its source, read date and read file`, Boolean(s.source && s.readOn && s.readFile), { code });
}

console.log(`\npt-state: ${cases.length * 3 + 5 + Object.keys(STATES).length} checks, ${failures} failing`);
process.exit(failures ? 1 : 0);
