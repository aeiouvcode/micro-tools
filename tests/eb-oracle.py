"""Independent oracle for the electricity bill check. Python Fraction and integer paise, written from
the rules in the pre-registration rather than ported from ebill.mjs: slabs telescope, the last rate
continues above the last edge, the multiplier scales the units, fixed charges pro-rate by days, duty
is rounded to the paisa on the base the bill states, and a difference inside one rupee is the bill's
rounding."""
import json, random, sys
from fractions import Fraction

MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
TOLERANCE = 100  # paise


def is_leap(y):
    return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)


def days_in_month(y, m):
    return 29 if (m == 2 and is_leap(y)) else MONTH_DAYS[m - 1]


def rnd(fr):
    """Half away from zero on a non-negative Fraction."""
    whole = fr.numerator // fr.denominator
    rem = fr - whole
    return whole + 1 if rem >= Fraction(1, 2) else whole


def units_to_thousandths(text):
    s = str(text).replace(',', '').strip()
    if '.' in s:
        whole, frac = s.split('.')
        frac = (frac + '000')[:3]
    else:
        whole, frac = s, '000'
    return int(whole or '0') * 1000 + int(frac)


def money_to_paise(text):
    s = str(text).replace(',', '').strip()
    if '.' in s:
        whole, frac = s.split('.')
        frac = (frac + '00')[:2]
    else:
        whole, frac = s, '00'
    return int(whole or '0') * 100 + int(frac)


def check(bill):
    y, m = (int(x) for x in bill['month'].split('-'))
    days = days_in_month(y, m)
    units = units_to_thousandths(bill['units'])
    multiplier = units_to_thousandths(bill.get('multiplier') or '1')
    effective = rnd(Fraction(units * multiplier, 1000))
    slabs = [(units_to_thousandths(s['upTo']) if s.get('upTo') not in (None, '') else None,
              money_to_paise(s['rate'])) for s in bill['slabs']]
    lines = []
    frm = 0
    for i, (up_to, rate) in enumerate(slabs):
        to = effective if up_to is None else min(up_to, effective)
        if to > frm:
            lines.append({'from': frm, 'to': to, 'units': to - frm,
                          'amount': rnd(Fraction((to - frm) * rate, 1000))})
        if up_to is not None:
            frm = max(frm, up_to)
        if frm >= effective:
            break
    energy = sum(l['amount'] for l in lines)
    fixed = money_to_paise(bill.get('fixed') or '0')
    prorata = bill.get('prorataDays')
    fixed_charged = rnd(Fraction(fixed * int(prorata), days)) if prorata else fixed
    others = sum(money_to_paise(o['amount']) for o in bill.get('others') or [])
    duty_pct = Fraction(money_to_paise(bill.get('duty') or '0'), 100)  # percent, exact
    base = energy + fixed_charged if bill.get('dutyBase') == 'energyFixed' else energy
    duty = rnd(Fraction(base) * duty_pct / 100)
    total = energy + fixed_charged + others + duty
    printed = money_to_paise(bill['printed'])
    diff = printed - total
    mag = abs(diff)
    if mag == 0:
        verdict = 'MATCH'
    elif mag <= TOLERANCE:
        verdict = 'MATCH'
    else:
        verdict = 'DIFFERS'
    return {'slabLines': lines, 'energy': energy, 'fixedCharged': fixed_charged, 'others': others,
            'duty': duty, 'total': total, 'printed': printed, 'difference': diff, 'verdict': verdict,
            'effectiveUnits': effective}


# ---------------------------------------------------------------- the error corpus
# The crosscheck skipped every error result at five sites, so no error path in this engine had ever been
# compared. These inputs break exactly one rule each, built from a bill this file already treats as valid,
# and each DECLARES the code that breaking that rule must produce.
BASE = {
    'month': '2026-11',
    'currency': '\u20b9',
    'units': '300',
    'slabs': [{'upTo': '100', 'rate': '3.00'}, {'upTo': '300', 'rate': '5.00'}, {'upTo': '', 'rate': '6.00'}],
    'fixed': '310',
    'duty': '5',
    'dutyBase': 'energy',
    'others': [],
    'multiplier': '1',
    'printed': '1500',
}


