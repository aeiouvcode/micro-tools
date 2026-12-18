#!/usr/bin/env python3
"""Independent implementation of part-month pay, for the crosscheck to disagree with. Decimal, ROUND_HALF_UP."""
import json
import random
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40


def case(salary_paise, days_paid, month_days, divisor, payslip_paise):
    pay = int(((Decimal(salary_paise) * Decimal(days_paid)) / Decimal(divisor)).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    calendar = int(((Decimal(salary_paise) * Decimal(days_paid)) / Decimal(month_days)).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
    if payslip_paise is None:
        verdict, difference, cal_match = 'UNVERIFIED', None, None
    else:
        difference = pay - payslip_paise
        verdict = 'MATCH' if difference == 0 else 'DIFFERS'
        cal_match = calendar == payslip_paise
    return {
        'in': {'salaryMonthlyPaise': salary_paise, 'daysPaid': days_paid, 'monthDays': month_days, 'divisorDays': divisor, 'payslipPaise': payslip_paise},
        'out': {'payPaise': pay, 'calendarPaise': calendar, 'readingsAgree': pay == calendar, 'verdict': verdict, 'differencePaise': difference, 'calendarMatchesPayslip': cal_match},
    }


def main():
    rng = random.Random(20261214)
    lines = [
        case(6_000_000, 18, 30, 30, None),
        case(6_000_000, 18, 31, 30, None),
        case(6_000_000, 18, 31, 31, None),
        case(6_000_000, 18, 30, 30, 3_600_000),
        case(6_000_000, 18, 30, 30, 3_500_000),
        case(6_000_000, 0, 30, 30, None),
        case(4_166_667, 7, 30, 26, None),
    ]
    for _ in range(5000):
        salary = rng.randrange(500_000, 50_000_001)
        month = rng.choice([28, 29, 30, 30, 30, 31, 31])
        days = rng.randrange(0, month + 1)
        divisor = rng.choice([30, 30, 30, 26, 22, month])
        letter = None if rng.random() < 0.5 else rng.randrange(0, 50_000_001)
        lines.append(case(salary, days, month, divisor, letter))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
