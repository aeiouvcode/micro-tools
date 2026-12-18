#!/usr/bin/env python3
"""Independent oracle for the refinance fee-financing page, in exact decimal arithmetic.

Shares no code with fee-financing.mjs: each of the three options is amortised from the balance owed today and the
cost to the horizon is computed as cash paid plus the cash fee plus the balance still owed less the starting
balance. Prints JSON for the suite.

Run: python3 tests/fee-oracle.py
"""
import json
from decimal import Decimal as D, getcontext

getcontext().prec = 40


def emi(p, annual, n):
    r = D(annual) / D(1200)
    if r == 0:
        return D(p) / D(n)
    return D(p) * r / (1 - (1 + r) ** -n)


def walk(principal, annual, n, horizon):
    r = D(annual) / D(1200)
    # The payment is rounded once to the paisa, as the engine does and as a lender does: every month is paid at the
    # same rounded instalment, and the walk uses that instalment rather than the unrounded quotient.
    pay = emi(principal, annual, n).quantize(D("0.01"))
    bal = D(principal)
    paid = D(0)
    interest = D(0)
    bal_at = D(principal)
    interest_exact = D(0)
    for month in range(1, n + 1):
        # THE DEFINITION, recorded by the parent on 17 December: interest is rounded to the paisa each period and the
        # total is the sum of the rounded periods. The exact figure is kept alongside only so the rounding gap can be
        # bounded - it is not the total anybody is billed.
        charge_exact = bal * r
        charge = charge_exact.quantize(D("0.01"))
        interest_exact += charge_exact
        owed = bal + charge
        payment = owed if (month == n or pay > owed) else pay
        interest += charge
        if month <= horizon:
            paid += payment
        bal = owed - payment
        if month == horizon:
            bal_at = bal
    return {"emi": pay, "paid": paid, "interest_full": interest, "interest_exact": interest_exact, "periods": n,
            "bal_at": (D(0) if horizon >= n else bal_at)}


def case(balance, old_rate, old_months, new_rate, new_months, fees, horizon):
    out = {}
    for name, principal, rate, n, cash_fee, fee_in_cost in [
        ("keep", balance, old_rate, old_months, 0, 0),
        ("cash", balance, new_rate, new_months, fees, fees),
        ("financed", balance + fees, new_rate, new_months, 0, fees),
    ]:
        w = walk(principal, rate, n, horizon)
        cost = w["paid"] + D(cash_fee) + w["bal_at"] - D(balance)
        out[name] = {
            "emi": str(w["emi"].quantize(D("0.01"))),
            "cost": str(cost.quantize(D("0.01"))),
            "full": str((w["interest_full"] + D(fee_in_cost)).quantize(D("0.01"))),
            "full_exact": str((w["interest_exact"] + D(fee_in_cost)).quantize(D("0.0001"))),
            "periods": w["periods"],
        }
    return out


CASES = [
    (1000000, 9.5, 180, 8.5, 180, 25000, 36),
    (1000000, 9.5, 180, 8.5, 120, 25000, 36),
    (1000000, 9.5, 180, 8.5, 180, 0, 36),
    (1000000, 9.5, 180, 9.5, 180, 25000, 36),
    (750000, 11, 84, 9.25, 84, 15000, 24),
]

print(json.dumps([case(*c) for c in CASES], indent=1))
