#!/usr/bin/env python3
"""Independent oracle for the loan offer comparison, in exact decimal arithmetic.

Nothing here is shared with loan-offer.mjs: the payment comes from the annuity formula, the rate comes from
driving the loan balance to zero (not from a present-value bisection), and the yearly figure is (1+m)^12-1.
Prints JSON so tests/loan-engine.mjs can compare the page's numbers against these.

Run: python3 tests/loan-oracle.py
"""
import json
from decimal import Decimal as D, getcontext

getcontext().prec = 40


def emi(principal, annual_pct, months):
    r = D(annual_pct) / D(1200)
    if r == 0:
        return D(principal) / D(months)
    return D(principal) * r / (1 - (1 + r) ** -months)


def closing_balance(net, payment, monthly, months):
    balance = D(net)
    for _ in range(months):
        balance = balance * (1 + monthly) - payment
    return balance


def solve_monthly(net, payment, months, lo=D("1e-12"), hi=D("0.5")):
    for _ in range(400):
        mid = (lo + hi) / 2
        if closing_balance(net, payment, mid, months) > 0:
            hi = mid
        else:
            lo = mid
    return (lo + hi) / 2


def case(principal, annual_pct, months, fee):
    payment = emi(principal, annual_pct, months)
    net = D(principal) - D(fee)
    monthly = solve_monthly(net, payment, months)
    yearly = (1 + monthly) ** 12 - 1
    return {
        "principal": principal,
        "annualPct": annual_pct,
        "months": months,
        "fee": fee,
        "emi": str(payment.quantize(D("0.01"))),
        "net": str(net),
        "monthlyRate": str(monthly),
        "effective": str(yearly),
        "closingBalance": str(closing_balance(net, payment, monthly, months)),
    }


CASES = [
    (1000000, 9, 60, 20000),
    (1000000, 8.6, 60, 40000),
    (500000, 12, 36, 0),
    (2000000, 10.5, 240, 25000),
    (300000, 0, 12, 0),
]

print(json.dumps([case(*c) for c in CASES], indent=1))
