# The hub's plain list: does each name still say what the tool does

Started and finished 12 December 2026, on the 27 entries in the plain list under the nine cards.

**A tool called one thing that now does another is worse than a missing tool**, because it costs trust
in the nine that are right. The nine cards were reviewed when the hub was rebuilt; the 27 below had not
been looked at since they were listed.

## Method, fixed before looking at any entry

For each entry, read four things off the page itself, not off the hub: the `h1`, the subtitle, the
input labels and the result ids. Then judge the hub label against what the page actually computes and
displays. A name is wrong when a reader who clicked it would get something other than what the name
promised; a name is merely thin when the page does less than the name implies but nothing a reader
would be misled by.

Rendered text, not source: the front door has shipped a literal `&amp;` to readers before, and
`tests/index-cards.mjs` reads `textContent` for that reason.

## What was found

Three names changed, one description fixed, three examined and kept with the reason recorded, and one
decision left open rather than guessed.

| Page | Hub label | Page h1 | Subtitle | Judgement |
| --- | --- | --- | --- | --- |
| `compound-interest.html` | Compound Interest Calculator | Compound Interest Calculator | Principal, compounding frequency, optional monthly addition. | **kept** - the name is what it computes: a compound-interest calculator, with the frequency and the optional monthly addition stated in the subtitle |
| `emi-calculator.html` | EMI Calculator | EMI Calculator | Home, car or personal loan. Results update as you type. | **description fixed** - the name is right; the meta description promised "total payment" and the page shows EMI, principal, total interest and the schedule, so the promise was removed |
| `emi-prepayment.html` | EMI prepayment calculator | EMI prepayment calculator | Compare keeping your EMI with lowering it after one part-payment. | **kept** - the page compares keeping the EMI with lowering it after one part-payment, which is what the name says |
| `loan-effective-rate.html` | Loan effective-rate calculator | Loan effective-rate calculator | See how an upfront fee changes the cost of a fixed-EMI loan. | **kept** - it solves the effective annual rate from net proceeds and the EMI, which is the name |
| `sip-calculator.html` | SIP Calculator | SIP Calculator | Monthly SIP, expected return, years. Results update as you type. | **kept** - monthly SIP in, future value and gain out |
| `swp-planner.html` | SWP withdrawal planner | SWP withdrawal planner | See how a fixed assumed return and withdrawals affect your balance. | **kept** - a withdrawal plan with a rising withdrawal, which is a planner |
| `xirr-cagr.html` | XIRR & CAGR calculator | XIRR & CAGR calculator | Annualized returns for uneven deposits and simple growth. | **kept** - it computes both, on uneven flows and on a start and end value |
| `in-hand-salary-manual.html` | In-hand salary calculator | In-hand salary calculator | Reconcile annual CTC to payslip cash using your own components. | **kept** - CTC to monthly cash from the reader's own components; "manual" is honest because the reader types the components |
| `hra-exemption.html` | HRA exemption calculator | HRA exemption calculator | Estimate Section 10(13A) exemption under the old tax regime. | **kept** - Section 10(13A) exemption under the old regime, as the subtitle says |
| `india-income-tax-ay2026-27.html` | Income tax: FY 2025-26 (AY 2026-27) | Income tax: FY 2025-26 (AY 2026-27) | Compare old and new regimes for FY 2025-26 ordinary income. | **renamed** - the label named an assessment year that ended on 31 March 2026; the page computes FY 2025-26, so the label now names the financial year it computes and keeps the AY for search |
| `gst-calculator.html` | GST Calculator | GST Calculator | Add GST to a base price, or pull it out of a final bill. | **kept** - adds tax to a base or pulls it out of a gross, at the rates in force |
| `household-split.html` | Household split statement | Household split | One month's rent and shared bills, split by the days each person was a | **kept** - the hub says "statement" and the page's h1 says "Household split"; the page does produce a statement, so the two say the same thing |
| `rent-proration.html` | Rent proration calculator | Prorate rent three ways, to the exact cent |  | **kept** - the h1 is a slogan ("Prorate rent three ways, to the exact cent") and the hub label is the name; the tool prorates rent, so the label is the accurate one |
| `json-formatter.html` | JSON Formatter & Validator | JSON Formatter &amp; Validator | Paste JSON, pick an action. Errors show the exact line and column. | **kept** - formats, validates and minifies JSON, all three |
| `json-pointer.html` | JSON Pointer resolver | JSON Pointer resolver | Find a value inside JSON using an RFC 6901 pointer. | **kept** - resolves an RFC 6901 pointer |
| `json-schema-validator.html` | JSON Schema validator (2020-12 subset) | JSON Schema validator (2020-12 subset) | Check JSON data against a carefully scoped 2020-12 subset, locally. | **renamed** - it validates a scoped 2020-12 subset and said so only in the title and below the fold; the label now carries the scope, in the one place a reader decides whether to click |
| `base64-tool.html` | Base64 Encode & Decode | Base64 Encode &amp; Decode | Unicode-safe - Hindi, emoji and Chinese survive the round trip. | **kept** - encodes and decodes, Unicode-safe |
| `myers-diff.html` | Myers text diff | Myers text diff | Compare line changes without sending either text anywhere. | **kept, examined** - checked that it is not a renamed line diff: the engine carries the V array and the trace stack of Myers, so the name is the algorithm it runs |
| `word-counter.html` | Word Counter | Word Counter | Paste or type below. Counts update as you type. | **kept** - counts words, characters, sentences and reading time |
| `age-calculator.html` | Age Calculator | Age Calculator | Calendar age, with the date convention shown below. | **kept** - calendar age with the date convention stated |
| `working-days-custom.html` | Working days calculator | Working days calculator | Count business days using your actual weekly off-days and holidays. | **kept** - counts business days against the reader's own off-days and holidays |
| `cron-next-runs.html` | Cron next-run preview | Cron next-run preview | Preview a five-field cron schedule in your local time zone. | **renamed** - it lists the next run times in local time and never decomposes the expression, and its own subtitle already said "Preview"; the label now says preview too |
| `bmi-calculator.html` | BMI Calculator | BMI Calculator | Adult BMI screening, with WHO categories and Asian action points. | **kept** - adult BMI with WHO bands and Asian action points |
| `percentage-calculator.html` | Percentage Calculator | Percentage Calculator | Pick a mode, enter two numbers, get the answer instantly. | **kept** - four percentage modes, which is the name |
| `unit-converter.html` | Unit Converter | Unit Converter | Nine categories, exact factors, results as you type. | **kept, examined** - the subtitle claims nine categories and the table carries nine (length, mass, temperature, volume, area, speed, time, data, pressure) |
| `check-digit.html` | Check digit calculator | Check digit calculator | Generate and check GTIN, ISBN-13 or IMEI numbers. | **kept, examined** - it covers GTIN, ISBN, IMEI, EAN, UPC and Luhn while its subtitle names three: an under-sell, not a misname, and an under-sell costs a reader nothing they can be misled by |
| `password-generator.html` | Password Generator | Password Generator | Cryptographically random, with the math shown honestly. | **kept** - cryptographically random with the entropy shown |

