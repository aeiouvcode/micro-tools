"""Independent implementation of the move-out settlement, in exact fractions.

Written from the definitions in PRE-REGISTRATION.md, not ported from settlement.mjs.
Uses fractions.Fraction and integer arithmetic only. Emits the case list and the
expected line values as JSON on stdout; tests/crosscheck.mjs compares the page's own
engine against it.

Conventions, fixed here and stated on the page:
  part month   from the 1st of the month containing the last day of stay to that
               last day, counting both ends, so the 18th of a 31-day month is 18 days
  actual       rent * days / days in that month
  thirty       rent * days / 30
  annual       rent * 12 * days / 365
  cap          no charge above one month's rent
  notice       served = last day - notice date + 1; short = max(0, required - served)
  rounding     every line to the paisa, half away from zero; net = sum of the lines
"""
import json, os, random, sys, tempfile
from datetime import date
from fractions import Fraction

METHODS = ['actual', 'thirty', 'annual']
CURRENCIES = ['₹', '$', '€', '£']


def days_in_month(y, m):
    if m == 2:
        return 29 if (y % 4 == 0 and y % 100 != 0) or y % 400 == 0 else 28
    return 30 if m in (4, 6, 9, 11) else 31


def to_minor(text):
    """Amount text -> exact Fraction in minor units (paise/cents)."""
    t = str(text).replace(',', '').replace(' ', '')
    if t.startswith('₹') or t.startswith('$') or t.startswith('€') or t.startswith('£'):
        t = t[1:]
    whole, _, frac = t.partition('.')
    frac = (frac + '00')[:2]
    return Fraction(int(whole or 0) * 100 + int(frac or 0))


def round_half_away(x):
    """Fraction of minor units -> integer minor units, half away from zero."""
    n, d = x.numerator, x.denominator
    sign = -1 if n < 0 else 1
    n = abs(n)
    return sign * ((2 * n + d) // (2 * d))


def daily(method, rent, y, m):
    if method == 'actual':
        return Fraction(rent, days_in_month(y, m))
    if method == 'thirty':
        return Fraction(rent, 30)
    return Fraction(rent * 12, 365)


def settlement(c):
    rent = to_minor(c['rent'])
    deposit = to_minor(c['deposit'])
    paid = to_minor(c['rentPaid'])
    y, m, d = (int(p) for p in c['lastDay'].split('-'))
    method = c['method']
    deductions = [(row['label'], to_minor(row['amount'])) for row in c['deductions']]
    part_days = d
    rate = daily(method, rent, y, m)
    part = rate * part_days
    capped_part = part > rent
    if capped_part:
        part = rent
    notice = None
    if c['hasNotice']:
        gy, gm, gd = (int(p) for p in c['noticeGiven'].split('-'))
        served = (date(y, m, d) - date(gy, gm, gd)).days + 1
        short = max(0, int(c['noticeRequired']) - served)
        amount = Fraction(0)
        capped_notice = False
        if short:
            amount = rate * short
            if amount > rent:
                amount = rent
                capped_notice = True
        notice = {'served': served, 'short': short, 'required': int(c['noticeRequired']),
                  'capped': capped_notice, 'amount': amount}
    credits = [(row['label'], to_minor(row['amount'])) for row in c['credits']]

    out_lines = [{'key': 'deposit', 'exact': deposit, 'sign': 1}]
    for i, (lab, amt) in enumerate(deductions):
        out_lines.append({'key': f'deduction-{i}', 'exact': amt, 'sign': -1})
    out_lines.append({'key': 'partMonth', 'exact': part, 'sign': -1})
    out_lines.append({'key': 'rentPaid', 'exact': paid, 'sign': 1})
    if notice and notice['short']:
        out_lines.append({'key': 'notice', 'exact': notice['amount'], 'sign': -1})
    for i, (lab, amt) in enumerate(credits):
        out_lines.append({'key': f'credit-{i}', 'exact': amt, 'sign': 1})

    net = 0
    exact_net = Fraction(0)
    rendered = []
    for line in out_lines:
        r = round_half_away(line['exact'])
        net += line['sign'] * r
        exact_net += line['sign'] * line['exact']
        rendered.append({'key': line['key'], 'rounded': line['sign'] * r})
    return {
        'lines': rendered,
        'netMinor': net,
        'exactNetRounded': round_half_away(exact_net),
        'part': {'days': part_days, 'length': days_in_month(y, m), 'capped': capped_part},
        'notice': None if notice is None else {k: v for k, v in notice.items() if k != 'amount'},
    }


def main():
    rng = random.Random(20261210)
    cases = []
    for _ in range(20000):
        rent_rupees = rng.randint(1000, 500000)
        rent = f'{rent_rupees}' + (f'.{rng.randint(1, 99):02d}' if rng.random() < 0.5 else '')
        y = rng.randint(2023, 2026)
        m = rng.randint(1, 12)
        d = rng.randint(1, days_in_month(y, m))
        method = rng.choice(METHODS)
        currency = rng.choice(CURRENCIES)
        pick = rng.random()
        paid = '0' if pick < 0.34 else (f'{rent_rupees / 2:.2f}' if pick < 0.67 else f'{rent_rupees:.2f}')
        deposit = f'{rent_rupees * rng.uniform(0, 10):.2f}'
        deductions = [(f'Item {i + 1}', f'{rent_rupees * rng.random() / 2:.2f}') for i in range(rng.randint(0, 4))]
        credits = [(f'Credit {i + 1}', f'{rent_rupees * rng.random():.2f}') for i in range(rng.randint(0, 2))]
        has_notice = rng.random() < 0.6
        required = rng.choice([0, 15, 30, 60, 90])
        back = rng.randint(0, 120)
        from datetime import timedelta
        given = date(y, m, d) - timedelta(days=back)
        case = {
            'currency': currency, 'rent': rent, 'method': method,
            'lastDay': f'{y:04d}-{m:02d}-{d:02d}', 'rentPaid': paid, 'deposit': deposit,
            'deductions': [{'label': l, 'amount': a} for l, a in deductions],
            'credits': [{'label': l, 'amount': a} for l, a in credits],
            'hasNotice': has_notice, 'noticeRequired': required,
            'noticeGiven': f'{given.year:04d}-{given.month:02d}-{given.day:02d}',
        }
        expected = settlement(case)
        cases.append({'input': case, 'expected': expected})
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), 'oracle-cases.json')
    json.dump(cases, open(out, 'w'))
    print(f'written to {out}')
    print(f'cases {len(cases)}')
    print(f'notice shortfalls {sum(1 for c in cases if c["expected"]["notice"] and c["expected"]["notice"]["short"])}')
    print(f'capped part months {sum(1 for c in cases if c["expected"]["part"]["capped"])}')
    print(f'drift cases {sum(1 for c in cases if c["expected"]["netMinor"] != c["expected"]["exactNetRounded"])}')


if __name__ == '__main__':
    main()
