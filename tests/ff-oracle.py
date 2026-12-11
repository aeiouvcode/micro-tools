#!/usr/bin/env python3
"""An independent full-and-final settlement oracle, in exact fractions.

Written from the definitions in full-and-final-settlement-PRE-REGISTRATION.md rather than
ported from the JavaScript: dates by the standard library, money as integers of paisa, every
line as a Fraction, one rounding per line half away from zero, the net the sum of the rounded
lines. Writes the cases and their expected values to the path given as the first argument
(default: the operating system's temp directory), for tests/ff-crosscheck.mjs to compare
against both copies of the engine.
"""
import calendar
import json
import os
import random
import sys
import tempfile
from fractions import Fraction

SEED = 20261210
CASES = 20000


def days_in_month(year, month):
    return calendar.monthrange(year, month)[1]


def round_half_away(value):
    """Round a Fraction of paisa to whole paisa, half away from zero."""
    numerator, denominator = value.numerator, value.denominator
    sign = -1 if numerator < 0 else 1
    numerator = abs(numerator)
    whole, remainder = divmod(numerator, denominator)
    if 2 * remainder >= denominator:
        whole += 1
    return sign * whole


def build(case):
    gross = case["gross_minor"]
    last = case["last"]
    year, month, day = (int(part) for part in last.split("-"))
    length = days_in_month(year, month)
    denominator = length if case["basis"] == "actual" else 30

    lines = []

    # 1. Salary to the last working day, guarded at one month.
    exact = Fraction(gross * day, denominator)
    guarded = exact > gross
    if guarded:
        exact = Fraction(gross)
    lines.append(("salary", exact, 1, guarded))

    # 2. Leave encashment: days x one day's pay.
    base = gross if case["leaveBasis"] == "gross" else case["basic_minor"]
    lines.append(("leave", Fraction(base * case["leaveDays"], 30), 1, False))

    # 3. Notice: shortfall days x one day's pay, capped at the notice period. The line is always
    # present, carrying zero when no notice period applies or the notice served covers it, because
    # the statement has to show the notice question was asked.
    charge = Fraction(0)
    if case["noticeApplies"]:
        required = case["noticeRequired"]
        given = case["noticeGiven"]
        served = (last_date(last) - last_date(given)).days + 1
        short = max(0, required - served)
        charge = Fraction(gross * short, denominator)
        if charge > gross:
            charge = Fraction(gross)
    lines.append(("notice", charge, -1, False))

    # 4. Bonus proration.
    if case["bonusApplies"]:
        lines.append(("bonus", Fraction(case["bonus_minor"] * case["bonusMonths"], 12), 1, False))

    # 5. Gratuity. Section 4(2) gives 15/26 of basic + DA for each completed year; section 4(3) then
    # caps what is payable, not what accrues, so above the ceiling the excess is a second, negative
    # line and the statement carries both numbers. The cap is S.O. 1420(E) of 29 March 2018: twenty
    # lakh rupees, held in rates.json as gratuity.ceiling.
    if case["gratuityApplies"]:
        accrued = Fraction(case["basic_minor"] * 15 * case["gratuityYears"], 26)
        lines.append(("gratuity", accrued, 1, False))
        accrued_rounded = round_half_away(accrued)
        ceiling = 2000000 * 100
        if accrued_rounded > ceiling:
            lines.append(("gratuity-ceiling", Fraction(accrued_rounded - ceiling), -1, False))

    if case["tds_minor"] > 0:
        lines.append(("tds", Fraction(case["tds_minor"]), -1, False))
    for index, row in enumerate(case["recoveries"]):
        lines.append(("recovery-%d" % index, Fraction(row["minor"]), -1, False))
    for index, row in enumerate(case["paid"]):
        lines.append(("paid-%d" % index, Fraction(row["minor"]), 1, False))

    rounded = []
    for key, exact_line, sign, guard in lines:
        rounded.append({"key": key, "minor": sign * round_half_away(exact_line), "guard": guard})
    net = sum(line["minor"] for line in rounded)
    exact_net = Fraction(0)
    for key, exact_line, sign, guard in lines:
        exact_net += sign * exact_line
    return {"lines": rounded, "net": net, "exactNet": round_half_away(exact_net), "guarded": guarded}


def last_date(text):
    import datetime
    year, month, day = (int(part) for part in text.split("-"))
    return datetime.date(year, month, day)


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(tempfile.gettempdir(), "ff-cases.json")
    rng = random.Random(SEED)
    cases = []
    for _ in range(CASES):
        year = rng.randint(2023, 2026)
        month = rng.randint(1, 12)
        day = rng.randint(1, days_in_month(year, month))
        last = "%04d-%02d-%02d" % (year, month, day)
        gross_minor = rng.randint(15000, 500000) * 100
        basis = rng.choice(["actual", "thirty"])
        leave_basis = rng.choice(["gross", "basic"])
        basic_minor = rng.randint(5000, gross_minor // 100) * 100
        notice_applies = rng.random() < 0.75
        notice_required = rng.choice([0, 15, 30, 60, 90])
        given = last_date(last).toordinal() - rng.randint(0, 120)
        import datetime
        given_text = datetime.date.fromordinal(given).isoformat()
        bonus_applies = rng.random() < 0.5
        gratuity_applies = rng.random() < 0.5
        # One draw per amount, used for both the typed string and the expected figure: drawing
        # twice is how the first run of this oracle compared an amount against a different amount.
        bonus_minor = rng.randint(0, 1000000) * 100
        tds_minor = rng.randint(0, 2000000) * 100
        recoveries = []
        for index in range(rng.randint(0, 3)):
            recoveries.append({"label": "recovery %d" % (index + 1), "minor": rng.randint(1, 200000) * 100})
        paid = []
        for index in range(rng.randint(0, 2)):
            paid.append({"label": "paid %d" % (index + 1), "minor": rng.randint(1, 300000) * 100})
        case = {
            "gross_minor": gross_minor,
            "gross": "%d.%02d" % divmod(gross_minor, 100),
            "last": last,
            "basis": basis,
            "leaveDays": rng.randint(0, 60),
            "leaveBasis": leave_basis,
            "basic_minor": basic_minor,
            "basic": "%d.%02d" % divmod(basic_minor, 100),
            "noticeApplies": notice_applies,
            "noticeRequired": notice_required,
            "noticeGiven": given_text,
            "bonusApplies": bonus_applies,
            "bonus_minor": bonus_minor,
            "bonusAnnual": "%d.%02d" % divmod(bonus_minor, 100),
            "bonusMonths": rng.randint(0, 12),
            "gratuityApplies": gratuity_applies,
            "gratuityYears": rng.randint(0, 40),
            "tds_minor": tds_minor,
            "tds": "%d.%02d" % divmod(tds_minor, 100),
            "recoveries": recoveries,
            "paid": paid,
        }
        case["expected"] = build(case)
        cases.append(case)
    with open(out_path, "w", encoding="utf-8") as handle:
        json.dump(cases, handle)
    guarded = sum(1 for case in cases if case["expected"]["guarded"])
    print("oracle: wrote %d cases to %s (%d guarded, %.3f%%)" % (len(cases), out_path, guarded, 100.0 * guarded / len(cases)))


if __name__ == "__main__":
    main()
