"""Independent oracle for the claim comparison. Python Fraction and integer paise, written from the
stated conventions rather than ported from settlement.mjs. Rounding is half away from zero on the
paise, which is what roundFraction does: it rounds the magnitude and keeps the sign."""
import json, random, sys
from fractions import Fraction

MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

def is_leap(y):
    return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)

def days_in_month(y, m):
    return 29 if (m == 2 and is_leap(y)) else MONTH_DAYS[m - 1]

def round_minor(fr):
    sign = -1 if fr < 0 else 1
    a = abs(fr)
    whole = a.numerator // a.denominator
    rem = a - whole
    if rem >= Fraction(1, 2):
        whole += 1
    return sign * whole

def part_charge(method, rent_paise, y, m, day):
    # Every charge is capped at one month's rent, which is the stated rule and the reason a part
    # month on the last day of a 31-day month charges the rent and not 31/30 of it.
    days = day
    if method == 'actual':
        charge = Fraction(rent_paise * days, days_in_month(y, m))
    elif method == 'thirty':
        charge = Fraction(rent_paise * days, 30)
    else:
        charge = Fraction(rent_paise * 12 * days, 365)
    return min(charge, Fraction(rent_paise))

def net(inputs, method):
    rent = int(round(float(inputs['rent']) * 100))
    deposit = int(round(float(inputs['deposit']) * 100))
    rent_paid = int(round(float(inputs['rentPaid']) * 100))
    y, m, d = (int(x) for x in inputs['lastDay'].split('-'))
    lines = [deposit]
    for row in inputs['deductions']:
        lines.append(-int(round(float(row['amount']) * 100)))
    part = part_charge(method, rent, y, m, d)
    lines.append(-round_minor(part))
    lines.append(rent_paid)
    if inputs['hasNotice']:
        served = (d)  # notice given on the 1st by construction in the generator
        required = int(inputs['noticeRequired'])
        short = max(0, required - served)
        if short > 0:
            charge = part_charge(method, rent, y, m, short)
            if charge > rent:
                charge = Fraction(rent)
            lines.append(-round_minor(charge))
    for row in inputs['credits']:
        lines.append(int(round(float(row['amount']) * 100)))
    return sum(lines)

def gen(rng):
    y = rng.choice([2024, 2025, 2026, 2027])
    m = rng.randint(1, 12)
    d = rng.randint(1, days_in_month(y, m))
    rent = rng.randint(500000, 20000000) / 100
    ded = [{'label': 'D%d' % i, 'amount': '%.2f' % (rng.randint(0, 3000000) / 100)} for i in range(rng.randint(0, 3))]
    cred = [{'label': 'C%d' % i, 'amount': '%.2f' % (rng.randint(0, 1000000) / 100)} for i in range(rng.randint(0, 2))]
    return {
        'currency': '\u20b9', 'rent': '%.2f' % rent, 'method': rng.choice(['actual', 'thirty', 'annual']),
        'lastDay': '%04d-%02d-%02d' % (y, m, d), 'rentPaid': '%.2f' % (rng.randint(0, 20000000) / 100),
        'deposit': '%.2f' % (rng.randint(0, 60000000) / 100), 'deductions': ded, 'credits': cred,
        'hasNotice': rng.random() < 0.3, 'noticeRequired': rng.choice([30, 60, 45]),
        'noticeGiven': '%04d-%02d-01' % (y, m),
    }

if __name__ == '__main__':
    seed = int(sys.argv[1]) if len(sys.argv) > 1 else 20261212
    count = int(sys.argv[2]) if len(sys.argv) > 2 else 5000
    rng = random.Random(seed)
    out = []
    for _ in range(count):
        inp = gen(rng)
        out.append({'input': inp, 'nets': {m: net(inp, m) for m in ('actual', 'thirty', 'annual')}})
    json.dump(out, sys.stdout)
