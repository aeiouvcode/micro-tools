// Credit card interest, from RBI's rule rather than from a bank's brochure.
//
// The rule: Reserve Bank of India (Commercial Banks - Credit Cards and Debit Cards: Issuance and
// Conduct) Directions, 2025, para 23(1) (quote the APR and give the method with examples, show how
// the outstanding was arrived at), para 23(2) (no negative amortisation; unpaid taxes, levies and
// charges shall not be capitalised), para 23(6) and its Explanation (interest only on the
// outstanding adjusted for payments, refunds and reversed transactions as and when credited, from
// the date of transaction, not on the total amount due), para 23(3) (the interest-free period is
// suspended if any balance of the previous bill is outstanding). The 2022 Direction said the same
// at 9(b); this module cites the one in force.
//
// What this module refuses to invent:
//   - the day-count divisor. Issuers differ between APR/365, APR/360 and a monthly rate scaled by
//     days/30. All three are computed and named; the caller decides which to show.
//   - the allocation order of a part payment. RBI says only "as and when credited". Three orders are
//     computed, and where they disagree the caller is told the spread rather than given one number.
//
// Rows: { date: 'YYYY-MM-DD', amount: number, kind: 'purchase' | 'payment' | 'refund' | 'charge' }
// A 'charge' row is interest-bearing only if the issuer capitalises it, which RBI forbids: it is
// excluded from the base and reported separately.

const DAY = 86400000;
const ms = (s) => Date.parse(s + 'T00:00:00Z');
const days = (a, b) => Math.round((ms(b) - ms(a)) / DAY);

export const CONVENTIONS = {
  daily365: { label: 'APR ÷ 365 per day', daily: (apr) => apr / 100 / 365 },
  daily360: { label: 'APR ÷ 360 per day', daily: (apr) => apr / 100 / 360 },
  monthly30: { label: 'monthly rate ÷ 30 per day', daily: (apr) => apr / 1200 / 30 },
};

export const ALLOCATIONS = {
  oldest: 'each payment settles the oldest purchase first',
  largest: 'each payment settles the largest outstanding purchase first',
  prorata: 'each payment reduces every outstanding purchase in proportion',
};

const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
// HALF UP AT THE PAISA, EXACTLY. The page states the rounding mode, and Math.round on a float does not implement it:
// 69.325 is a half-paisa, but its binary representation sits just below the halfway point, so Math.round(69.325 * 100)
// is 6932 where half up is 6933. The oracle found five such lines in 18,324 computations. toPrecision(12) strips the
// binary noise before the rounding, which makes the result the half-up figure the page promises.
// toPrecision(15), NOT 12. The argument to toPrecision is a SIGNIFICANT-DIGIT budget, not a decimal-place budget, so
// twelve digits keeps paise at 69.325 and destroys them at a crore - the fix would have failed exactly on the largest
// loans, which are the ones people check most carefully. A double carries fifteen or sixteen significant digits and the
// binary noise sits beyond that, so fifteen strips the noise that made 69.325 round down while keeping the paise.
export const halfUpPaise = (x) => Math.round(Number((x * 100).toPrecision(15)));

// The tie rule, declared: totals are rounded HALF-UP on the exact value, to the nearest paisa.
//
// It is computed in exact integer paise, never by nudging a float with Number.EPSILON. EPSILON added
// before scaling is about 2e-14 after it, while an accumulated float can sit further below the
// midpoint than that, so a float "half-up" rounds some midpoints down and some up depending on which
// way the error landed. Integer paise have no such ambiguity.
const CONVENTION_DIVISOR = { daily365: 36500n, daily360: 36000n, monthly30: 36000n };
const APR_SCALE = 10000n;

function exactTotalPaise({ apr, start, span, chargeFrom, purchases, credits, convention }) {
  const den = CONVENTION_DIVISOR[convention] * APR_SCALE;
  const aprScaled = BigInt(Math.round(apr * 10000));
  const asPaise = (rows) => rows.map((r) => ({ d: ms(r.date), v: BigInt(Math.round(r.amount * 100)) }));
  const buys = asPaise(purchases);
  const creds = asPaise(credits);
  let num = 0n;
  for (let i = 0; i < span; i += 1) {
    const day = ms(start) + i * DAY;
    if (day < ms(chargeFrom)) continue;
    let bal = 0n;
    for (const b of buys) if (b.d <= day) bal += b.v;
    for (const c of creds) if (c.d <= day) bal -= c.v;
    if (bal > 0n) num += bal * aprScaled;
  }
  // floor((num / den) + 1/2) in integers: floor((2*num + den) / (2*den))
  return Number((2n * num + den) / (2n * den));
}

/**
 * Compute interest per purchase for one convention and one allocation order.
 * Returns { lines, total, baseDays, days } where each line is
 * { date, amount, remaining, interest } and total is the sum of the line interests.
 */
