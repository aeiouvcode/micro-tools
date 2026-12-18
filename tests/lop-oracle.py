#!/usr/bin/env python3
"""An independent implementation of the leave-without-pay deduction, for the crosscheck to disagree with.

Decimal with ROUND_HALF_UP where the engine uses BigInt; days kept as Decimal tenths.
"""
import json
import random
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40


def case(salary_paise, lop_t, divisor, payslip_paise):
    days = Decimal(lop_t) / 10
    value = (Decimal(salary_paise) * days) / Decimal(divisor)
    deduction = int(value.quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    pay_after = salary_paise - deduction
    if payslip_paise is None:
        verdict = 'UNVERIFIED'
        difference = None
    else:
        difference = deduction - payslip_paise
        verdict = 'MATCH' if difference == 0 else 'DIFFERS'
    return {
        'in': {
            'salaryMonthlyPaise': salary_paise,
            'lopTenths': lop_t,
            'divisorDays': divisor,
            'payslipPaise': payslip_paise,
        },
        'out': {
            'deductionPaise': deduction,
            'payAfterPaise': pay_after,
            'verdict': verdict,
            'differencePaise': difference,
        },
    }


def main():
    rng = random.Random(20261214)
    lines = [
        case(6_000_000, 30, 30, None),
        case(6_000_000, 30, 31, None),
        case(6_000_000, 30, 30, 600_000),
        case(6_000_000, 30, 30, 550_000),
        case(6_000_000, 0, 30, None),
        case(6_000_000, 5, 30, None),
        case(4_166_667, 10, 26, None),
    ]
    for _ in range(5000):
        salary = rng.randrange(500_000, 50_000_001)
        divisor = rng.choice([30, 30, 30, 26, 22, 31])
        lop_t = rng.randrange(0, divisor * 10 + 1)
        payslip = None if rng.random() < 0.5 else rng.randrange(0, 30_000_001)
        lines.append(case(salary, lop_t, divisor, payslip))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
