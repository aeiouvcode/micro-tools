// Professional tax, per state, only where a schedule has been read off the state's own published rate schedule.
//
// The rule this module exists to enforce: a state with a sourced schedule computes, and every other state refuses
// BY NAME. A blanket disclaimer would make the page useless in the states where it could be right; a guessed rate
// would make it wrong in the states where it cannot be. The refusal names the state so a reader knows the answer is
// about their state rather than about the page.
//
// Maharashtra is the first state, read on 17 December 2026 off the Profession Tax rate schedule on mahagst.gov.in
// (Schedule I, Entry 1, 1/4/2023 onwards) and stored with its method in reads/pt-maharashtra-2026-12-17.json.
// Two things in that schedule a plausible table would have got wrong, and both are carried here:
//   - the February instalment is Rs 300 where every other month is Rs 200, so a monthly figure is NOT the annual
//     figure divided by twelve;
//   - the women's exemption runs to Rs 25,000 a month where the men's stops at Rs 7,500, so the category is an
//     input rather than an assumption.
import { formatMoney } from './money.mjs';

// A band carries the monthly charge and, where the schedule states an annual figure instead of twelve equal
// instalments, the annual figure and the February instalment with it. That is what stops the top band being
// silently computed as 200 x 12 = 2,400 when the schedule charges 2,500.
const band = (from, to, perMonth, extra) => Object.assign({ from, to, perMonth }, extra || {});

export const STATES = {
  MH: {
    name: 'Maharashtra',
    source: 'mahagst.gov.in, Rate Schedules under the Professions Tax Act, 1975 (Schedule I, Entry 1, 1/4/2023 onwards)',
    readOn: '2026-12-17',
    readFile: 'reads/pt-maharashtra-2026-12-17.json',
    annualCap: 250000,          // Rs 2,500 in paise
    februaryExtra: 10000,       // February carries Rs 300, every other month Rs 200
    schedules: {
      men: [band(0, 750000, 0), band(750001, 1000000, 17500), band(1000001, null, 20000, { annual: 250000, february: 30000 })],
      women: [band(0, 2500000, 0), band(2500001, null, 20000, { annual: 250000, february: 30000 })],
    },
  },
};

const ptToPaise = (rupees) => {
  const s = String(rupees).trim().replace(/[,₹\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  return BigInt(whole) * 100n + BigInt((frac + '00').slice(0, 2));
};

// The tax for one month at a given monthly salary, from the state's own bands, in paise.
export function monthlyTax(stateCode, category, monthlySalaryPaise) {
  const state = STATES[stateCode];
  if (!state) return null;
  const bands = state.schedules[category];
  if (!bands) return null;
  for (const b of bands) {
    if (monthlySalaryPaise >= BigInt(b.from) && (b.to === null || monthlySalaryPaise <= BigInt(b.to))) return BigInt(b.perMonth);
  }
  return 0n;
}

export function professionalTax(input) {
  const code = String(input.state || '').trim().toUpperCase();
  const state = STATES[code];
  if (!state) {
    const named = String(input.state || '').trim();
    return {
      refused: true,
      reason: named
        ? 'This page cannot check professional tax for ' + named + '. It has a read schedule for ' + Object.values(STATES).map((s) => s.name).join(', ') + ' only, and it will not guess a rate for a state it has not read.'
        : 'Choose a state. This page can only check a state whose schedule it has read, and it will not guess a rate for one it has not.',
    };
  }
  const category = String(input.category || '').trim();
  if (!state.schedules[category]) {
    return { refused: true, reason: 'The schedule for ' + state.name + ' sets different limits by category, so this page needs to know which one applies. It asks because the exemption limit differs by category in the schedule, not to collect anything.' };
  }
  const monthly = ptToPaise(input.monthlySalary);
  if (monthly === null) return { refused: true, reason: 'Give the monthly salary as an amount, with up to two decimal places.' };
  if (monthly <= 0n) return { refused: true, reason: 'A monthly salary of zero has no professional tax.' };

  const perMonth = monthlyTax(code, category, monthly);
  const bands = state.schedules[category];
  const hit = bands.find((b) => monthly >= BigInt(b.from) && (b.to === null || monthly <= BigInt(b.to))) || bands[bands.length - 1];
  // The band that states an annual figure is charged as its instalments, not as twelve of the monthly one.
  const annual = hit.annual ? BigInt(hit.annual) : perMonth * 12n;
  const february = hit.february ? BigInt(hit.february) : perMonth;
  return {
    refused: false, state: state.name, code, category, perMonth, february, annual,
    instalments: 'Rs 200 a month except February, which carries Rs 300',
  };
}

export { ptToPaise, formatMoney };
