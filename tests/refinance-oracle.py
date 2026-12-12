#!/usr/bin/env python3
"""Independent oracle for the refinance page, in exact decimal arithmetic.

Shares no code with refinance.mjs: the schedule is driven month by month from the balance, the payment comes from
the annuity formula, and the break-even month is found by walking the same schedule. Prints JSON for the suite.

Run: python3 tests/refinance-oracle.py
"""
import json
from decimal import Decimal as D, getcontext

getcontext().prec = 40


def emi(p, annual, n):
    r = D(annual) / D(1200)
    if r == 0:
        return D(p) / D(n)
    return D(p) * r / (1 - (1 + r) ** -n)


def walk(p, annual, n, upto):
    """(interest to `upto`, principal repaid, balance at upto, full-term interest) for a loan of p."""
    r = D(annual) / D(1200)
    pay = emi(p, annual, n)
    bal = D(p)
    interest = D(0)
    repaid = D(0)
    full = D(0)
    bal_at = D(p)
    for month in range(1, n + 1):
        charge = bal * r
        owed = bal + charge
        payment = owed if (month == n or pay > owed) else pay
        full += charge
        bal = owed - payment
        if month <= upto:
            interest += charge
            repaid += payment - charge
            bal_at = bal
    return interest, repaid, bal_at, full


def case(balance, old_rate, old_months, new_rate, new_months, fees, horizon):
    oi, orep, ob, ofull = walk(balance, old_rate, old_months, horizon)
    ni, nrep, nb, nfull = walk(balance, new_rate, new_months, horizon)
    saving = oi - ni - D(fees)
    break_even = None
    for month in range(1, max(old_months, new_months) + 1):
        a = walk(balance, old_rate, old_months, month)[0]
        b = walk(balance, new_rate, new_months, month)[0]
        if a - b - D(fees) >= 0:
            break_even = month
            break
    return {
        "oldEmi": str(emi(balance, old_rate, old_months).quantize(D("0.01"))),
        "newEmi": str(emi(balance, new_rate, new_months).quantize(D("0.01"))),
        "interestSaving": str(saving.quantize(D("0.01"))),
        "balanceDifference": str((ob - nb).quantize(D("0.01"))),
        "monthlyDifference": str((emi(balance, new_rate, new_months) - emi(balance, old_rate, old_months)).quantize(D("0.01"))),
        "breakEven": break_even,
        "fullTermSaving": str((ofull - nfull - D(fees)).quantize(D("0.01"))),
    }


CASES = [
    (1000000, 9.5, 180, 8.5, 180, 25000, 36),
    (1000000, 9.5, 180, 8.5, 120, 25000, 36),
    (1000000, 9.5, 180, 9.5, 180, 0, 24),
    (2000000, 10, 240, 8.75, 240, 40000, 60),
    (750000, 11, 84, 9.25, 60, 15000, 24),
]

print(json.dumps([case(*c) for c in CASES], indent=1))
