#!/usr/bin/env python3
"""Independent implementation of the deductions reconciliation, for the crosscheck to disagree with."""
import json
import random
from decimal import Decimal


def case(gross, deductions, net):
    total = sum(d[1] for d in deductions)
    implied = gross - total
    gap = net - implied
    scenarios = []
    for label, amount in deductions:
        would = amount - gap
        scenarios.append({'label': label, 'wouldHaveToBePaise': would, 'couldCarry': would >= 0})
    return {
        'in': {'grossPaise': gross, 'deductions': [{'label': l, 'paise': a} for l, a in deductions], 'netPaise': net},
        'out': {
            'totalDeductedPaise': total,
            'impliedNetPaise': implied,
            'gapPaise': gap,
            'reconciles': gap == 0,
            'grossCorrectionPaise': net + total,
            'scenarios': scenarios,
            'couldCarryCount': sum(1 for s in scenarios if s['couldCarry']),
            'couldNotCarryCount': sum(1 for s in scenarios if not s['couldCarry']),
        },
    }


def main():
    rng = random.Random(20261214)
    lines = [
        case(10_000_000, [('PF', 2_000_000), ('PT', 500_000)], 7_500_000),
        case(10_000_000, [('PF', 2_000_000), ('PT', 500_000)], 7_600_000),
        case(10_000_000, [('PF', 2_000_000), ('X', 50_000)], 8_050_000),
        case(10_000_000, [('PF', 2_000_000), ('PT', 500_000)], 7_400_000),
        case(10_000_000, [('Only', 0)], 10_000_000),
    ]
    for _ in range(5000):
        gross = rng.randrange(1_000_000, 100_000_001)
        count = rng.randrange(1, 6)
        deductions = [(f'D{i}', rng.randrange(0, gross // (count + 1))) for i in range(count)]
        total = sum(a for _, a in deductions)
        implied = gross - total
        net = max(0, implied + rng.randrange(-200_000, 200_001)) if rng.random() < 0.6 else implied
        lines.append(case(gross, deductions, net))
    for line in lines:
        print(json.dumps(line))


if __name__ == '__main__':
    main()
