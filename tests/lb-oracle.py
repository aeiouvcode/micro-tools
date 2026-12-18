#!/usr/bin/env python3
"""Independent implementation of the leave balance reconciliation, for the crosscheck to disagree with."""
import json
import random
from decimal import Decimal


def case(opening_t, credited_t, taken_t, closing_t):
    opening = Decimal(opening_t) / 10
    credited = Decimal(credited_t) / 10
    taken = Decimal(taken_t) / 10
    closing = Decimal(closing_t) / 10
    implied = opening + credited - taken
    gap = closing - implied
    corrections = {
        'opening': closing - credited + taken,
        'credited': closing - opening + taken,
        'taken': opening + credited - closing,
        'closing': implied,
    }
    tenths = lambda d: int((d * 10).to_integral_value())
    return {
        'in': {'openingTenths': opening_t, 'creditedTenths': credited_t, 'takenTenths': taken_t, 'closingTenths': closing_t},
        'out': {
            'impliedClosingTenths': tenths(implied),
            'gapTenths': tenths(gap),
            'reconciles': implied == closing,
            'corrections': {k: tenths(v) for k, v in corrections.items()},
        },
    }


def main():
    rng = random.Random(20261214)
    lines = [
        case(120, 15, 40, 95),
        case(120, 15, 40, 105),
        case(5, 5, 0, 10),
        case(0, 0, 20, 10),
        case(120, 0, 0, 120),
    ]
    for _ in range(5000):
        opening = rng.randrange(0, 400)
        credited = rng.randrange(0, 100)
        taken = rng.randrange(0, 400)
        # A closing near the implied one half the time, so both reconciled and unreconciled cases occur.
        implied = opening + credited - taken
        closing = max(0, implied + rng.randrange(-50, 51)) if rng.random() < 0.5 else implied
        lines.append(case(opening, credited, taken, closing))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