def mutate(fn):
    b = json.loads(json.dumps(BASE))
    fn(b)
    return b


ERROR_CASES = [
    ('month-missing', lambda b: b.pop('month'), ['badMonth']),
    ('month-malformed', lambda b: b.update(month='2026-13'), ['badMonth']),
    ('bad-units', lambda b: b.update(units='0'), ['badUnits']),
    ('bad-printed', lambda b: b.update(printed='abc'), ['badPrinted']),
    ('bad-multiplier', lambda b: b.update(multiplier='0'), ['badMultiplier']),
    ('bad-rate', lambda b: b['slabs'][0].update(rate='x'), ['badRate']),
    ('bad-slab', lambda b: b['slabs'][0].update(upTo='abc'), ['badSlab']),
    ('slab-order', lambda b: b['slabs'][0].update(upTo='400'), ['slabOrder']),
    ('no-slabs', lambda b: b.update(slabs=[]), ['noSlabs']),
    ('bad-fixed', lambda b: b.update(fixed='abc'), ['badFixed']),
    ('bad-duty', lambda b: b.update(duty='abc'), ['badDuty']),
    ('bad-other', lambda b: b.update(others=[{'name': '', 'amount': '10'}]), ['badOther']),
    ('bad-days', lambda b: b.update(prorataDays='99'), ['badDays']),
]


def gen(rng):
    y = rng.choice([2024, 2025, 2026, 2027])
    m = rng.randint(1, 12)
    days = days_in_month(y, m)
    n_slabs = rng.randint(1, 6)
    edges = sorted(rng.sample(range(50, 1000, 10), n_slabs - 1)) if n_slabs > 1 else []
    slabs = [{'upTo': str(e), 'rate': '%.2f' % (rng.randint(150, 1200) / 100)} for e in edges]
    slabs.append({'upTo': '', 'rate': '%.2f' % (rng.randint(150, 1200) / 100)})
    units = rng.choice([rng.randint(1, 3000), edges[0] if edges else 100, (edges[-1] + 500) if edges else 1500])
    bill = {
        'month': '%04d-%02d' % (y, m), 'currency': '\u20b9', 'units': str(units),
        'slabs': slabs,
        'fixed': '%.2f' % (rng.randint(0, 20000) / 100),
        'duty': rng.choice(['0', '5', '7.5', '16', '2.5']),
        'dutyBase': rng.choice(['energy', 'energyFixed']),
        'others': [{'name': 'O%d' % i, 'amount': '%.2f' % (rng.randint(0, 50000) / 100)} for i in range(rng.randint(0, 8))],
        'multiplier': rng.choice(['', '', '', '1', '2', '10']),
    }
    if rng.random() < 0.3:
        bill['prorataDays'] = str(rng.randint(1, days))
    # The printed total is the oracle's own total, nudged inside or outside the rounding band so both
    # verdicts occur in known proportions.
    bill['printed'] = '0'
    exact = check(bill)['total']
    roll = rng.random()
    if roll < 0.4:
        bill['printed'] = '%.2f' % (exact / 100)
    elif roll < 0.7:
        bill['printed'] = '%.2f' % ((exact + rng.choice([-100, -60, -40, 40, 60, 100])) / 100)
    else:
        bill['printed'] = '%.2f' % ((exact + rng.choice([-5000, -1200, 1200, 9000])) / 100)
    return bill


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--errors':
        out = [{'name': n, 'input': mutate(f), 'expect': e} for n, f, e in ERROR_CASES]
        json.dump(out, sys.stdout)
        sys.exit(0)
    seed = int(sys.argv[1]) if len(sys.argv) > 1 else 20261210
    count = int(sys.argv[2]) if len(sys.argv) > 2 else 5000
    rng = random.Random(seed)
    out = []
    for _ in range(count):
        b = gen(rng)
        out.append({'input': b, 'expected': check(b)})
    json.dump(out, sys.stdout)
