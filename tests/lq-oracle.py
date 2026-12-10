#!/usr/bin/env python3
"""The oracle for the loan payoff quote check.

Written from the stated rule, not ported from the JavaScript: monthly rests, monthly rate =
annual/12, the EMI rounded to the paise, each month's interest rounded to the paise, and the
balance carried exactly from those rounded figures. Every amount is an integer number of paise
and every division is rounded half up on the exact fraction, so the answer is the same on any
machine. Prints one JSON object on stdout.

Run:  python3 tests/lq-oracle.py
"""
import json
import random
from fractions import Fraction

SEED = 20261210
CASES = 5000


def round_half_up(numerator: int, denominator: int) -> int:
    """Round a non-negative-or-negative integer ratio half away from zero, on exact integers."""
    if denominator <= 0:
        raise ValueError('denominator must be positive')
    if numerator < 0:
        return -((-2 * numerator + denominator) // (2 * denominator))
    return (2 * numerator + denominator) // (2 * denominator)


def round_fraction(value: Fraction) -> int:
    return round_half_up(value.numerator, value.denominator)


def emi_paise_exact(principal_paise: int, rate_micro: int, term_months: int) -> int:
    """EMI in paise, exactly: P x r / (1 - (1 + r)^-n), r = annual/12 as a fraction."""
    r = Fraction(rate_micro, 120000)
    growth = (1 + r) ** (-term_months)
    return round_fraction(Fraction(principal_paise) * r / (1 - growth))


def schedule(principal_paise: int, rate_micro: int, emis_paid: int, emi: int):
    balance = principal_paise
    for _ in range(emis_paid):
        interest = round_half_up(balance * rate_micro, 12000000)
        balance -= emi - interest
    return balance


def main() -> None:
    rng = random.Random(SEED)
    cases = []
    for _ in range(CASES):
        principal_paise = rng.randrange(100000, 20000001) * 100
        rate_micro = rng.randrange(600, 1501)
        term = rng.randrange(12, 361)
        emis_paid = rng.randrange(1, term)
        days = rng.randrange(1, 41)
        charge_lines = [rng.randrange(0, 5000001) for _ in range(rng.randrange(0, 4))]
        gst_pct = rng.choice([0, 5, 18])
        basis = rng.choice(['daily', 'monthly'])

        emi_exact = emi_paise_exact(principal_paise, rate_micro, term)
        balance = schedule(principal_paise, rate_micro, emis_paid, emi_exact)
        monthly = None if days > 31 else round_half_up(balance * rate_micro, 12000000)
        daily = round_half_up(balance * rate_micro * days, 365000000)
        chosen = monthly if basis == 'monthly' else daily

        charges_exact = sum(charge_lines)
        quoted_charges = charges_exact + rng.choice([0, 0, 0, 0, 100, -100, 2500])
        gst_exact = round_half_up(quoted_charges * gst_pct, 100)

        quoted_outstanding = balance + rng.choice([0, 0, 0, 0, 1, -1, 100, -100])
        quoted_interest = (chosen if chosen is not None else daily) + rng.choice([0, 0, 0, 1, -1, 101])
        quoted_gst = gst_exact + rng.choice([0, 0, 0, 0, 1, -1])
        quoted_total = quoted_outstanding + quoted_interest + quoted_charges + quoted_gst

        cases.append({
            'principalPaise': principal_paise,
            'rateMicro': rate_micro,
            'termMonths': term,
            'emisPaid': emis_paid,
            'days': days,
            'basis': basis,
            'gstPct': gst_pct,
            'chargeLinesPaise': charge_lines,
            'emiExactPaise': emi_exact,
            'emiExactFloatPaise': float(Fraction(principal_paise) * Fraction(rate_micro, 120000)
                                        / (1 - (1 + Fraction(rate_micro, 120000)) ** (-term))),
            'quoted': {
                'outstandingPaise': quoted_outstanding,
                'interestPaise': quoted_interest,
                'chargesPaise': quoted_charges,
                'gstPaise': quoted_gst,
                'totalPaise': quoted_total,
            },
            'expected': {
                'balancePaise': balance,
                'monthlyPaise': monthly,
                'dailyPaise': daily,
                'chosenPaise': chosen,
                'gstPaise': gst_exact,
                'chargesSumPaise': charges_exact,
                'totalPaise': None if chosen is None else balance + chosen + quoted_charges + gst_exact,
            },
        })

    print(json.dumps({'seed': SEED, 'count': len(cases), 'cases': cases}))


if __name__ == '__main__':
    main()
