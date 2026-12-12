#!/usr/bin/env python3
"""Independent oracle for the invoice cash-now page, in exact decimal arithmetic.

Shares no code with invoice-cash.mjs: the advance, the fee, the reserve and the discount are computed from the
definitions, and the annualised figure is compounded from the cost over the funding period.

Run: python3 tests/invoice-oracle.py
"""
import json
from decimal import Decimal as D, getcontext

getcontext().prec = 40


def arrangement(face, advance_pct, days, rate_pct, block, mode, upfront, discount_pct):
    advance = D(face) * D(advance_pct) / 100
    units = D(-(-days // block)) if mode == "started" else D(days) / D(block)
    fee = D(face) * D(rate_pct) / 100 * units
    cash_today = advance - D(upfront)
    reserve = D(face) - advance - fee
    discount = D(face) * D(discount_pct) / 100
    discount_cash = D(face) - discount

    def annual(cost, cash, d):
        if cash <= 0:
            return "0"
        return str(((1 + cost / cash) ** (D(365) / D(d)) - 1))

    return {
        "cashToday": str(cash_today.quantize(D("0.01"))),
        "atCollection": str(reserve.quantize(D("0.01"))),
        "total": str((cash_today + reserve).quantize(D("0.01"))),
        "fee": str(fee.quantize(D("0.01"))),
        "factoringCost": str((D(upfront) + fee).quantize(D("0.01"))),
        "factoringAnnual": annual(D(upfront) + fee, cash_today, days),
        "discountCash": str(discount_cash.quantize(D("0.01"))),
        "discountCost": str(discount.quantize(D("0.01"))),
        "discountAnnual": annual(discount, discount_cash, days),
    }


CASES = [
    (100000, 80, 30, 2, 30, "started", 0, 0),
    (100000, 80, 45, 2, 30, "started", 500, 1.5),
    (100000, 90, 45, 1.5, 30, "daily", 0, 2),
    (500000, 75, 60, 2.5, 30, "started", 2000, 1),
    (250000, 85, 90, 1.75, 30, "daily", 0, 0.5),
]

print(json.dumps([arrangement(*c) for c in CASES], indent=1))
