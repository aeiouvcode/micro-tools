#!/usr/bin/env python3
"""An independent implementation of the gratuity line, for the crosscheck to disagree with.

Different arithmetic path, same definition: Decimal with ROUND_HALF_UP where the engine uses BigInt with
(2n + divisor) / (2 × divisor), and months counted by walking the calendar rather than by the (y, m, d) formula.

Writes JSON lines to stdout: one case per line with the figures the engine must reproduce.
"""
import json
import random
from datetime import date
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40


def months_between(a: date, b: date) -> int:
    months = (b.year - a.year) * 12 + (b.month - a.month)
    if b.day < a.day:
        months -= 1
    return months


def case(salary_paise, joined, left, per_year, divisor, letter_paise):
    a = date.fromisoformat(joined)
    b = date.fromisoformat(left)
    months = months_between(a, b)
    years = months // 12
    rem = months % 12
    # The days past the last whole month, counted by adding the months back and subtracting.
    anchor_month = a.month - 1 + months
    anchor = date(a.year + anchor_month // 12, anchor_month % 12 + 1, a.day)
    leftover = (b - anchor).days
    rounds = rem > 6 or (rem == 6 and leftover > 0)
    counted = years + (1 if rounds else 0)
    value = (Decimal(salary_paise) * Decimal(per_year) * Decimal(counted)) / Decimal(divisor)
    computed = int(value.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    if letter_paise is None:
        verdict = 'UNVERIFIED'
        difference = None
    else:
        difference = computed - letter_paise
        verdict = 'MATCH' if difference == 0 else 'DIFFERS'
    return {
        'in': {
            'salaryMonthlyPaise': salary_paise,
            'joinedISO': joined,
            'leftISO': left,
            'daysPerYear': per_year,
            'daysPerMonth': divisor,
            'letterPaise': letter_paise,
        },
        'out': {
            'months': months,
            'years': years,
            'monthsRemainder': rem,
            'daysPastWholeMonths': leftover,
            'roundsUp': rounds,
            'yearsCounted': counted,
            'computedPaise': computed,
            'verdict': verdict,
            'differencePaise': difference,
        },
    }


def main():
    rng = random.Random(20261214)
    lines = []

    # The cases the pre-registration named, so the oracle covers them too and not only the random sweep.
    lines.append(case(6_500_000, '2021-01-01', '2026-01-01', 15, 26, None))
    lines.append(case(6_500_000, '2021-01-01', '2025-12-01', 15, 26, None))
    lines.append(case(6_500_000, '2021-01-01', '2025-06-01', 15, 26, None))
    lines.append(case(6_500_000, '2021-01-01', '2026-01-01', 15, 26, 18_750_000))
    lines.append(case(6_500_000, '2021-01-01', '2026-01-01', 15, 26, 15_000_000))
    lines.append(case(3_333_333, '2018-03-15', '2025-09-14', 15, 26, None))

    for _ in range(5000):
        salary = rng.randrange(1_000_000, 50_000_001)          # 10,000 to 5,00,000 a month, in paise
        start_year = rng.randrange(1995, 2024)
        start_month = rng.randrange(1, 13)
        start_day = rng.randrange(1, 29)
        months_worked = rng.randrange(0, 40 * 12)
        # Walk forward by whole months from the start date, keeping the day.
        total = start_month - 1 + months_worked
        end_year = start_year + total // 12
        end_month = total % 12 + 1
        end_day = start_day
        joined = date(start_year, start_month, start_day).isoformat()
        left = date(end_year, end_month, end_day).isoformat()
        per_year = rng.choice([15, 15, 15, 30, 15])
        divisor = rng.choice([26, 26, 26, 30, 22])
        if rng.random() < 0.5:
            letter = None
        else:
            # A letter figure near the computed one, so MATCH and small DIFFERS both occur.
            approx = (salary * per_year * max(0, months_worked // 12)) // divisor
            letter = max(0, approx + rng.randrange(-5000, 5001))
        lines.append(case(salary, joined, left, per_year, divisor, letter))

    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
