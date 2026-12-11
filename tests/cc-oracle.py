#!/usr/bin/env python3
"""A second implementation of credit card interest, in exact fractions.

Written from the definitions rather than ported from cc-interest.mjs:

  * a purchase is outstanding from the day it is dated up to, but not including, the statement date;
  * a payment or refund reduces the outstanding from the day it is credited;
  * the day's interest is the balance outstanding through that day times the daily rate;
  * the daily rate is the APR divided by the year length, or the monthly rate divided by 30.

The total is computed from the aggregate balance alone, which is the one number that cannot depend on
the allocation order. Per-line attribution is computed separately, by applying each payment to the
lines in the order named, so the two numbers can be compared with the engine's.

Writes cases and their expected values to /tmp/cc-cases.json (or the path given as argv[1]).
"""
import json, random, sys
from datetime import date, timedelta
from fractions import Fraction as F

YEAR = {'daily365': F(365), 'daily360': F(360), 'monthly30': None}

def parse(s):
    y, m, d = (int(x) for x in s.split('-'))
    return date(y, m, d)

def day_list(a, b):
    d = parse(a)
    end = parse(b)
    out = []
    while d < end:
        out.append(d)
        d += timedelta(days=1)
    return out

def rate_for(apr, convention):
    if convention == 'monthly30':
        return F(apr, 100) / 12 / 30
    return F(apr, 100) / YEAR[convention]

def total_interest(apr, statement, rows, convention):
    """Aggregate method: no allocation order involved, so this is the number that must not move."""
    days = day_list(min(r['date'] for r in rows if r['kind'] == 'purchase'), statement)
    rate = rate_for(apr, convention)
    total = F(0)
    for d in days:
        bal = F(0)
        for r in rows:
            if r['kind'] == 'purchase' and parse(r['date']) <= d:
                bal += F(r['amount']).limit_denominator(100)
            elif r['kind'] in ('payment', 'refund') and parse(r['date']) <= d:
                bal -= F(r['amount']).limit_denominator(100)
        if bal < 0:
            bal = F(0)
        total += bal * rate
    return total

def per_line(apr, statement, rows, convention, allocation):
    """Attribution method: the same arithmetic, with each payment applied to named lines."""
    rate = rate_for(apr, convention)
    purchases = sorted([r for r in rows if r['kind'] == 'purchase'], key=lambda r: r['date'])
    credits = sorted([r for r in rows if r['kind'] in ('payment', 'refund')], key=lambda r: r['date'])
    remaining = [F(0)] * len(purchases)
    credit = F(0)   # a payment larger than the outstanding offsets the next purchase
    seen = [False] * len(purchases)
    interest = [F(0)] * len(purchases)
    ci = 0
    for d in day_list(purchases[0]['date'], statement):
        while ci < len(credits) and parse(credits[ci]['date']) <= d:
            left = F(credits[ci]['amount']).limit_denominator(100)
            order = [k for k in range(len(purchases)) if remaining[k] > 0]
            if allocation == 'oldest':
                order.sort()
            elif allocation == 'largest':
                order.sort(key=lambda k: (-remaining[k], k))
            pool = sum((remaining[k] for k in order), F(0))
            for k in order:
                if left <= 0:
                    break
                if allocation == 'prorata':
                    take = min(remaining[k], left * remaining[k] / pool)
                else:
                    take = min(remaining[k], left)
                remaining[k] -= take
                left -= take
                pool -= remaining[k] + take if allocation == 'prorata' else F(0)
            if left > 0:
                credit += left
            ci += 1
        for k, p in enumerate(purchases):
            if not seen[k] and parse(p['date']) <= d:
                amt = F(p['amount']).limit_denominator(100)
                offset = min(amt, credit)
                credit -= offset
                remaining[k] += amt - offset
                seen[k] = True
        for k in range(len(purchases)):
            if remaining[k] > 0:
                interest[k] += remaining[k] * rate
    return interest

def make_case(rng, n):
    statement = date(2026, 12, 31)
    rows = []
    days_back = rng.randint(20, 70)
    for _ in range(rng.randint(1, 5)):
        d = statement - timedelta(days=rng.randint(1, days_back))
        rows.append({'date': d.isoformat(), 'amount': rng.choice([500, 1200, 2500, 4000, 7500, 10000, 12500]),
                     'kind': 'purchase'})
    for _ in range(rng.randint(0, 3)):
        d = statement - timedelta(days=rng.randint(0, days_back))
        rows.append({'date': d.isoformat(), 'amount': rng.choice([1000, 2500, 5000, 8000]),
                     'kind': rng.choice(['payment', 'refund'])})
    for _ in range(rng.randint(0, 2)):
        d = statement - timedelta(days=rng.randint(1, days_back))
        rows.append({'date': d.isoformat(), 'amount': rng.choice([50, 199, 500]), 'kind': 'charge'})
    rows = [r for r in rows if r['kind'] == 'purchase'] + [r for r in rows if r['kind'] != 'purchase']
    return {'id': n, 'apr': rng.choice([18, 24, 36, 42, 48]), 'statement': statement.isoformat(), 'rows': rows}

if __name__ == '__main__':
    out_path = sys.argv[1] if len(sys.argv) > 1 else '/tmp/cc-cases.json'
    rng = random.Random(20261211)
    cases = []
    for n in range(2000):
        c = make_case(rng, n)
        purchases = [r for r in c['rows'] if r['kind'] == 'purchase']
        if not purchases:
            continue
        expect = {}
        for conv in ('daily365', 'daily360', 'monthly30'):
            t = total_interest(c['apr'], c['statement'], c['rows'], conv)
            expect[conv] = {'total': str(t), 'float': float(t)}
            for alloc in ('oldest', 'largest', 'prorata'):
                lines = per_line(c['apr'], c['statement'], c['rows'], conv, alloc)
                expect[conv][alloc] = [float(x) for x in lines]
        c['expect'] = expect
        cases.append(c)
    json.dump(cases, open(out_path, 'w'))
    print(f'oracle: {len(cases)} cases written to {out_path}')
    # a property the engine must share: the aggregate total cannot depend on allocation order
    c = cases[0]
    print('oracle check, one case, three conventions, totals:',
          [round(c['expect'][k]['float'], 2) for k in ('daily365', 'daily360', 'monthly30')])