export function computeInterest({ apr, statementDate, rows, convention = 'daily365', allocation = 'oldest',
                                 priorCleared = false, dueDate = null }) {
  if (!(apr > 0)) throw new Error('apr must be greater than zero');
  const purchases = rows
    .filter((r) => r.kind === 'purchase' && r.amount > 0)
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => ms(a.date) - ms(b.date) || a.i - b.i);
  if (purchases.length === 0) {
    return { lines: [], total: 0, totalPaise: 0, adjustmentPaise: 0, adjustment: 0, baseDays: 0, days: 0, convention, allocation };
  }
  const credits = rows
    .filter((r) => (r.kind === 'payment' || r.kind === 'refund') && r.amount > 0)
    .sort((a, b) => ms(a.date) - ms(b.date));

  const start = purchases[0].date;
  const span = days(start, statementDate);
  if (span < 0) throw new Error('statement date is before the first transaction');
  // Interest is charged for each day the balance was held, ending the day before the statement date.
  // If the previous bill was cleared in full, the interest-free period applies: nothing is charged
  // before the payment due date, which is para 23(3) rather than a nicety.
  const chargeFrom = priorCleared ? (dueDate || start) : start;
  const rate = CONVENTIONS[convention].daily(apr);

  const remaining = purchases.map((p) => 0);      // per purchase, as it stands at the start of each day
  const interest = purchases.map(() => 0);
  const seen = purchases.map(() => false);
  let creditIdx = 0;
  let baseDays = 0;

  let creditPool = 0;   // a payment larger than the outstanding is a credit the next purchase consumes
  for (let d = 0; d < span; d += 1) {
    const today = new Date(ms(start) + d * DAY).toISOString().slice(0, 10);
    // credits dated today or earlier are applied first, per "as and when credited"
    while (creditIdx < credits.length && ms(credits[creditIdx].date) <= ms(today)) {
      let left = credits[creditIdx].amount;
      const order = remaining
        .map((amt, k) => ({ k, amt }))
        .filter((x) => x.amt > 0);
      if (allocation === 'largest') order.sort((a, b) => b.amt - a.amt || a.k - b.k);
      else order.sort((a, b) => a.k - b.k);
      let pool = order.reduce((s, x) => s + x.amt, 0);
      for (const { k, amt } of order) {
        if (left <= 0) break;
        const take = allocation === 'prorata'
          ? Math.min(amt, (left * amt) / pool)
          : Math.min(amt, left);
        remaining[k] -= take;
        left -= take;
        pool -= amt;
      }
      if (left > 0.005) creditPool += left;
      creditIdx += 1;
    }
    // purchases made on or before today are outstanding from today, net of any credit standing
    purchases.forEach((p, k) => {
      if (seen[k] || ms(p.date) > ms(today)) return;
      const offset = Math.min(p.amount, creditPool);
      creditPool -= offset;
      remaining[k] += p.amount - offset;
      seen[k] = true;
    });
    if (ms(today) < ms(chargeFrom)) continue;
    for (let k = 0; k < purchases.length; k += 1) {
      if (remaining[k] <= 0) continue;
      interest[k] += remaining[k] * rate;
      baseDays += remaining[k];
    }
  }

  // The total is computed exactly, in integer paise, and rounded once, half-up. The per-purchase
  // figures are display only; when they do not add to the total the difference is returned as
  // `adjustment` so the page can show a rounding row and the reader's arithmetic still works.
  const totalPaise = exactTotalPaise({ apr, start, span, chargeFrom, purchases, credits, convention });
  const lines = purchases.map((p, k) => ({
    date: p.date,
    amount: p.amount,
    remaining: round2(remaining[k]),
    interest: halfUpPaise(interest[k]) / 100,
  }));
  const linePaise = lines.reduce((s, l) => s + halfUpPaise(l.interest), 0);
  const adjustmentPaise = totalPaise - linePaise;
  return {
    lines,
    total: totalPaise / 100,
    totalPaise,
    adjustmentPaise,
    adjustment: adjustmentPaise / 100,
    baseDays: round2(baseDays),
    days: span,
    convention,
    allocation,
  };
}

/**
 * Every convention against every allocation order, so the caller can show what is settled and what
 * is not. `spread` is the widest disagreement between allocation orders for the same convention:
 * a non-zero spread means the answer depends on something the bank has not published.
 */
