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
    interest: Math.round(interest[k] * 100) / 100,
  }));
  const linePaise = lines.reduce((s, l) => s + Math.round(l.interest * 100), 0);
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

/** Charges entered by the reader, which RBI forbids capitalising: reported, never charged. */
export function excludedCharges(rows) {
  return round2(rows.filter((r) => r.kind === 'charge').reduce((s, r) => s + (r.amount || 0), 0));
}