## Changed, in this commit

- **cron-next-runs**: "Cron next-run parser" -> **"Cron next-run preview"**, in the hub, the page's `h1`
  and its `<title>`. It lists the next run times; it never decomposes the expression. Its own subtitle
  already said "Preview", so the hub was the only place still claiming a parser.
- **json-schema-validator**: "JSON Schema validator" -> **"JSON Schema validator (2020-12 subset)"**, in
  the hub, the `h1` and the footer label table. The page's own `<title>` and meta description already
  said "2020-12 Subset"; the hub label was the one place that did not, and it is the one place a reader
  decides whether to click.
- **india-income-tax-ay2026-27**: "Income tax: AY 2026-27" -> **"Income tax: FY 2025-26 (AY 2026-27)"**,
  in the hub, the `h1` and the `<title>`. AY 2026-27 ended on 31 March 2026 and the page computes FY
  2025-26; the label named the assessment year a reader would read as the current one.
- **emi-calculator**: the meta description promised "monthly EMI, total interest, total payment and a
  year-wise amortization breakdown". The page shows the monthly EMI, the principal, the total interest
  and the schedule, and no total payment: its second figure is labelled `Principal` and is set from the
  loan amount. The description now lists what the page shows.

## Examined and left alone, with the reason

- **myers-diff**: the engine carries the V array and the trace stack, so it really is Myers.
- **check-digit**: six schemes (GTIN, ISBN, IMEI, EAN, UPC, Luhn) against a subtitle that names three.
  An under-sell, not a misname.
- **unit-converter**: the subtitle says nine categories and the table has nine.
- **household-split** and **rent-proration**: hub label and `h1` differ in wording, not in substance.

## Left open, for the owner rather than for me

The tax page computes a year that has ended. Naming it honestly is not the same as making it useful:
adding FY 2026-27 is a content change that needs a citation for that year's slabs and rebates, not a
rename. It is recorded here and not done. He is away and asked not to be contacted, so nothing is
asked of him; the option waits for his return.

## The gate that keeps this true

`tests/index-cards.mjs` now pins all 36 names - the nine cards with the document each takes, and the 27
plain entries in order - and is in the runner. Renaming anything on the front door means changing that
file in the same commit, which is the point: the table is the record of what the front door says,
reviewed against the page rather than copied out of it.
