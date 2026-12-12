# Reach: why 37 live tools have never been crawled

**The finding in one line: the account already has an indexed GitHub Pages site (EDGE//AI), so the missing
ingredient for these tools is one link from something already crawled, and the shortest such link is one he
controls.**

Measured 12 December 2026. Nothing here was submitted anywhere, listed anywhere or posted anywhere.

## What is actually true today

- 37 tool pages are live at https://aeiouvcode.github.io/micro-tools/ and every one is measured by the suite.
- **None of them is in a search index.** `site:aeiouvcode.github.io` returns only EDGE//AI. The exact-path query
  returns the account profile, EDGE//AI, and a different person's tools site.
- The repository page `github.com/aeiouvcode/micro-tools` is public and reachable, and is not indexed either.
- Two of 37 pages were checked against the question each answers; neither ranks. The income-tax query returns
  banks, cleartax and microtools365.com.
- There is no analytics of any kind on any page, by design, because every page promises no tracking.

So the honest state is not "no traffic". It is "not in the index", which is one step earlier and worse: a page
that is not indexed cannot be found by anyone who was not handed the link.

## The comparison that settles the mechanism

| | this repo | 8-321/micro-tools | aeiouvcode/edge-ai |
| --- | --- | --- | --- |
| Pages site indexed | **no** | yes | **yes** |
| repository page indexed | **no** | yes | yes |
| README | **none (404)** | links its site twice | yes |
| repository topics | **none** | 8 | 5 |
| inbound link from an indexed third party | **none found** | capafy.ai, twice | not checked |
| `sitemap.xml` / `robots.txt` | added 12 Dec | **both 404** | not checked |
| created | 2026-09-29 | 2026-11-19 | 2026-09-19 |
| stars / forks / homepage field | 0 / 0 / none | 0 / 0 / none | 0 / 0 / none |

The sitemap was not their mechanism, because they have none. Age, stars, forks, the homepage field and Pages
being enabled are identical or favour this repo, so none of them explains it. What separates the indexed sites
from this one is **links and metadata**: a README that links the site, repository topics, and at least one
inbound link from a page that is already crawled.

The decisive row is the last two: the same account, the same host, the same Pages setting, one project indexed
and one not. The host is crawlable and the account is known.

## The mechanism, generally

A crawler reaches a page by following a link from a page it has already crawled. Nothing links to these tools,
so nothing crawls them. Once **any one** of his pages is indexed, it can lift the others by linking to them.

**Proposed, not built (it is a change to every public page and it sits under the hold): a cross-link block in
the footer of every Pages project, generated from a single project list, asserted the same way the sitemap is -
every project appears once, every link resolves, regeneration is byte-identical.** That turns one indexed page
into a source of inbound links for the whole fleet, which is the difference between 37 orphan pages and a
linked network.

## Three things, one minute each, all his

1. **Apply the staged README and the topics.** The README is generated from the front door and staged on the
   branch (`README.md`, produced by `node tests/readme.mjs`). The topics are in `topics.txt`, one per line, to
   paste into the repository's About panel. EDGE//AI carries five and is indexed; this repo carries none. This
   is the same lever, and it is the only copyable part of the 8-321 answer that needs no third party.
2. **Add the cross-link block when the hold lifts.** One generated footer, every project pointing at the others.
   EDGE//AI is already indexed and he owns it, so a link from there is an inbound link from a crawled page
   needing nobody's permission.
3. **Choose on analytics.** Any on-page measurement changes the "no tracking" promise on 37 pages, so the choice
   is his: cookieless aggregate analytics with a third-party request, or no analytics and only the owner-only
   repository traffic that touches nothing.

## The tools compared to what currently ranks, 12 December 2026

Three tools chosen for the highest plausible search volume in this niche, each compared against the page that
currently ranks first for its query, on substance: inputs, outputs, explanation, worked example and edge cases.
Read in a 390 px headless browser so the counts are of what a visitor actually gets, not what the markup holds.

### 1. EMI calculator - ours vs icicidirect.com/calculators/emi-calculator (rank 1)

| | ours | theirs |
| --- | --- | --- |
| inputs | loan amount, annual rate, term in years | three sliders, same three figures |
| outputs | monthly EMI, total interest, total payment | monthly EMI (and the totals behind the sliders) |
| month-by-month schedule | **yes, a full amortisation table** | **none: zero tables on the page** |
| worked example | no | yes |
| explanation | "How EMI is calculated" and "Is this exact?" | formula, uses, how-to, example, types of EMI calculator, factors, benefits: about 2,000 words |
| edge cases named | rounding and exactness stated | not stated |
| commercial friction | none | mobile number and two consent checkboxes beside the result, plus account prompts |

**Verdict: better on substance, worse on explanation breadth.** The specific thing that makes the difference is
the amortisation schedule. Someone checking a bank's EMI needs the month-by-month split, and the page that ranks
first for the query does not have one at all. What they have that we do not is a worked example and an FAQ, and
their page is 2,000 words to our one screen.

### 2. GST calculator - ours vs taxguru.in/tools/gst-calculator (rank 1)

| | ours | theirs |
| --- | --- | --- |
| inputs | one amount, one rate, add or remove | **multi-line invoice**: item, qty, price per unit, discount, GST rate, cess per cent, plus round-off |
| place of supply | the CGST/SGST/IGST split is explained | **a select: same state, same UT, different state or import/export/SEZ**, driving which heads are charged |
| rates offered | the slabs registered in rates.json | 0, 0.25, 1.5, 3, 5, 12, 18, 28 per cent plus cess |
| outputs | base, tax, total | per-line and total, with CGST/SGST or IGST named |
| copy the result | no | yes, "Copy result" |
| explanation | "Add vs remove GST", "CGST, SGST and IGST" | formulas, how to use, current rates, seven FAQs, official references |

**Verdict: worse, and not by a little.** The specific gap is the multi-item invoice with discount and cess. A
shop invoice has several lines at several rates, and ours cannot represent one. This is the one of the three
where a visitor arriving from search would go back and click the next result.

### 3. Income tax FY 2026-27 - ours vs cleartax.in (rank 1) and incometax.gov.in (rank 2)

| | ours | theirs |
| --- | --- | --- |
| inputs | gross income, old-regime deductions, new-regime deductions | a guided breakdown: salary components, HRA, Chapter VI-A, and for the department's own calculator the full return |
| outputs | both regimes side by side, taxable income, the lower estimate, a component table | both regimes, and a filing path |
| provenance | **the Act, the section, the gazette date, read on a stated date** | "updated in line with the Union Budget 2026-27", no section or gazette citation seen on the page |
| marginal relief | explained and computed, with the range it applies over | in the FAQ |
| above Rs 50 lakh | **refused, with the reason** | computed with surcharge |
| worked example | no | yes |

**Verdict: better on provenance and honesty, worse on input coverage.** A visitor who does not already know their
total old-regime deductions cannot use ours; ClearTax walks them through the components that make it up. Ours is
the only one of the three that states which instrument each figure comes from and when it was read, and the only
one that refuses rather than guesses above the surcharge line.

### What the comparison says about the entry point

The top three results for all three head queries are brands: icicidirect, axis, groww; taxguru, bajajfinserv,
razorpay; cleartax, the department itself, zoho. A new site will not take "EMI calculator" from them. The tools
in this fleet that a brand site does not answer at all are the specific ones: the salary slip check that writes a
letter to payroll, the move-out settlement with its pre-registration, the hospital bill that recomputes a
printed total. Those are the pages where a search visitor has no brand alternative, and the GST gap above is the
clearest case of a page that should not be sent traffic until it can handle an invoice with more than one line.

## Which tools answer a question no brand answers, 12 December 2026

Method: for each tool, the question it answers, searched on 12 December 2026, top three domains recorded.
"Brand holds it" means the top three are banks, regulators, government bodies or established calculator
utilities. "Open" means the top three are small sites, SaaS vendors or pages that do not answer the question at
all, which is where a link is worth having.

| tool | query | top three | brand holds it |
| --- | --- | --- | --- |
| age-calculator | age calculator | rapidtables, calculatorsoup, almanac | yes |
| base64-tool | base64 encode decode | freeformatter, base64.run | yes |
| bmi-calculator | BMI calculator | cdc.gov, nhlbi.nih.gov, nhs.uk | yes |
| check-digit | check digit calculator GTIN ISBN | gs1.org, barcodez | yes |
| compound-interest | compound interest calculator | investor.gov, nerdwallet | yes |
| credit-card-interest-check | credit card interest calculation statement | consumerfinance.gov, usbank, nerdwallet | yes, US |
| cron-next-runs | cron expression next run times | tick.clawhard, cronjobpro, epochmill | **open** |
| csv-money-reconciliation | reconcile bank statement CSV | refinata, reconcileiq, bankreconciliationtool | **open**, SaaS vendors, no calculator |
| deposit-maturity-check | fixed deposit maturity calculator | hdfc, icici, mahindrafinance | yes |
| electricity-bill-check | electricity bill calculation check | thediscombill, ebbillcalc | **open** |
| emi-calculator | EMI calculator | icicidirect, groww, axis | yes |
| emi-prepayment | EMI prepayment calculator | groww, kotak, icici | yes |
| full-and-final-settlement | full and final settlement calculation | zimyo, fininvo, hrms | **open** |
| gst-calculator | GST calculator India | razorpay, bajajfinserv, gstcalc | yes |
| hospital-bill-check | hospital bill check charges | cms.gov, medlineplus | **open**, no page answers "check my bill's arithmetic" |
| household-split | split household expenses calculator | toolvito, myutilitysuite, crunchcalcs | **open** |
| hra-exemption | HRA exemption calculator | cleartax, taxguru, zoho | yes |
| in-hand-salary-manual | in hand salary calculator | cleartax, etmoney, taxguru | yes |
| india-income-tax-ay2026-27 | income tax calculator FY 2026-27 | cleartax, incometax.gov.in, moneycontrol | yes |
| json-formatter | JSON formatter validator | json-formatter.org, jsonformat | yes |
| json-pointer | JSON pointer resolver | jsonic, jg-rp, hyperjump | **open** |
| json-schema-validator | JSON schema validator | jsonschemavalidator.net, ajv | yes |
| loan-effective-rate | loan effective interest rate calculator | bsp.gov.ph, omnicalculator | yes |
| loan-payoff-quote-check | loan payoff quote check | helpwithmybank.gov, usbank, chase | yes, US |
| move-out-settlement | move out settlement calculation rent | rentpackage, digitaltenant, landlordsoftware | **open** |
| myers-diff | text diff tool | diffchecker, rapidtables | yes |
| password-generator | password generator | bitwarden, 1password | yes |
| payslip-deduction-check | payslip deduction check PF | epfindia, livemint, salarytruth.in | **open**, a competitor does this and no brand does |
| percentage-calculator | percentage calculator | calculatorsoup, mathsisfun | yes |
| recurring-deposit-maturity-check | recurring deposit maturity calculator | icici, hdfc, bankofbaroda | yes |
| rent-proration | rent proration calculator | zillow, proratecalculator | yes, US; open for India |
| sip-calculator | SIP calculator | sebi, etmoney, moneycontrol | yes |
| swp-planner | SWP calculator | hdfcfund, kotakmf, zerodha | yes |
| unit-converter | unit converter | convertunits, unitconverters | yes |
| word-counter | word counter | grammarly, rapidtables, quillbot | yes |
| working-days-custom | working days calculator | timeanddate | yes |
| xirr-cagr | XIRR CAGR calculator | noemawealth, financialcals, monkcapital | **open**, small sites only |

**Where the link effort goes: 11 of 37, which became 9 after the demand check below removed two.** cron next runs, CSV reconciliation, electricity bill check, full and
final settlement, hospital bill check, household split, JSON pointer, move-out settlement, payslip deduction
check, rent proration for India, XIRR and CAGR. The other 26 are held by a bank, a regulator, a government body
or an established utility, and a new site does not take those queries.

**What that means for the build order:** the GST page is the one page compared tonight that is worse than what
ranks for a brand-held query, so it is the lowest-value place to spend the next hour. The eleven above are where
a visitor has no brand alternative and where the same hour buys reach.

### Two differentiators worth one line each on the pages

- **No mobile number, no consent checkboxes, no account.** The page that ranks first for the EMI query puts a
  number capture and two consent checkboxes beside the result. Stating that ours asks for nothing is a fact about
  this page, not a claim about theirs.
- **"We will not compute what we cannot cite."** The income tax page refuses above Rs 50 lakh because it does not
  compute surcharge, while the rank-1 competitor computes above that line with no citation on the page. That
  sentence is stronger than any claim about accuracy, and it is already true here.

## Do people actually ask these eleven questions? 12 December 2026

"No brand answers it" has two readings: nobody has bothered, or nobody is asking. This is the check between
them. For each of the eleven, the top three results for its query, and what the shape of those results says.
Verdict vocabulary: **asked** means something other than a product is answering it - a newspaper explainer, a
regulator's consumer guidance, a forum - which is evidence people type the question. **product-contested** means
three small products and no explainer: commercial demand exists, and so does competition. **informational** means
the results are reference documentation, so the query is someone learning rather than someone needing a tool.

| tool | top three on 12 Dec | what that shape says |
| --- | --- | --- |
| payslip-deduction-check | epfindia passbook, livemint "Salary slip shows PF deduction, but is the full amount reaching your EPF account", salarytruth.in | **asked.** A national business newspaper wrote the explainer, the regulator holds the data, and one competitor serves the question. No brand tool does. |
| hospital-bill-check | cms.gov, medlineplus (on the head query); on "check hospital bill errors India": indianexpress "Is your hospital overbilling you? 7 charges to check before you pay", billbodyguard.com, jaanch.app | **asked, and the head query was the wrong one.** The Indian Express explainer plus two dedicated Indian products. Demand is real and contested; the query to judge it on is "check hospital bill errors India", not "hospital bill check charges". |
| electricity-bill-check | thediscombill "Check My Electricity Bill - Upload & Recompute It", ebbillcalc "for Every Indian State", utilityratecalc | **asked.** A direct Indian competitor doing the recompute, plus a state-by-state calculator. Same concept, already served. |
| full-and-final-settlement | zimyo, fininvo, hrms.lumoslogic - all India HR vendors | **product-contested.** Three vendors built calculators for it, which is a demand signal from people who sell to the askers. |
| rent-proration | domvio.in, seturent.com, tryledgermate.in - all Indian | **product-contested.** Three Indian calculators. |
| xirr-cagr | dev3.tech, monkcapital.xyz, noemawealth.in | **product-contested.** Three small Indian tools, no authority among them. |
| household-split | toolvito, myutilitysuite, crunchcalcs | **product-contested.** Three small global calculators. |
| cron-next-runs | tick.clawhard, epochmill, cronjobpro | **product-contested.** Three developer tools, a query developers type constantly. |
| csv-money-reconciliation | refinata, reconcileiq, bankreconciliationtool | **product-contested.** Three SaaS products, aimed at businesses rather than individuals. |
| move-out-settlement | digitaltenant, rentpackage, landlordsoftware | **product-contested, wrong geography.** UK and US property SaaS. Nothing Indian. |
| json-pointer | jsonic article, JSON P3 docs, hyperjump docs | **informational.** These are reference pages, not tools. Someone is learning the syntax, not solving a task. The weakest of the eleven as a tool. |

### What this changes about the order

The eleven are not eleven equal opportunities. Three carry evidence that people ask the question in a form a
product can answer, and they are the ones to build first:

1. **Payslip deduction check.** The strongest signal in the fleet: a Livemint explainer about exactly this
   question, the EPFO passbook as the data source, one competitor, and no brand tool. It also shares an engine
   with the salary slip work already built.
2. **Hospital bill check**, judged on "check hospital bill errors India": a national newspaper explainer and two
   dedicated Indian products. Contested, but the demand is documented rather than inferred.
3. **Electricity bill check.** A direct Indian competitor already recomputes an uploaded bill, which validates the
   concept and sets the bar.

The remaining six are product-contested with no explainer, after removing move-out settlement on geography and JSON pointer as informational: demand is inferred from vendors having built things,
which is weaker evidence than a newspaper writing about it. JSON pointer is informational and is not a tool opportunity at all, and move-out settlement is a UK and US
question with no Indian askers, so neither belongs on the list: the eleven are nine.

**One correction to the previous section, kept rather than quietly edited:** the earlier table called the hospital
query open. On the head query it looked open because the results were US Medicare guidance; on the query people
actually type it is contested by two Indian products. The lesson is the one this lane keeps relearning - the
query is part of the measurement, and a page judged on the wrong query is judged on nothing.

## The payslip page against salarytruth.in, 12 December 2026

The query has one competitor and no brand, and a national business newspaper has already explained the question,
so demand is established. That does not make our page better than the one that answers it. This is the
comparison, read in a 390 px browser on the pages as served.

### What the competitor does

salarytruth.in/payslip.html, "Payslip Decoder: Check TDS, PF & HRA on Your Salary Slip". Nine fields: basic
salary, HRA received, special allowance, LTA, PF deducted, TDS deducted, professional tax, net pay received, and
a rent checkbox for HRA exemption. It checks that the components add up to net pay, checks the PF figure, checks
HRA against rent, and checks TDS against tax. The page carries a worked example ("Reading a 1 lakh payslip"), a
"what this checks" section, an "if something looks wrong" section and an FAQ. It sits inside a suite of about
twenty salary tools, including a payslip comparison for month-to-month changes.

### What ours does

payslip-deduction-check.html. Fifteen fields, and they are statutory rather than descriptive: gross wages, the PF
wage base, the PF rate, the PF ceiling if the payslip applies one, the rounding convention, the EPS rate and cap,
ESI wages, the ESI ceiling and rounding, the employer's PF admin and EDLI rates, other deductions, employer name,
month and currency. It recomputes the PF, the EPS share taken out of the employer's contribution, the ESI
employee and employer figures, and the employer's own lines, and prints a statement of every figure with the rate
it used.

### The difference, stated precisely

| | ours | theirs |
| --- | --- | --- |
| PF at the employee rate | yes, to the paisa, with a ceiling and a rounding choice | yes, at the rate on the slip |
| **EPS split out of the employer's 12 per cent** | **yes, with the 8.33 per cent share and its cap** | no |
| **ESI employee and employer, with the wage ceiling and the rounding rule** | **yes** | no |
| **EDLI and PF administrative charges** | **yes** | no |
| the employer's own lines | yes | no |
| HRA exemption against rent | no | **yes** |
| TDS against tax | no | **yes** |
| does the slip's arithmetic add up to net pay | other deductions are taken, net pay is not | **yes** |
| worked example | no | **yes** |
| FAQ | no | **yes** |

**Verdict: not a commodity, and the difference lands exactly on the question the newspaper explained.** The
Livemint headline is "Salary slip shows PF deduction, but is the full amount reaching your EPF account" - that is
a question about the employer's share and the diversion into EPS, and it is the one thing this comparison shows
ours doing and theirs not doing. Theirs checks the employee's 12 per cent; ours checks where the employer's 12
per cent went.

**And the honest other half:** theirs does two things ours does not - HRA against rent, and TDS against tax - and
it has a worked example and an FAQ that ours lacks. A reader whose question is "is my TDS right" is better served
there today.

### What that means for the build

The page is worth having, and the work that would make it clearly better is narrow: add the net-pay check (the
components against net pay, which needs one more field and is the same arithmetic we already do), and add a worked
example of the EPS diversion, because that is the case the newspaper wrote about and the case the page is uniquely
placed to answer. HRA and TDS belong to the salary slip page's engine, not this one, and the two pages should
point at each other rather than one trying to do both.

### The criterion this lane now uses

**A newspaper explainer is stronger evidence of demand than three vendors having built something.** Vendors build
on guesses about what people want; a national business paper writes an explainer about the questions its readers
send in. Where a query has an explainer and a competitor, the comparison above is the test before building.

## The hospital bill check, rejudged on the corrected query, 13 December 2026

The earlier note said this was the second-strongest signal in the fleet, judged on "check hospital bill errors
India". That was right about the query and too kind about the field. Read today, the top ten for that query are
two dedicated Indian products, a national newspaper explainer, and a crowd of content pages.

### What is actually there

| rank | result | what it is |
| --- | --- | --- |
| 1 | billbodyguard.com/in/ | Free AI scan of an uploaded itemised bill: package-rate overruns, repeated pharmacy and consumable entries, room-rent-linked charges, insurer and TPA deductions. Paid Dispute Pack at ₹149 per bill: draft letter to the billing desk, draft insurance appeal, phone script. |
| 2 | indianexpress.com | "Is your hospital overbilling you? 7 charges to check before you pay" - the explainer that made this query look open. |
| 3 | jaanch.app/medical-bill-audit | Free upload audit against three public datasets: NPPA ceiling prices under DPCO 2013, CGHS procedure rates, the IRDAI non-payable list. Thirteen deterministic rules including duplicate lines, room-days against the stay, quantity x rate arithmetic, consumable overuse. Every flag cites the notification, and the page states that no AI judgment decides a flag. |
| 4 | billbodyguard.com/in/hospital-bill-errors/ | The same vendor's explainer page, competing for the query in its own right. |
| 6 | billokay.com | A 24-check overcharge checklist and a bill tool. |

Also present: moraph.org's reading-a-medical-bill handout, healthsamadhan, doctorrating, nyvo, nimaraa,
vidyoday. Six of the ten are guides rather than tools, which is demand evidence; three are products.

### What ours does, and what that makes it

hospital-bill-check.html checks the bill's own arithmetic: each charge as quantity times rate, the lines adding
to the subtotal, tax on the base the bill uses, the discount, the deposit, and the balance against the total the
bill printed, then a letter carrying every figure. It does not judge whether a charge or a rate is justified,
and says so.

Against that field the honest answer is the one this lane gave about GST: **ours is a commodity here, and it is
the weaker of the two tools on the statutory question.** Jaanch already does the arithmetic check we do and adds
the three checks we deliberately do not - NPPA ceiling prices, CGHS benchmarks, the IRDAI non-payable list - and
cites the instrument behind each flag. Bill Bodyguard already produces the artefact we produce, as a paid
Dispute Pack. Neither gap is closable by a narrow build: matching Jaanch means ingesting three statutory
datasets and their revisions, which is a different product, not a page.

What ours keeps that neither shows: the statement adds up in front of a billing clerk without the page, and it
refuses to judge what it cannot cite. That is a reason for the page to exist and not a reason for it to be the
next build.

### What this changes

The hospital bill check drops out of the build order. The order was hospital first, then GST last; both are now
in the same class - a query where the incumbent is better equipped on the question the reader actually has - so
neither is worth the next hour. Recorded rather than quietly reordered: the earlier line that called this the
second-strongest signal in the fleet was written from the shape of the results and not from reading them.

## Rent proration for India, reach check before any code, 13 December 2026

Run first, because the hospital bill lesson is that a query judged on its shape is judged on nothing. Two
queries, the top ten of each, then the pages read.

"prorated rent calculator India": domvio.in, seturent.com, tryledgermate.in, toolcloak.com, mellowspots.com
(Hindi), shunrent.com, websolindia.com, omnicalculator.com, nobroker.in forum, calculatorlib.com.
"pro rata rent calculation mid month India": pgmaster.in, shunrent.com, domvio.in, seturent.com,
leasehub360.com, tryledgermate.in, rentok.com, dotstartup.in, property360.cloud, nobroker.in.

At least six Indian calculators, a Hindi one, two global ones, and a cluster of PG-specific guides and forum
threads. No newspaper explainer and no statutory incumbent, so this is product-contested rather than
brand-held - and the products are not thin.

The one page readable in full (tryledgermate.in; domvio, seturent and shunrent answered the fetch with no
crawlable page, which is itself a limit on this evidence) already does more than a narrow build would: three
divisor conventions - exact days in the month, a 30-day commercial rule, and the 365-day annual method -
the move-in day rule with its inclusive formula, weekly-rent conversion for Australia and New Zealand,
security-deposit caps by jurisdiction, notice-period rules, and an itemised move-in statement with a copy
button.

**So the narrow build is not there.** A page that computes rent divided by days in the month times days
occupied is a worse version of a page that already exists in three variants, and it would be the GST
judgement made twice.

The one opening visible from the reading: none of the Indian pages cites an Indian instrument. The Model
Tenancy Act 2021 caps security deposits at two months' rent for residential premises, and it is a model law
- states adopt it, and it binds only where adopted. A page that computed the proration and then checked the
deposit and the advance against the cap, citing the Act and saying which states have adopted it, would be
the payslip shape: arithmetic plus a statutory check nobody in the top ten does. That is a hypothesis and
not a plan. It needs the Act read, and the adoption list verified against state instruments, before a single
prediction is written - and if the adoption list cannot be established from primary sources, the page has no
claim to make and this candidate drops too.

## What this lane will keep measuring

`tests/indexing.json` records, per page, whether the canonical URL is indexed and whether the page ranks for the
question it answers, with the evidence and the date. `tests/indexing.mjs` fails if the record is incomplete,
unevidenced, or more than thirty days old, and prints the tally every run. Until one of those numbers moves,
every report from this lane says **built and measured, no evidence of use**, and not "shipped".
