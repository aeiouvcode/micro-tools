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


`tests/indexing.json` records, per page, whether the canonical URL is indexed and whether the page ranks for the
question it answers, with the evidence and the date. `tests/indexing.mjs` fails if the record is incomplete,
unevidenced, or more than thirty days old, and prints the tally every run. Until one of those numbers moves,
every report from this lane says **built and measured, no evidence of use**, and not "shipped".
