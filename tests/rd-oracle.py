#!/usr/bin/env python3
"""Oracle for the recurring deposit maturity check.

Written from the stated rule, not ported from the JavaScript: each instalment earns from its own
deposit date to maturity, the balance is compounded at rate/400 for every completed quarter with
the paise rounded at each one, the remaining stub months earn simple interest on that balance, and
tax at source is taken on the total interest at the rate given. Integer paise throughout, every
division rounded half away from zero on the exact fraction.

Run:  python3 tests/rd-oracle.py
"""
import json
import random

SEED = 20261211
CASES = 5000


def round_half_up(numerator: int, denominator: int) -> int:
    if denominator <= 0:
        raise ValueError('denominator must be positive')
    if numerator < 0:
        return -((-2 * numerator + denominator) // (2 * denominator))
    return (2 * numerator + denominator) // (2 * denominator)


def instalment_value(amount_paise: int, rate_micro: int, months: int) -> int:
    quarters, stub = divmod(months, 3)
    balance = amount_paise
    for _ in range(quarters):
        balance = round_half_up(balance * (40000 + rate_micro), 40000)
    if stub:
        balance = round_half_up(balance * (120000 + rate_micro * stub), 120000)
    return balance


def instalment_value_simple(amount_paise: int, rate_micro: int, months: int) -> int:
    return round_half_up(amount_paise * (120000 + rate_micro * months), 120000)


def totals(amount_paise: int, rate_micro: int, instalments: int):
    stated = 0
    simple = 0
    for k in range(1, instalments + 1):
        months = instalments - k + 1
        stated += instalment_value(amount_paise, rate_micro, months)
        simple += instalment_value_simple(amount_paise, rate_micro, months)
    deposited = amount_paise * instalments
    return stated, simple, deposited


def main() -> None:
    rng = random.Random(SEED)
    cases = []
    for _ in range(CASES):
        amount_paise = rng.randrange(50000, 10000001)
        rate_micro = rng.randrange(300, 951)
        instalments = rng.randrange(6, 121)
        tds_pct = rng.choice([0, 10, 20])
        stated, simple, deposited = totals(amount_paise, rate_micro, instalments)
        interest = stated - deposited
        tax = round_half_up(interest * tds_pct, 100)
        maturity = stated - tax
        simple_interest = simple - deposited
        simple_tax = round_half_up(simple_interest * tds_pct, 100)
        simple_maturity = simple - simple_tax
        credited = maturity + rng.choice([0, 0, 0, 0, 1, -1, 100, -100, 2500])
        cases.append({
            'amountPaise': amount_paise,
            'rateMicro': rate_micro,
            'instalments': instalments,
            'tdsPct': tds_pct,
            'creditedPaise': credited,
            'expected': {
                'depositedPaise': deposited,
                'statedPaise': stated,
                'simplePaise': simple,
                'interestPaise': interest,
                'tdsPaise': tax,
                'maturityPaise': maturity,
                'simpleMaturityPaise': simple_maturity,
            },
        })
    print(json.dumps({'seed': SEED, 'count': len(cases), 'cases': cases}))


if __name__ == '__main__':
    main()
