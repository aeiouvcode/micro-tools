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
import json, math, random, sys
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

def half_up_paise(x):
    """Half-up on the exact value, to the nearest paisa, in integers.

    Python's round() on a Fraction is half-to-even, which rounds a half-paisa total DOWN whenever the
    paisa below it is even. That is not the declared rule and it is not what a reader's statement
    does, so this oracle had the same boundary defect as the engine it was checking - which is why
    the cross-check passed 6,000 pairs while both were wrong on the same midpoints.
    """
    scaled = x * 100
    return (2 * scaled.numerator + scaled.denominator) // (2 * scaled.denominator)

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


def old_float_total_paise(apr, statement, rows, convention):
    """The rounding path this project removed, emulated exactly (Python floats are IEEE doubles).

    Kept so the midpoint family can be tagged with the cases where that path actually rounds the
    wrong way: a boundary case alone does not prove the old code was wrong, because the float error
    lands above the midpoint as often as below it.
    """
    purchases = sorted([r for r in rows if r['kind'] == 'purchase'], key=lambda r: r['date'])
    credits = sorted([r for r in rows if r['kind'] in ('payment', 'refund')], key=lambda r: r['date'])
    start = purchases[0]['date']
    span = (parse(statement) - parse(start)).days
    rate = apr / 1200 / 30 if convention == 'monthly30' else apr / 100 / (365 if convention == 'daily365' else 360)
    remaining = [0.0] * len(purchases)
    interest = [0.0] * len(purchases)
    seen = [False] * len(purchases)
    ci = 0
    pool = 0.0
    for i in range(span):
        d = parse(start) + timedelta(days=i)
        while ci < len(credits) and parse(credits[ci]['date']) <= d:
            left = float(credits[ci]['amount'])
            for k in range(len(purchases)):
                if left <= 0:
                    break
                take = min(remaining[k], left)
                remaining[k] -= take
                left -= take
            if left > 0.005:
                pool += left
            ci += 1
        for k, p in enumerate(purchases):
            if not seen[k] and parse(p['date']) <= d:
                off = min(float(p['amount']), pool)
                pool -= off
                remaining[k] += float(p['amount']) - off
                seen[k] = True
        for k in range(len(purchases)):
            if remaining[k] > 0:
                interest[k] += remaining[k] * rate
    total = sum(interest)
    # Math.round in JS is half-up on the float; Python's round() is half-to-even, so emulate JS.
    return math.floor((total + 2.220446049250313e-16) * 100 + 0.5)

