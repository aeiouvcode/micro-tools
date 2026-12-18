#!/usr/bin/env python3
"""Independent implementation of notice pay owed, for the crosscheck to disagree with. Decimal, ROUND_HALF_UP."""
import json
import random
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40


def case(salary_paise, notice, served_t, divisor, letter_paise):
    owed_t = max(0, notice * 10 - served_t)
    excess_t = max(0, served_t - notice * 10)
    days = Decimal(owed_t) / 10
    value = (Decimal(salary_paise) * days) / Decimal(divisor)
    payout = int(value.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    if payout > 0:
        direction = 'OWED'
    elif excess_t > 0:
        direction = 'SERVED_MORE'
    else:
        direction = 'NOTHING'
    if letter_paise is None:
        verdict, difference = 'UNVERIFIED', None
    else:
        difference = payout - letter_paise
        verdict = 'MATCH' if difference == 0 else 'DIFFERS'
    return {
        'in': {'salaryMonthlyPaise': salary_paise, 'noticeDays': notice, 'servedTenths': served_t, 'divisorDays': divisor, 'letterPaise': letter_paise},
        'out': {'owedTenths': owed_t, 'excessTenths': excess_t, 'payoutPaise': payout, 'direction': direction, 'verdict': verdict, 'differencePaise': difference},
    }


def main():
    rng = random.Random(20261214)
    lines = [
        case(6_000_000, 60, 300, 30, None),
        case(6_000_000, 60, 300, 26, None),
        case(6_000_000, 60, 600, 30, None),
        case(6_000_000, 60, 750, 30, None),
        case(6_000_000, 60, 300, 30, 6_000_000),
        case(6_000_000, 60, 300, 30, 5_500_000),
        case(6_000_000, 60, 305, 30, None),
    ]
    for _ in range(5000):
        salary = rng.randrange(500_000, 50_000_001)
        notice = rng.randrange(0, 181)
        served_t = rng.randrange(0, 1810)
        divisor = rng.choice([30, 30, 30, 26, 22, 31])
        letter = None if rng.random() < 0.5 else rng.randrange(0, 30_000_001)
        lines.append(case(salary, notice, served_t, divisor, letter))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
