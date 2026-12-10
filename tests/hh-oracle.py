"""Independent oracle for the household split. Python Fraction and integer paise, written from the
rule stated in the pre-registration rather than ported from household.mjs: each shared bill is split
in proportion to person-days inside the month, each share rounded half away from zero to the paisa,
and the difference between the bill and the sum of the rounded shares is reported as drift and given
to nobody unless a person is named to cover it."""
import json, random, sys
from fractions import Fraction

MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]


def is_leap(y):
    return y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)


def days_in_month(y, m):
    return 29 if (m == 2 and is_leap(y)) else MONTH_DAYS[m - 1]


def round_half_away(fr):
    """Round a non-negative Fraction to an integer, half away from zero."""
    whole = fr.numerator // fr.denominator
    rem = fr - whole
    return whole + 1 if rem >= Fraction(1, 2) else whole


def split(household):
    y, m = (int(x) for x in household['month'].split('-'))
    days = days_in_month(y, m)
    people = household['people']
    spans = []
    for p in people:
        first = int(p.get('from') or 1)
        last = int(p.get('to') or days)
        spans.append((p['name'], last - first + 1))
    total_days = sum(d for _, d in spans)
    absorber = household.get('absorber') or ''

    bills = []
    for b in household['bills']:
        amount = int(round(float(b['amount']) * 100))
        shares = []
        for name, d in spans:
            shares.append((name, d, round_half_away(Fraction(amount * d, total_days))))
        s = sum(x[2] for x in shares)
        drift = amount - s
        adjusted = []
        for name, d, share in shares:
            if absorber and name == absorber:
                others = sum(x[2] for x in shares if x[0] != absorber)
                adjusted.append((name, d, amount - others))
            else:
                adjusted.append((name, d, share))
        bills.append({'name': b['name'], 'amount': amount, 'shares': shares, 'sum': s,
                      'drift': drift, 'adjusted': adjusted})

    per_person = []
    for name, d in spans:
        lines = [(b['name'], [x for x in b['shares'] if x[0] == name][0][2],
                  [x for x in b['adjusted'] if x[0] == name][0][2]) for b in bills]
        per_person.append({'name': name, 'days': d,
                           'total': sum(l[1] for l in lines),
                           'adjustedTotal': sum(l[2] for l in lines)})

    billed = sum(b['amount'] for b in bills)
    shares_sum = sum(p['total'] for p in per_person)
    return {'days': days, 'totalDays': total_days, 'bills': bills, 'perPerson': per_person,
            'totals': {'billed': billed, 'sharesSum': shares_sum, 'drift': billed - shares_sum,
                       'adjustedSum': sum(p['adjustedTotal'] for p in per_person)}}


NAMES = ['Asha', 'Bilal', 'Chen', 'Divya', 'Eshan', 'Farah', 'Gopal', 'Hema']


def gen(rng):
    y = rng.choice([2024, 2025, 2026, 2027])
    m = rng.randint(1, 12)
    days = days_in_month(y, m)
    n = rng.randint(2, 8)
    names = NAMES[:n]
    people = []
    whole_month = rng.random() < 0.35
    for name in names:
        if whole_month or rng.random() < 0.4:
            people.append({'name': name})
        else:
            first = rng.randint(1, days)
            last = rng.randint(first, days)
            entry = {'name': name}
            if first > 1:
                entry['from'] = str(first)
            if last < days:
                entry['to'] = str(last)
            if len(entry) == 1:
                people.append({'name': name})
            else:
                people.append(entry)
    nb = rng.randint(1, 8)
    bills = [{'name': 'B%d' % (i + 1), 'amount': '%.2f' % (rng.randint(10000, 20000000) / 100)} for i in range(nb)]
    household = {'month': '%04d-%02d' % (y, m), 'currency': '\u20b9', 'people': people, 'bills': bills}
    if rng.random() < 0.5:
        household['absorber'] = rng.choice(names)
    return household


if __name__ == '__main__':
    seed = int(sys.argv[1]) if len(sys.argv) > 1 else 20261210
    count = int(sys.argv[2]) if len(sys.argv) > 2 else 5000
    rng = random.Random(seed)
    out = []
    for _ in range(count):
        h = gen(rng)
        out.append({'input': h, 'expected': split(h)})
    json.dump(out, sys.stdout)
