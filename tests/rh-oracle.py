#!/usr/bin/env python3
"""An independent implementation of the HRA exemption limbs, for the crosscheck to disagree with.

Independence here means a different arithmetic path, not a different definition: Decimal with an explicit
ROUND_HALF_UP quantize, where the engine uses BigInt with (2m + 10000) / 20000. Same definition of the three
limbs and the least of them; a different way of arriving at it, so a defect in one is unlikely to be a defect
in both.

Reads nothing, writes JSON lines to stdout: one case per line with the figures the engine must reproduce.
"""
import json
import random
from decimal import Decimal, ROUND_HALF_UP, getcontext

getcontext().prec = 40

PAISE = Decimal('0.01')


def round_paise(value: Decimal) -> int:
    """Rupees to integer paise, half away from zero, via Decimal rather than integer division."""
    return int((value * 100).quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def percent_of(paise: int, percent_hundredths: int) -> int:
    """paise × percent/100, rounded half away from zero, computed in Decimal."""
    value = (Decimal(paise) * Decimal(percent_hundredths)) / Decimal(10000)
    return int(value.quantize(Decimal('1'), rounding=ROUND_HALF_UP))


def case(basic_m, hra_m, rent_m, months, floor_pct_h, cap_pct_h, receipts):
    basic = basic_m * months
    hra = hra_m * months
    rent = rent_m * months
    floor = percent_of(basic, floor_pct_h)
    rent_less_floor = max(0, rent - floor)
    cap = percent_of(basic, cap_pct_h)
    values = {'hra': hra, 'rentLessFloor': rent_less_floor, 'cap': cap}
    exemption = min(values.values())
    limiting = [k for k in ('hra', 'rentLessFloor', 'cap') if values[k] == exemption]
    receipts_total = sum(receipts)
    shortfall = rent - receipts_total if rent > receipts_total else 0
    return {
        'in': {
            'basicMonthlyPaise': basic_m,
            'hraMonthlyPaise': hra_m,
            'rentMonthlyPaise': rent_m,
            'months': months,
            'floorPercentHundredths': floor_pct_h,
            'capPercentHundredths': cap_pct_h,
            'receiptsPaise': receipts,
        },
        'out': {
            'basicAnnual': basic,
            'hraAnnual': hra,
            'rentAnnual': rent,
            'floorDeduction': floor,
            'rentLessFloor': rent_less_floor,
            'cap': cap,
            'exemption': exemption,
            'limiting': limiting,
            'receiptsTotal': receipts_total,
            'receiptsShortfall': shortfall,
        },
    }


def main():
    rng = random.Random(20261214)
    lines = []

    # Cases whose inputs the pre-registration named, so the oracle covers them too and not only the random sweep.
    lines.append(case(5_000_000, 2_000_000, 1_800_000, 12, 1000, 5000, [1_500_000] * 12))
    lines.append(case(5_000_000, 2_000_000, 1_800_000, 12, 1000, 4000, [1_500_000] * 12))
    lines.append(case(5_000_000, 2_000_000, 1_200_000, 12, 1000, 5000, [1_200_000] * 12))
    lines.append(case(5_000_000, 800_000, 1_800_000, 12, 1000, 5000, [1_500_000] * 12))
    lines.append(case(5_000_000, 2_000_000, 600_000, 12, 1000, 5000, [600_000] * 12))
    lines.append(case(5_000_000, 2_000_000, 500_000, 12, 1000, 5000, [500_000] * 12))
    lines.append(case(5_000_000, 2_000_000, 1_800_000, 12, 1000, 5000, [1_500_000] * 12))
    lines.append(case(5_000_000, 1_800_000, 1_800_000, 12, 1000, 5000, [1_800_000] * 12))

    for _ in range(5000):
        basic_m = rng.randrange(500_000, 50_000_001)          # 5,000 to 5,00,000 a month, in paise
        hra_m = rng.randrange(0, int(basic_m * 0.6))
        rent_m = rng.randrange(0, int(basic_m * 0.9))
        months = rng.randrange(1, 13)
        floor_pct = rng.choice([1000, 1000, 1000, 0, 500, 1250])
        cap_pct = rng.choice([5000, 4000, 5000, 4000, 4500])
        n_receipts = rng.randrange(0, months + 1)
        receipts = [rng.randrange(0, rent_m + 1) for _ in range(n_receipts)]
        lines.append(case(basic_m, hra_m, rent_m, months, floor_pct, cap_pct, receipts))

    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
