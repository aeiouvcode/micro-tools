# Which tools are worth building: a shortlist with the evidence behind it

Written on the parent's instruction of 17 December 2026, after the factory reached roughly ninety seconds of
building per page: "a factory that can build a page in ninety seconds and does not know which page to build is
a machine pointed at nothing."

## What this evidence is, and what it is not

**It is:** who ranks on the first page for a query, read on 17 December 2026 from a search index. That is a
demand signal - a first page full of dedicated calculators means people search the query and someone thinks it
is worth ranking for - and it is also a competition signal: the same page says what you would have to beat.

**It is not search volume.** No keyword-volume source is reachable from this lane: Google Keyword Planner
needs an account, and the account would be the user's, not this lane's. So every claim below is about **who
ranks and what their pages are**, never about how many people search. Treat the ranking as a hypothesis to
check against a volume source before anyone spends a night on it.

## The five candidates, in the order I would build them

### 1. Loan payoff quote check - no Indian tool ranks at all

The query returns US consumer-finance pages: justia.com, helpwithmybank.gov, consumerfinance.gov, and not one
Indian bank or calculator. The page already exists here (`loan-payoff-quote-check.html`). What is missing is
not the tool but the framing: the page does not say, in the words a person types, what it answers ("is the
payoff amount my bank quoted me right?"), and that query is a document-check query, which is what this fleet
does better than a calculator site does.

- What a static tool can do honestly: recompute the payoff from the schedule the bank sent, show the interest
  and fee lines that do not follow, and refuse when the quote withholds a figure it needs.
- What it must refuse: any foreclosure-charge rule that varies by lender, and any "no charge" claim, which is a
  policy statement rather than arithmetic.

### 2. Payslip deduction check - thin competition, document intent

Ranking: omnivoo.com ("India Payslip Analyzer"), toolsflow.in ("Payslip Checker: Is Your Salary Slip
Correct? (PF, PT, TDS)"), then generic PF/ESI calculators. Two dedicated checkers on the first page is a thin
field, and this fleet already has `salary-slip-check.html` and `payslip-deduction-check.html`.

- The gap in the incumbents: they compute a payslip from inputs. The searcher usually has the payslip and asks
  the reverse question - is it right - which is the check shape this fleet is built for.
- What it needs: a per-state professional-tax table with a source per state, or an explicit refusal to guess a
  state's PT, which is the call the in-hand page already makes.

### 3. Notice-period recovery - the weakest field of the five

Ranking: shiftelio.com, hrmagix.com, zfour.in, worklegal.in, emplotec.com - all small HR-SaaS content pages,
no bank, no portal, no major tax site. The weakest first page of any query looked at, and
`notice-period-recovery.html` already exists with a critic score of 9.0 on it.

- The gap: every one of those pages computes a recovery from an assumed salary. None takes the settlement
  letter the reader actually has and checks the number against it.

### 4. Advance tax and 234C interest - real demand, and we are currently the weaker page

Six dedicated calculators rank, all labelled for the current assessment year: camohitmittal.com, industax.com,
mnbresearch.com, caakhilesh.in, taxassistonline.in, catrak.in. The query is clearly searched. And the page
built tonight deliberately does not compute the interest, which is the half people search for.

- The honest finding: the page is a good check and a weak competitor on that query. Either the month-count
  mechanic is read from an official source and the interest is computed, or the page should not be aimed at
  that query at all. No further page in this cluster until that is settled.

### 5. Gratuity, F&F settlement and electricity bills - crowded, build only with a wedge

Gratuity returns etmoney, leavecalc, everydaycalculation, dcpsol, salaryhub and taxsense. F&F returns five
HR-SaaS calculators. Electricity bills return five dedicated per-state sites. All three are crowded, and the
electricity one needs per-DISCOM tariff data with a source per state, which is a maintenance burden this lane
cannot honestly carry.

- A wedge exists for F&F and gratuity only in the same shape as the others: the reader has the letter, and the
  incumbents ask them to type numbers in instead. Worth a look after 1 to 3, not before.

## What I would do with this

Build nothing new for a week. Take the three pages that already exist - loan payoff, payslip check, notice
recovery - rewrite their titles and opening sentences around the query the person actually types, and measure
whether they rank at all. A page that exists and does not rank is a page whose framing is wrong, and that is
cheaper to test than a new tool is to build.

The one thing this evidence cannot tell us is volume, and the decision that needs it - whether the loan-payoff
query is big enough to matter - has to come from a source with numbers in it.
