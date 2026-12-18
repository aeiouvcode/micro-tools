#!/usr/bin/env python3
"""An independent implementation of the loan schedule, in exact Fractions.

Written from the definitions in LOAN-SCHEDULE-PRE-REGISTRATION.md, not ported from loan-schedule.mjs:
the engine in the page uses floating point and its own loop; this uses exact rational arithmetic and
builds the year sums a different way, so a shared mistake is unlikely and a rounding rule that differs
shows up as a difference rather than being absorbed.

Writes /tmp/ls-oracle.json: cases with their expected per-year interest, closing balance and final
payment. Run by tests/ls-crosscheck.mjs.
"""
import json, random
from fractions import Fraction as F

def schedule(principal, annual, months, emi):
    r = F(str(annual)) / F(1200)
    P, E = F(str(principal)), F(str(emi))
    bal = P
    years = {}
    rows = []
    for m in range(1, months + 1):
        interest = bal * r
        principal_part = min(bal, E - interest)
        bal = bal - principal_part
        rows.append((m, interest, principal_part))
        y = (m - 1) // 12 + 1
        years[y] = years.get(y, F(0)) + interest
    final_payment = rows[-1][1] + rows[-1][2] if rows else F(0)
    return years, bal, final_payment, sum(i for _, i, _ in rows)

def main():
    rnd = random.Random(20261213)
    cases = []
    # the two worked cases from the pre-registration, plus generated ones
    fixed = [
        (2500000, 8.6, 240, 21854.07),
        (800000, 9.25, 60, 16703.92),
        (2500000, 8.6, 240, 21853.07),   # one rupee lower: must not close
        (100000, 0, 24, 4166.67),        # zero rate
    ]
    for principal, annual, months, emi in fixed:
        cases.append((principal, annual, months, emi))
    while len(cases) < 5000:
        principal = rnd.randint(50_000, 20_000_000)
        annual = round(rnd.uniform(5.0, 16.0), 2)
        months = rnd.choice([12, 24, 36, 60, 84, 120, 180, 240, 300, 360])
        r = F(str(annual)) / F(1200)
        exact = F(principal) * r / (1 - (1 + r) ** (-months)) if r else F(principal) / months
        emi = float(round(exact, 2))
        cases.append((principal, annual, months, emi))

    out = []
    for principal, annual, months, emi in cases:
        years, closing, final_payment, total = schedule(principal, annual, months, emi)
        out.append({
            'principal': principal, 'annual': annual, 'months': months, 'emi': emi,
            'years': {str(y): float(v) for y, v in sorted(years.items())},
            'closing': float(closing),
            'finalPayment': float(final_payment),
            'totalInterest': float(total),
        })
    with open('/tmp/ls-oracle.json', 'w') as handle:
        json.dump(out, handle)
    print(f"ls-oracle: {len(out)} cases written to /tmp/ls-oracle.json")

if __name__ == '__main__':
    main()
