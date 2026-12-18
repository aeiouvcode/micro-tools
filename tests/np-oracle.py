#!/usr/bin/env python3
"""An independent implementation of the notice period recovery, for the crosscheck to disagree with.

Different arithmetic path, same definition: Decimal with ROUND_HALF_UP where the engine uses BigInt, and the cap
applied as a separate step rather than folded into the day count.

Writes JSON lines to stdout.
"""
import json
import random
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40


def case(salary_paise, notice, served, divisor, letter_paise):
    shortfall = notice - served
    excess = -shortfall if shortfall < 0 else 0
    days_recovered = shortfall if shortfall > 0 else 0
    capped_days = notice if days_recovered > notice else days_recovered
    value = (Decimal(salary_paise) * Decimal(capped_days)) / Decimal(divisor)
    recovery = int(value.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    if recovery > 0:
        direction = 'RECOVER'
    elif excess > 0:
        direction = 'EXCESS'
    else:
        direction = 'NOTHING'
    if letter_paise is None:
        verdict = 'UNVERIFIED'
        difference = None
    else:
        difference = recovery - letter_paise
        verdict = 'MATCH' if difference == 0 else 'DIFFERS'
    return {
        'in': {
            'salaryMonthlyPaise': salary_paise,
            'noticeDays': notice,
            'servedDays': served,
            'divisorDays': divisor,
            'letterPaise': letter_paise,
        },
        'out': {
            'shortfallDays': shortfall,
            'excessDays': excess,
            'daysRecovered': capped_days,
            'recoveryPaise': recovery,
            'direction': direction,
            'verdict': verdict,
            'differencePaise': difference,
        },
    }


def main():
    rng = random.Random(20261214)
    lines = []
    lines.append(case(6_000_000, 60, 30, 30, None))
    lines.append(case(6_000_000, 60, 60, 30, None))
    lines.append(case(6_000_000, 60, 75, 30, None))
    lines.append(case(6_000_000, 60, 30, 26, None))
    lines.append(case(6_000_000, 60, 30, 30, 6_000_000))
    lines.append(case(6_000_000, 60, 30, 30, 5_000_000))
    lines.append(case(6_000_000, 60, 0, 30, None))
    for _ in range(5000):
        salary = rng.randrange(500_000, 50_000_001)
        notice = rng.randrange(0, 181)
        served = rng.randrange(0, 181)
        divisor = rng.choice([30, 30, 30, 26, 22, 31])
        letter = None if rng.random() < 0.5 else max(0, rng.randrange(0, 30_000_001))
        lines.append(case(salary, notice, served, divisor, letter))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
