#!/usr/bin/env python3
"""An independent oracle for the hospital bill engine, written from the definitions in integer paise.

Deliberately not a port of hospital.mjs: quantities are integers in thousandths, rates in paise, and every
rounding is written out as a fraction rounded half away from zero, which is the rule the page declares.

Writes /tmp/hb-cases.json: a list of {input, expect}.
"""
import json, random
from fractions import Fraction

random.seed(20261212)

def dec(minor, places):
    """An integer count of 10^-places units as a decimal string, which is how a bill states it."""
    sign = '-' if minor < 0 else ''
    magnitude = -minor if minor < 0 else minor
    return f'{sign}{magnitude // 10**places}.{magnitude % 10**places:0{places}d}'


def half_up(numerator, denominator):
    """Round numerator/denominator half away from zero, in integers."""
    if denominator <= 0:
        raise ValueError('denominator must be positive')
    negative = numerator < 0
    magnitude = -numerator if negative else numerator
    rounded = (2 * magnitude + denominator) // (2 * denominator)
    return -rounded if negative else rounded

cases = []
for _ in range(5000):
    lines = []
    for _ in range(random.randint(1, 6)):
        qty = random.randint(1, 20000)            # thousandths: 0.001 to 20
        rate = random.randint(0, 5000000)         # paise: up to 50,000.00
        lines.append({'description': 'charge', 'quantity': qty, 'rate': rate, 'taxable': random.random() < 0.5})
    tax_hundredths = random.choice([0, 25, 500, 1200, 1800])   # 0%, 0.25%, 5%, 12%, 18%
    base = random.choice(['subtotal', 'taxable'])
    discount = random.choice([0, 0, 0, random.randint(0, 200000)])
    paid = random.choice([0, 0, random.randint(0, 1000000)])

    totals = [half_up(q['quantity'] * q['rate'], 1000) for q in lines]
    subtotal = sum(totals)
    taxable = sum(t for t, q in zip(totals, lines) if q['taxable'])
    tax_base = taxable if base == 'taxable' else subtotal
    tax = half_up(tax_base * tax_hundredths, 10000)
    if discount > subtotal:
        discount = subtotal
    net = subtotal + tax - discount - paid
    # A bill's total is never negative, and the page refuses a negative one, so the oracle never generates
    # one: an oracle that emits an invalid input measures the validator, not the arithmetic.
    printed = max(0, net + random.choice([0, 0, 0, 100, -100, 5000, -5000]))

    cases.append({
        'input': {
            'currency': '₹',
            'lines': [{'description': q['description'], 'quantity': dec(q['quantity'], 3),
                       'rate': dec(q['rate'], 2), 'taxable': q['taxable']} for q in lines],
            'taxPct': dec(tax_hundredths, 2),
            'taxBase': base,
            'discount': dec(discount, 2),
            'paid': dec(paid, 2),
            'printed': dec(printed, 2),
        },
        'expect': {
            'lineTotals': totals,
            'subtotal': subtotal,
            'tax': tax,
            'net': net,
            'printed': printed,
            'difference': printed - net,
            'verdict': 'match' if abs(printed - net) <= 100 else 'differs',
        },
    })

json.dump(cases, open('/tmp/hb-cases.json', 'w'))
print(f'hb-oracle: wrote {len(cases)} cases to /tmp/hb-cases.json')