export function survey({ apr, statementDate, rows, priorCleared = false, dueDate = null }) {
  const out = [];
  for (const convention of Object.keys(CONVENTIONS)) {
    const per = Object.keys(ALLOCATIONS).map((allocation) => ({
      allocation,
      ...computeInterest({ apr, statementDate, rows, convention, allocation, priorCleared, dueDate }),
    }));
    const totals = per.map((p) => p.total);
    out.push({
      convention,
      label: CONVENTIONS[convention].label,
      per,
      total: per[0].total,
      daily: CONVENTIONS[convention].daily(apr),
      low: Math.min(...totals),
      high: Math.max(...totals),
      spread: round2(Math.max(...totals) - Math.min(...totals)),
    });
  }
  return out;
}

/** Rupees in the Indian grouping the rest of the suite uses, to the paisa. */
function rupees(value) {
  const negative = value < 0;
  const [whole, frac] = Math.abs(value).toFixed(2).split('.');
  let grouped = whole;
  if (whole.length > 3) {
    const last3 = whole.slice(-3);
    grouped = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last3;
  }
  return (negative ? '\u2212' : '') + '\u20b9' + grouped + '.' + frac;
}

/**
 * The figures both artefacts are built from, formatted once. The statement and the letter read this and
 * nothing else, so a figure cannot appear in the letter that the statement does not carry: that is the
 * standing tenth prediction, and it is a property of the code rather than a promise in a comment.
 */
export function ccFigures({ readings, apr, statementDate, chargedTotal = null, excluded = 0 }) {
  const two = readings.filter((s) => s.convention !== 'monthly30');
  const a = two[0];
  const b = two[1] || two[0];
  let chosen = a;
  if (chargedTotal !== null) {
    const gapA = Math.abs(a.total - chargedTotal);
    const gapB = Math.abs(b.total - chargedTotal);
    if (gapB <= 1 && gapB < gapA) chosen = b;
  }
  const other = chosen === a ? b : a;
  return {
    date: statementDate,
    apr: Number(apr).toFixed(2),
    chosenLabel: chosen.label,
    computed: rupees(chosen.total),
    otherLabel: other.label,
    other: rupees(other.total),
    charged: chargedTotal === null ? null : rupees(Number(chargedTotal)),
    excluded: rupees(Number(excluded) || 0),
    divisors: '365 or 360',
  };
}

/** The statement: the record of what was computed, on what figures, under which reading. */
export function ccStatementText(ctx) {
  const f = ccFigures(ctx);
  const out = [];
  out.push(`Credit card interest check, statement dated ${f.date}`);
  out.push(`Annual rate: ${f.apr} per cent. Day-count divisors tried: ${f.divisors}.`);
  out.push('');
  out.push(`Reading used: ${f.chosenLabel}: interest ${f.computed}`);
  out.push(`The other reading, ${f.otherLabel}: interest ${f.other}`);
  if (f.charged !== null) out.push(`The statement charged: ${f.charged}`);
  out.push(`Charges entered that are not capitalised: ${f.excluded}`);
  return out.join('\n');
}

/** The letter to the issuer. Same figures, written out, and one question it can answer. */
export function ccMessage(ctx) {
  const f = ccFigures(ctx);
  const out = [];
  out.push(`Subject: the interest charged on my statement dated ${f.date}`);
  out.push('');
  out.push('Hello,');
  out.push('');
  out.push(`I am checking the interest on my credit card statement dated ${f.date}, at an annual rate of ${f.apr} per cent.`);
  out.push('');
  if (f.charged !== null) {
    out.push(`Working the transactions through day by day, the interest comes to ${f.computed} on the ${f.chosenLabel} reading, and ${f.other} on the other. The statement charges ${f.charged}.`);
    out.push('');
    out.push(`Could you confirm whether your terms divide by ${f.divisors} and the order in which a part payment is applied, so I can check the figure against them?`);
  } else {
    out.push(`Working the transactions through day by day, the interest comes to ${f.computed} on the ${f.chosenLabel} reading, and ${f.other} on the other.`);
    out.push('');
    out.push(`Could you tell me the interest the statement charges, whether your terms divide by ${f.divisors} and the order in which a part payment is applied?`);
  }
  out.push('');
  // The letter asks the recipient to confirm the figures, so it gives them the working. One sentence rather
  // than a bare URL after the signature, which would read as a footer. Decided 18 December for the move-out
  // letter (ledger-runs/DECISION-2026-12-18-letter-reference.md) and applied to every page whose letter asks for
  // confirmation: a tool that asks someone to confirm a number and will not show them the number is the same
  // defect on one page or seven. THIS FILE IS THE SOURCE - the page is generated from it by tests/build-*.mjs.
  out.push('');
  out.push(`The working is at https://aeiouvcode.github.io/micro-tools/credit-card-interest-check.html if you want to check any line.`);
  out.push('Thank you,');
  return out.join('\n');
}

/** Charges entered by the reader, which RBI forbids capitalising: reported, never charged. */
export function excludedCharges(rows) {
  return round2(rows.filter((r) => r.kind === 'charge').reduce((s, r) => s + (r.amount || 0), 0));
}
