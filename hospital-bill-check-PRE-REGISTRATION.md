# Pre-registration: hospital bill check

Written 12 December 2026, before `hospital.mjs` exists and before any page code. Nothing below is edited
after measurement; if a prediction misses, the miss stays in the table and the copy changes, not the
prediction.

## Why this document, and what it is not

The front door's promise is "check the document you were sent". The nine cards cover a credit card
statement, a deposit receipt, a payslip, an electricity bill, a foreclosure quote, a recurring deposit
passbook, a full-and-final settlement, a move-out statement and two money exports. The tenth should be
the highest-stakes itemised document an ordinary person receives and cannot check: a hospital bill.

It arrives at the worst possible moment, it is itemised in a vocabulary nobody outside a billing
department uses, and its arithmetic is checkable without knowing any medicine: a line is a quantity
times a rate, the lines add to a subtotal, tax is charged on something, a discount is applied, a deposit
is credited, and a balance is due.

**What this tool does not do, decided now.** It does not decide whether GST applies to a service, which
rate applies, or whether a charge is medically justified. It takes the rate the bill states and checks
the arithmetic the bill did with it. This is the same line the electricity bill check draws, in the same
words: the page states arithmetic, the hospital states the tariff. A tool that guessed at the law would
be wrong in a way that costs somebody money at the worst moment of their year.

## What "done" means

Graded side by side against the best online alternative, on the same questions, at the same viewport.
The bar is the lane's: **overall 9.5 or better with no axis below 9.** Authority stays at 3 and is
tracked, not gated.

| Axis | What a 9 or better requires |
| --- | --- |
| Arithmetic correctness | 0 mismatches against an independent implementation, 0 bills whose lines fail to add to their own subtotal |
| Coverage of the document | line items, package rates, discount, tax on the stated base, deposit or advance credit, balance due, all in one verdict |
| The artefact | a statement that is readable in WhatsApp, carries the tool URL, and can be forwarded without the page |
| Input handling and errors | every invalid path gets its own inline message and clears the verdict |
| Mobile layout at 320 and 390 | nothing clips, no sideways scroll, amounts never collide |
| Weight and requests | one file, one request, no other origin, under 60 KB raw |
| Privacy | nothing typed leaves the page; no storage; no third party |
| Explaining the arithmetic | every line shows its own derivation, in the page and in the forwarded text |
| Output you can use | one button, plain text, ready to paste |
| Accessibility | 0 unnamed controls, headings in order, contrast measured on every pair used |
| Authority and provenance | 3, tracked, not gated |

## The model, fixed before code

Inputs, all typed by the reader, no defaults except the currency:

- currency (₹, $, €, £), hospital name (free text, optional), the bill's number or date (optional).
- **lines**: any number of rows, each a description, a quantity, and a rate. A package line is a line
  with a quantity of days and a per-day rate; nothing special is needed for it.
- **discount**: an amount, optional, with the sign the reader chooses (a discount reduces, a surcharge
  adds).
- **tax**: a percentage and the base it is charged on, chosen by the reader from the two the bill can
  state: the whole subtotal, or only the lines the reader marks as taxable. The page says plainly that
  the bill decides which, and that this page does not.
- **already paid**: a deposit or advance, optional.
- **printed total**: the figure the bill states as due, optional. Absent is absent, never zero.

Derived: each line total (quantity × rate, rounded half-up to the paisa), the subtotal (the sum of the
line totals), the tax (half-up on the chosen base), the net (subtotal + tax − discount − already paid),
and the verdict against the printed total.

## The rounding policy, decided now and measured

Money is held in integer paise, not floats, and every line is rounded once, half-up, at the line. The
net is the sum of the displayed figures, so the statement adds up in front of a billing clerk: the
columns are what a person adds, and a statement whose columns do not add is worse than one that rounds
each line. P1 measures that the sum of the displayed lines equals the displayed net in every case.

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | The displayed lines sum to the displayed net, over 20,000 random bills | 100%, 0 exceptions |
| P2 | Every line total equals quantity × rate rounded half-up to the paisa, 20,000 bills | 0 mismatches |
| P3 | Subtotal, tax, net and verdict reproduce from an independent Python `Fraction` implementation, 20,000 bills | 0 mismatches above ₹1 |
| P4 | A bill whose printed total contradicts its lines reads DIFFERS and names both figures in one sentence | every such case, measured on the page |
| P5 | The one-rupee boundary: exactly ₹1 out reads MATCH with the rounding stated in words; ₹5 out reads DIFFERS | both, measured |
| P6 | A bill with no printed total reads as absent, never as a contradiction | every such case |
| P7 | Every invalid path (empty quantity, letters in a rate, a discount larger than the bill, a tax rate outside 0–100) gets its own inline message and clears the verdict | all paths |
| P8 | One file, raw / gzip -9 / brotli -q11 | raw under 60 KB, brotli under 25 KB, 1 request, 0 other origins |
| P9 | The copied statement contains the tool URL, every line label, the net and nothing the reader did not type or derive | 100% of cases checked |
| P10 | Date and money arithmetic is UTC-only and deterministic: identical results under TZ=UTC, Asia/Calcutta and America/Los_Angeles | identical |
| P11 | Accessibility: unnamed controls, heading order, contrast on every pair used | 0 unnamed, in order, all pairs ≥ 4.5:1 |

## The prediction this tool cannot make, and will not pretend to

**I do not know what fraction of real hospital bills fail this check, and I will not put a number on it.**
Estimating it would need a corpus of real bills, which I do not have and will not fabricate, and a
number invented here would be the exact kind of plausible-but-wrong claim this lane exists to avoid. If
a corpus ever exists, the measurement replaces this paragraph; until then the tool ships with the claim
it can support, which is that it names both figures when a bill's own lines disagree with its own total.

## Abandon conditions, decided now

1. **If the statement cannot be made to add up.** If the displayed lines do not sum to the displayed net
   in every measured case, the itemised design is wrong and the tool does not ship a statement that does
   not add up. It is abandoned rather than tuned.
2. **If the best online alternative already does it.** If a live tool already checks an itemised hospital
   bill's arithmetic from the reader's own numbers, there is no gap and the build is abandoned.
3. **If an independent oracle cannot reproduce the arithmetic.** Abandon rather than ship arithmetic only
   one implementation agrees with.
4. **If the tool would have to decide whether a charge or a tax rate is lawful.** It must not, and a
   design that needs it is abandoned rather than hedged.

## What would make this tool a failure, beyond the abandon conditions

- A verdict that reads as an accusation. Most differences will be a package rate charged for days not
  stayed, a tax base the bill states differently from the one typed, or a deposit posted twice. The
  copy names the difference and the question to ask; it does not say the hospital is cheating.
- A jurisdiction claim. The page does no law: it says the bill and the hospital's tariff decide what is
  owed, and that this page only does the arithmetic on what the reader enters.
- A statement that needs the page to be understood, so forwarding it loses its meaning.

## What lands when the page lands

A tenth card on the front door, so `tests/index-cards.mjs` gains an entry and `fleet.html`'s count moves
36 -> 37; `tests/fleet-count.mjs` fails until both are updated in the same commit, which is the gate
working as intended. The page also needs its own PRE-REGISTRATION (this file), a page gate driving the
DOM, a 5,000-case crosscheck against the oracle, and its source ZIP in the private backup repo in the
same run it is built.
