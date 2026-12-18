#!/usr/bin/env python3
"""An independent implementation of leave encashment, for the crosscheck to disagree with.

Different arithmetic path, same definition: Decimal with ROUND_HALF_UP, days kept as Decimal tenths, and the cap applied
before the money is computed.

Writes JSON lines to stdout.
"""
import json
import random
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40


def case(balance_t, encashed_t, salary_paise, divisor, cap_t, letter_paise):
    balance = Decimal(balance_t) / 10
    encashed = Decimal(encashed_t) / 10
    cap = None if cap_t is None else Decimal(cap_t) / 10
    encashable = balance if cap is None else min(balance, cap)
    beyond_cap = Decimal(0) if cap is None or balance <= cap else balance - cap
    over_allowed = encashed - encashable if encashed > encashable else Decimal(0)
    under_allowed = encashable - encashed if encashable > encashed else Decimal(0)
    value = (Decimal(salary_paise) * encashable) / Decimal(divisor)
    encashment = int(value.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    if letter_paise is None:
        verdict = 'UNVERIFIED'
        difference = None
    else:
        difference = encashment - letter_paise
        verdict = 'MATCH' if difference == 0 else 'DIFFERS'
    return {
        'in': {
            'balanceTenths': balance_t,
            'encashedTenths': encashed_t,
            'salaryMonthlyPaise': salary_paise,
            'divisorDays': divisor,
            'capTenths': cap_t,
            'letterPaise': letter_paise,
        },
        'out': {
            'encashableTenths': int(encashable * 10),
            'beyondCapTenths': int(beyond_cap * 10),
            'daysOverAllowedTenths': int(over_allowed * 10),
            'daysUnderAllowedTenths': int(under_allowed * 10),
            'encashmentPaise': encashment,
            'verdict': verdict,
            'differencePaise': difference,
        },
    }


def main():
    rng = random.Random(20261214)
    lines = []
    lines.append(case(200, 200, 5_000_000, 30, None, None))
    lines.append(case(200, 200, 5_000_000, 26, None, None))
    lines.append(case(300, 150, 5_000_000, 30, 150, None))
    lines.append(case(0, 0, 5_000_000, 30, None, None))
    lines.append(case(200, 200, 5_000_000, 30, None, 3_333_333))
    lines.append(case(200, 200, 5_000_000, 30, None, 3_000_000))
    lines.append(case(70, 70, 4_166_667, 30, None, None))
    for _ in range(5000):
        salary = rng.randrange(500_000, 50_000_001)
        balance_t = rng.randrange(0, 401)
        encashed_t = rng.randrange(0, 401)
        divisor = rng.choice([30, 30, 30, 26, 22, 31])
        cap_t = None if rng.random() < 0.6 else rng.randrange(0, 401)
        letter = None if rng.random() < 0.5 else rng.randrange(0, 20_000_001)
        lines.append(case(balance_t, encashed_t, salary, divisor, cap_t, letter))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