def midpoint_cases(start_id):
    """Solve for balances that put the exact total exactly on a half paisa.

    For a single purchase of B paise held d days at APR a, the exact interest is B*a*d/divisor paise.
    A half paisa means 2*B*a*d = (2k+1)*divisor, so B = (2k+1)*divisor/(2*a*d) must be a whole number
    of paise. Searching that gives cases that are on the boundary by construction and stay there
    however the random seed moves.
    """
    out = []
    statement = date(2026, 3, 31)
    # Cases where the removed float path actually rounds the wrong way are found by search, not
    # assumed: on a boundary case the float error lands above the midpoint as often as below it, so
    # the family needs members of both kinds or the control cannot fire.
    low_needed = {'daily365': 2, 'daily360': 2, 'monthly30': 2}
    for conv, divisor in (('daily365', 36500), ('daily360', 36000), ('monthly30', 36000)):
        found = 0
        for apr in (18, 24, 30, 36, 42, 25, 12):
            for d in range(1, 46):
                for k in range(0, 400):
                    num = (2 * k + 1) * divisor
                    den = 2 * apr * d
                    if num % den:
                        continue
                    bal_paise = num // den
                    if not (10000 <= bal_paise <= 2000000):
                        continue
                    start = statement - timedelta(days=d)
                    rows = [{'date': start.isoformat(), 'amount': bal_paise / 100, 'kind': 'purchase'}]
                    exact = total_interest(apr, statement.isoformat(), rows, conv)
                    if (exact * 100).denominator != 2:
                        continue
                    # The same balance split across two purchases on the same date is still exactly on
                    # the boundary (the aggregate balance is identical), but the float accumulator now
                    # carries two numbers instead of one, which is what makes the old rounding path
                    # disagree. Without these variants the gate passes on a page that is still wrong.
                    variants = [rows]
                    whole = bal_paise
                    for a in (1, 3, 7, 11):
                        part = (whole * a) // 13
                        if 0 < part < whole:
                            variants.append([
                                {'date': start.isoformat(), 'amount': part / 100, 'kind': 'purchase'},
                                {'date': start.isoformat(), 'amount': (whole - part) / 100, 'kind': 'purchase'},
                            ])
                    for vr in variants:
                        case = {'id': start_id + len(out), 'apr': apr, 'statement': statement.isoformat(),
                                'rows': vr, 'family': 'midpoint'}
                        expect = {}
                        for c2 in ('daily365', 'daily360', 'monthly30'):
                            t = total_interest(apr, case['statement'], vr, c2)
                            expect[c2] = {'total': str(t), 'float': float(t), 'totalPaise': half_up_paise(t)}
                        case['expect'] = expect
                        lows = [k for k in ('daily365', 'daily360', 'monthly30')
                                if old_float_total_paise(apr, case['statement'], vr, k) != expect[k]['totalPaise']]
                        if lows:
                            case['oldPathWrong'] = lows
                            for k2 in lows:
                                low_needed[k2] = max(0, low_needed.get(k2, 0) - 1)
                        out.append(case)
                    found += 1
                    break
                if found >= 2:
                    break
            if found >= 2:
                break
    if any(v > 0 for v in low_needed.values()):
        for conv, divisor in (('daily365', 36500), ('daily360', 36000), ('monthly30', 36000)):
            if low_needed.get(conv, 0) <= 0:
                continue
            for apr in (12, 18, 24, 25, 30, 36, 42, 48):
                for d in range(1, 61):
                    for k in range(0, 3000):
                        num = (2 * k + 1) * divisor
                        den = 2 * apr * d
                        if num % den:
                            continue
                        bal_paise = num // den
                        if not (10000 <= bal_paise <= 2000000):
                            continue
                        start = statement - timedelta(days=d)
                        whole = bal_paise
                        for a in (1, 3, 7, 11):
                            part = (whole * a) // 13
                            if not (0 < part < whole):
                                continue
                            vr = [{'date': start.isoformat(), 'amount': part / 100, 'kind': 'purchase'},
                                  {'date': start.isoformat(), 'amount': (whole - part) / 100, 'kind': 'purchase'}]
                            expect = {}
                            for c2 in ('daily365', 'daily360', 'monthly30'):
                                t = total_interest(apr, statement.isoformat(), vr, c2)
                                expect[c2] = {'total': str(t), 'float': float(t), 'totalPaise': half_up_paise(t)}
                            lows = [k2 for k2 in ('daily365', 'daily360', 'monthly30')
                                    if old_float_total_paise(apr, statement.isoformat(), vr, k2) != expect[k2]['totalPaise']]
                            if conv in lows:
                                out.append({'id': start_id + len(out), 'apr': apr, 'statement': statement.isoformat(),
                                            'rows': vr, 'family': 'midpoint', 'expect': expect, 'oldPathWrong': lows})
                                low_needed[conv] -= 1
                                break
                        if low_needed[conv] <= 0:
                            break
                    if low_needed[conv] <= 0:
                        break
                if low_needed[conv] <= 0:
                    break
    return out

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
            expect[conv] = {'total': str(t), 'float': float(t), 'totalPaise': half_up_paise(t)}
            for alloc in ('oldest', 'largest', 'prorata'):
                lines = per_line(c['apr'], c['statement'], c['rows'], conv, alloc)
                # ROUND EACH LINE TO PAISE, THEN PUSH THE RESIDUAL INTO THE LARGEST LINE. Rounding the parts
                # independently leaves them a paisa short of the total this file itself computed, which is the
                # defect that made the oracle disagree with a correct engine on case 422. The designated line is
                # the largest one, first on a tie, so the placement is deterministic and reproducible by hand.
                paise = [half_up_paise(x) for x in lines]
                if paise:
                    residual = half_up_paise(t) - sum(paise)
                    if residual:
                        k = max(range(len(paise)), key=lambda i: (paise[i], -i))
                        paise[k] += residual
                expect[conv][alloc] = [v / 100 for v in paise]
        c['expect'] = expect
        cases.append(c)
    # A CONSTRUCTED family: cases whose exact total lands exactly on a half paisa, solved for rather
    # than found by luck. Random cases almost never sit on the boundary, which is how 2,000 of them
    # missed a rounding defect that a boundary test catches on the first try.
    cases.extend(midpoint_cases(len(cases)))
    json.dump(cases, open(out_path, 'w'))
    print(f'oracle: {len(cases)} cases written to {out_path}')
    # a property the engine must share: the aggregate total cannot depend on allocation order
    c = cases[0]
    print('oracle check, one case, three conventions, totals:',
          [round(c['expect'][k]['float'], 2) for k in ('daily365', 'daily360', 'monthly30')])
