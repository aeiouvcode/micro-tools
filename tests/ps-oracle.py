#!/usr/bin/env python3
"""Independent recomputation of the payslip figures with exact fractions.

Written from the stated rules, not ported from the engine: every rate is a Fraction, every rounding rule
is floor(x + 1/2) or ceil(x), and nothing is compared through a float. Reads the cases the engine ran and
the figures it produced, and reports every mismatch.

Run:  python3 tests/ps-oracle.py /tmp/ps-cases.json
"""
import json
import sys
from fractions import Fraction
from math import ceil, floor

CHECKED = 0


def money(s):
    s = str(s).replace(",", "").replace(" ", "")
    if s == "":
        return None
    if "." in s:
        whole, frac = s.split(".")
        frac = (frac + "00")[:2]
    else:
        whole, frac = s, "00"
    return Fraction(int(whole or 0) * 100 + int(frac))


def pct(s):
    s = str(s).replace(",", "").replace("%", "").replace(" ", "")
    if s == "":
        return Fraction(0)
    if "." in s:
        whole, frac = s.split(".")
        frac = (frac + "00")[:2]
    else:
        whole, frac = s, "00"
    # hundredths of a percent, exactly as the page reads it
    return Fraction(int(whole or 0) * 100 + int(frac))


def rate_amount(base_paise, rate_hundredths, rule):
    """base in paise, rate in hundredths of a percent, result in paise."""
    exact_paise = base_paise * rate_hundredths / Fraction(10000)
    if rule == "none":
        return Fraction(floor(exact_paise + Fraction(1, 2)))
    rupees = exact_paise / 100
    if rule == "up":
        return Fraction(ceil(rupees)) * 100
    return Fraction(floor(rupees + Fraction(1, 2))) * 100


def check(case):
    base = money(case["base"])
    pf_ceiling = money(case.get("pfCeiling") or "")
    pf_rate = pct(case["pfRate"])
    pf_rule = case["pfRounding"]
    pf_base = min(base, pf_ceiling) if pf_ceiling is not None else base

    pf_employee = rate_amount(pf_base, pf_rate, pf_rule)
    pf_employer = rate_amount(pf_base, pct(case["empPfRate"]), pf_rule)
    edli = rate_amount(pf_base, pct(case["edliRate"]), pf_rule)
    admin = rate_amount(pf_base, pct(case["adminRate"]), pf_rule)

    eps_raw = rate_amount(pf_base, pct(case["epsRate"]), pf_rule)
    eps_cap = money(case.get("epsCap") or "")
    eps = min(eps_raw, eps_cap) if eps_cap is not None else eps_raw

    esi_wages = money(case.get("esiWages") or "0") or Fraction(0)
    esi_ceiling = money(case.get("esiCeiling") or "")
    eligible = esi_wages > 0 and (esi_ceiling is None or esi_wages <= esi_ceiling)
    esi_employee = rate_amount(esi_wages, pct(case["esiRate"]), case["esiRounding"]) if eligible else Fraction(0)
    esi_employer = rate_amount(esi_wages, pct(case["empEsiRate"]), case["esiRounding"]) if eligible else Fraction(0)

    others = sum((money(o["amount"]) for o in case.get("others") or []), Fraction(0))
    employee_total = pf_employee + esi_employee + others
    gross = money(case.get("gross") or "")
    net = gross - employee_total if gross is not None else None
    return {
        "pfEmployee": pf_employee,
        "pfEmployer": pf_employer,
        "eps": eps,
        "edli": edli,
        "admin": admin,
        "esiEmployee": esi_employee,
        "esiEmployer": esi_employer,
        "employeeTotal": employee_total,
        "netPay": net,
    }


def main(path):
    global CHECKED
    data = json.load(open(path))
    cases, results = data["cases"], data["results"]
    mismatches = []
    for case, got in zip(cases, results):
        want = check(case)
        for key, expected in want.items():
            actual = got.get(key)
            if expected is None and actual is None:
                CHECKED += 1
                continue
            if expected is None or actual is None or Fraction(int(actual)) != expected:
                mismatches.append((case.get("why"), key, str(expected), str(actual)))
            CHECKED += 1
    print(f"ps-oracle: recomputed {len(cases)} payslips in exact fractions, {CHECKED} figures compared")
    if mismatches:
        print(f"ps-oracle: {len(mismatches)} MISMATCHES")
        for why, key, expected, actual in mismatches[:12]:
            print(f"  {why}: {key} oracle {expected} engine {actual}")
        return 1
    print("ps-oracle: 0 mismatches")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "/tmp/ps-cases.json"))
