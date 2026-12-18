#!/usr/bin/env python3
"""Independent implementation of the earnings reconciliation, for the crosscheck to disagree with."""
import json
import random


def case(gross, earnings):
    total = sum(a for _, a in earnings)
    gap = gross - total
    scenarios = []
    for label, amount in earnings:
        would = amount + gap
        scenarios.append({'label': label, 'wouldHaveToBePaise': would, 'couldCarry': would >= 0})
    return {
        'in': {'grossPaise': gross, 'earnings': [{'label': l, 'paise': a} for l, a in earnings]},
        'out': {
            'totalEarningsPaise': total,
            'gapPaise': gap,
            'reconciles': gap == 0,
            'grossCorrectionPaise': total,
            'scenarios': scenarios,
            'couldCarryCount': sum(1 for s in scenarios if s['couldCarry']),
            'couldNotCarryCount': sum(1 for s in scenarios if not s['couldCarry']),
        },
    }


def main():
    rng = random.Random(20261214)
    lines = [
        case(10_000_000, [('Basic', 6_000_000), ('HRA', 2_500_000), ('Allowance', 1_500_000)]),
        case(10_200_000, [('Basic', 6_000_000), ('HRA', 2_500_000), ('Allowance', 1_500_000)]),
        case(8_400_000, [('Basic', 6_000_000), ('HRA', 2_500_000), ('Small', 150_000)]),
        case(6_000_000, [('Basic', 6_000_000)]),
    ]
    for _ in range(5000):
        gross = rng.randrange(1_000_000, 100_000_001)
        count = rng.randrange(1, 6)
        earnings = [(f'E{i}', rng.randrange(0, gross // (count - 1) if count > 1 else gross + 1)) for i in range(count)]
        if rng.random() < 0.6:
            total = sum(a for _, a in earnings)
            gross = max(0, total + rng.randrange(-200_000, 200_001))
        lines.append(case(gross, earnings))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
