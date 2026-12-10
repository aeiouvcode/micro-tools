#!/usr/bin/env python3
"""Oracle for the deposit maturity check.

Written from the stated rule, not ported from the JavaScript: quarterly compounding at rate/400
with the balance rounded to the paise each quarter, and tax at source at the given rate on the
total interest. Integer paise throughout, every division rounded half away from zero on the exact
fraction. Prints one JSON object on stdout.

Run:  python3 tests/dm-oracle.py
"""
import json
import random
from fractions import Fraction

SEED = 20261210
CASES = 5000


def round_half_up(numerator: int, denominator: int) -> int:
    if denominator <= 0:
        raise ValueError('denominator must be positive')
    if numerator < 0:
        return -((-2 * numerator + denominator) // (2 * denominator))
    return (2 * numerator + denominator) // (2 * denominator)


def per_quarter(principal_paise: int, rate_micro: int, quarters: int) -> int:
    balance = principal_paise
    for _ in range(quarters):
        balance = round_half_up(balance * (40000 + rate_micro), 40000)
    return balance


def at_maturity(principal_paise: int, rate_micro: int, quarters: int) -> int:
    return round_half_up(principal_paise * (40000 + rate_micro) ** quarters, 40000 ** quarters)


def main() -> None:
    rng = random.Random(SEED)
    cases = []
    for _ in range(CASES):
        principal_paise = rng.randrange(100000, 20000001) * 100
        rate_micro = rng.randrange(300, 951)
        quarters = rng.randrange(1, 41)
        tds_pct = rng.choice([0, 10, 20])
        value = per_quarter(principal_paise, rate_micro, quarters)
        interest = value - principal_paise
        tax = round_half_up(interest * tds_pct, 100)
        maturity = value - tax
        credited = maturity + rng.choice([0, 0, 0, 0, 1, -1, 100, -100, 2500])
        cases.append({
            'principalPaise': principal_paise,
            'rateMicro': rate_micro,
            'quarters': quarters,
            'tdsPct': tds_pct,
            'creditedPaise': credited,
            'expected': {
                'perQuarterPaise': value,
                'atMaturityPaise': at_maturity(principal_paise, rate_micro, quarters),
                'interestPaise': interest,
                'tdsPaise': tax,
                'maturityPaise': maturity,
            },
        })
    print(json.dumps({'seed': SEED, 'count': len(cases), 'cases': cases}))


if __name__ == '__main__':
    main()
