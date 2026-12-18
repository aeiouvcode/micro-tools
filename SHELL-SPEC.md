# The check-page shell: what a page must contain, and must never omit

Specified 17 December 2026 on main's instruction, after the factory measurement in `FACTORY-STATE-2026-12-17.md`
showed the apparatus rebuilt per page (22 verdict blocks, 30 live regions, 34 letter boxes, 27 copy controls, 21
privacy lines, 25 money formatters across 58 pages) and that arriving at the standard after the fact is about three
quarters of a page's cost.

The shell owns the apparatus. It does not own the art direction: every page keeps its own look, and the shell says
nothing about that beyond the phone floor.

## The four things that must be in it

1. **The verdict block, with one live region.** A single `aria-live="polite"` region carrying the verdict word, the
   figure and the sentence, announced once rather than in fragments. With it, the rule the passbook page spent three
   commits learning: **the heading states the consequence, not a second copy of the verdict.** Where a sticky bar
   already states the verdict, the block under it says what follows from it and does not restate it.

2. **One money formatter, one rounding rule, stated once.** Twenty-five pages defining their own is a correctness
   risk, not a duplication cost: two formatters that round differently give two answers to the same question. The
   shell's formatter states the Indian digit grouping, the paise handling, and where rounding happens (once, at the
   end, from integer paise), and every page imports it.

3. **The letter block, with the collapse, the disabled state and its text.** The letter exists only where it has a
   recipient: no letter and no copy control while the check has not run ("Nothing to copy yet"), and no letter where
   the answer is that there is nothing to query (the heading alone). Where a letter does exist it opens as a message a
   person sends, not as machine output.

4. **The provenance paragraph as a required field.** The build refuses a page that does not name its source, the date
   it was read, the second implementation it was checked against and the corpus that check ran over. That is what
   turns "five of fifty-eight" into the default rather than an achievement.

## The port, as the proof

One existing page moves onto the shell first, and the floor count is reported before and after, so the shell's effect
is measured rather than claimed. The passbook page is the natural first port: it already has all four parts, so a port
that changes any of its measured behaviour is a port that lost something.

## Before

The full runner, taken in slices on the tree at `ca017a6` (the passbook page's final state, before any port):

| slice | suites | passed |
| --- | --- | --- |
| 1-20 | 20 | 20 |
| 21-30 | 10 | 10 |
| 31-40 | 10 | 10 |
| 41-50 | 10 | 10 |
| 51-60 | 10 | 10 |
| 61-80 | 20 | 20 |
| 81-100 | 20 | 20 |
| 101-131 | 31 | 31 |

131 of 131. The phone floor, the other number the port must move or explain: 17 of 58 pages at or above 16px, 41
below it. Those 41 are not to be touched by hand before the shell exists; after it, each is a port.

---

# The next three tools: decisions before code

Written on the parent's instruction of 17 December 2026, after `capital-gains-check.html` was built in
two minutes of machine clock against a night spent on the lift. The conclusion drawn from that pair of
numbers: the bottleneck has moved from building to deciding, so the decisions for the next batch are
written here first, in the same form the capital-gains tool used, and then the pages are built in one
burst. Two times are reported for the batch, deciding and building, separately.

Each entry below carries: what the tool answers, the rule with its source, the scope boundary, the
refusal conditions, and the provenance record the build will require.

## 1. Advance-tax instalments and the interest for missing them

- **Answers:** how much of this year's tax was due by each instalment date, and what 1%-a-month interest
  the shortfall has run up.
- **Rule, confirmed** from the Income Tax Department's "Interest and Fees" page
  (`incometaxindia.gov.in/w/interest-and-fees`), read 17 December 2026: advance tax is paid in four
  instalments of **15%, 45%, 75% and 100%** of the year's tax; interest under **234C** is **1% per month
  or part** for underpayment at a specific instalment; **234B** charges **1% per month** where advance tax
  paid is **less than 90%** of assessed tax; **234A** charges 1% per month for a late return.
- **The four dates, confirmed** from the Income Tax Department's own "Advance Tax" PDF
  (`incometaxindia.gov.in/documents/20117/0/Advance+Tax.pdf`), read 17 December 2026: **15% by 15 June,
  45% by 15 September, 75% by 15 December, 100% by 15 March**, and a payment made by 31 March is still
  treated as advance tax. That is the schedule the tool will state.
- **One thing to settle with it:** the Department's own FAQ compendium refers to the Income-tax Act, 2025
  as well as the 1961 Act, so the section numbers may have been renumbered for the year this tool names.
  The page states the Act and the section it is citing rather than assuming 234C is the current label.
- **Scope boundary:** one financial year, an individual, no presumptive-business special case, and the
  rates are the ones in force for the year the tool names. Income assumed evenly earned: a receipt that
  arrives after an instalment date is exactly the case 234C has relief for, and this tool does not model it.
- **Refusals:** a tax figure of zero; a year the tool does not cover; an instalment date after today.
- **Provenance:** source the page above, its date, the read date, the independent oracle in the suite, and
  the corpus of cases the oracle ran over.

## 2. Home-loan interest and principal: the caps

- **Answers:** how much of a year's home-loan interest is deductible under 24(b) and how much principal fits
  inside 80C, and what the deduction is worth at the reader's slab.
- **Rule, confirmed** from the Income Tax Department's "Threshold limits under Income-tax Act" page
  (`incometaxindia.gov.in/w/threshold-limits-under-income-tax-act`), read 17 December 2026:
  - **24(b): up to ₹2,00,000** of interest on borrowed capital for a self-occupied house property, and since
    assessment year 2020-21 that cap is the **aggregate across two** self-occupied properties, not two caps.
  - **80C: an overall ceiling of ₹1,50,000**, shared with 80CCC and 80CCD(1) - the page states the shared
    ceiling, so a page that treats ₹1,50,000 as 80C's own allowance and adds 80CCD on top would overstate it.
- **The numbering caveat, and it is the same one as the rebate:** that page describes itself as the provisions
  of the Income-tax Act, **1961**, as amended by the Finance Act 2026, while the rebate sits in the Income-tax
  Act, **2025**. Both are published by the Department and both are current, so the tool states which Act it is
  citing for each figure rather than presenting one Act's numbering as the only one.
- **Scope boundary:** one property, self-occupied, old regime only - the new regime does not allow either
  deduction, and a tool that quietly computed them under the new regime would overstate the reader's refund.
  That refusal is the most important sentence on the page.
- **Refusals:** a loan on a property that is let out (different rules); the new regime selected; interest or
  principal entered as zero for both; a year the tool does not cover.
- **Provenance:** the statutory source for each cap, the read date, an oracle, and the case corpus.

## 3. The 87A rebate, including the marginal relief

- **Answers:** whether the reader's total income falls inside the rebate limit for their regime and year,
  and where it lands just above it, what marginal relief leaves them paying.
- **Rule, confirmed** from the Income-tax Act, 2025 as it stands, **Section 156** (this is what 87A became -
  the Act in force for the current year is the 2025 Act, 30 of 2025, amended by the Finance Act 2026, and a
  page that calls it 87A would be citing the repealed Act). Read 17 December 2026:
  - **156(1)**, any resident individual: income up to **₹5,00,000** gets a rebate of the whole tax or
    **₹12,500**, whichever is less.
  - **156(2)(a)**, income chargeable under section 202(1) - the new regime: income up to **₹12,00,000**
    gets the whole tax or **₹60,000**, whichever is less.
  - **156(2)(b)**, the marginal relief, and it is a formula rather than a description: where income exceeds
    ₹12,00,000 and the tax payable is more than the income above ₹12,00,000, the rebate is the tax payable
    minus that excess. So the reader just above the limit pays, at most, the amount by which they crossed it.
  - **156(3)** caps the rebate at the tax payable.
- **What the page must say:** the section number as it stands, and which Act it is citing. The renumbering
  is the kind of thing a tool written from memory gets wrong while every figure in it is right.
- **Scope boundary:** resident individuals only (87A is not available to non-residents), one year, and the
  rebate is computed on the tax before cess, which the page states rather than assumes.
- **Refusals:** a non-resident; a year the tool does not cover; special-rate income (112A gains) mixed in,
  which the rebate does not reach in the way a reader would expect.
- **Provenance:** the statutory source for each figure, the read date, an oracle, and the case corpus.

## What this batch is testing

If the pattern from the capital-gains tool holds, the deciding is the long part and the building is
minutes per tool. The report for the batch states both times separately: hours from the first read to
this section being committed, and minutes from the first page written to the last page pushed. If the
building turns out to be the long part, the shell is not carrying what it was built to carry and that is
the finding, not the tools.

## The two build gates, and what they caught on the first page

Both gates live in `tests/build-gates.mjs` and both builders call them, so a page that fails either is never
written:

1. **A visible period and build date.** Every money page states the period it applies to, the instrument its
   figures come from and the date it was built, in the page, not in a comment. A tax page without an as-of
   date is a page that will be wrong eventually and will not say so.
2. **A traceable source.** The provenance record must carry a URL or an official domain and the date the
   source was read. A figure that cannot be traced does not build.

The first page through them also produced the finding they were built for: **the provenance line broke the
phone layout.** A URL is one unbreakable token, and the source URL in the provenance paragraph pushed the
document 100px wider than a 320px viewport while every element's own box stayed inside it - a check that looks
for elements sticking out finds nothing, and the overflow check finds everything. The fix is
`overflow-wrap:anywhere` on the provenance line, in both templates.

## The tool built against these decisions

- `advance-tax-planner.html` - the four cumulative instalments and the shortfall at each. Engine
  `advance-tax.mjs`, template `tests/template-at.html`, builder `tests/build-at.mjs`, suite
  `tests/at-page.mjs` (23 checks, suite 134). It deliberately does not compute the 234C interest: the number
  of months charged per instalment has not been read from an official source, and a page that guessed it
  would state a rupee figure a reader might pay against.

## The batch, closed

Three pages built against the decisions above, all passing the phone floor and both build gates:

| page | what it answers | suite |
| --- | --- | --- |
| `advance-tax-planner.html` | the four cumulative instalments and the shortfall at each, with the Department's own 234A/234B/234C calculator linked for the interest it refuses to guess | at-page, 23 checks |
| `rebate-156-check.html` | section 156 of the 2025 Act: both limits, both caps, and the marginal relief from 156(2)(b) | rb-page, 25 checks |
| `home-loan-caps-check.html` | 24(b) and the shared 80C ceiling, and the sentence that matters most: the section 202(1) rates allow neither | hl-page, 25 checks |

Two rules came out of the batch and are now in every template: **a source URL is one unbreakable token** and
breaks a 320px layout with every element's box still inside it (`overflow-wrap:anywhere` on the provenance
line), and **native controls do not inherit the input rule** - a select carried the browser's 13.3px text in a
short box, failing both the size floor and the tap target.

The two scope refusals are the point of the batch: no 234C interest without a sourced month count, and no slab
table on the rebate page. Each page stops where the documented facts stop and says so.

## The per-state professional tax work item, and why it is not shipped tonight

The payslip page takes professional tax as an input today and says plainly that it does not check it against
any state's schedule, because there is no national rate. The parent's instruction is that the check must be
per state: a state with a sourced schedule gets a real answer, and a state without one gets a clear "this page
cannot check professional tax for your state" rather than a blanket disclaimer over all of them.

What is in hand: Maharashtra publishes its schedule on the state's own GST portal - the Profession Tax and
Other Rate Schedule page on mahagst.gov.in lists "Rate Schedules under the Professions Tax Act, 1975" dated
16 December 2026, and the schedule PDF behind it is the operative one.

Why it is not encoded yet: **the PDF's table does not survive text extraction.** The columns interleave - the
same page yields a 2006-2009 slab next to the current one, with the class and rate columns shuffled - and
encoding a tax slab from a garbled table is precisely the failure this factory exists to prevent. The slabs
have to be read off the rendered PDF, page by page, and the entries then checked against the Act's Schedule I
text before a single rate goes into the engine.

So the work item, in order: render the schedule PDF and read the entries for the current period; encode one
state (Maharashtra, the largest) behind a state selector; refuse every other state by name with the sentence
above; add the case to the slip suite that asserts a sourced state computes and an unsourced one refuses. Until
then the page keeps saying what it says now, which is true.

## Reading a rate schedule off a document: the protocol

For the per-state professional tax, and for any future table that has to be read rather than computed. The order
matters, because each step catches a different failure:

1. **Verify the file before parsing it.** A zero-byte download is a failed download, not an empty document: assert
   the size is non-zero and the first bytes are `%PDF` before anything tries to read it. The curl that produced a
   zero-byte file in two minutes failed silently; fed to an extractor it would have reported an empty table.
2. **Read it twice** - once from the rendered page image, once from a zoomed crop of the same page - and compare
   the two reads. Two reads that agree is the cheapest confirmation available and it catches the misread digit
   that structure alone cannot.
3. **Check the structure, not the digits.** `node scripts/check-pt-table.mjs <read.json> [second-read.json]`
   asserts what a schedule must be: brackets contiguous from zero with no gap and no overlap, the rate
   non-decreasing as income rises, every monthly figure inside the stated cap, and an open-ended top bracket. A
   violation means **the read is wrong**, not that the schedule is unusual. This is the arithmetic-oracle idea
   applied to a table: an independent property instead of a second opinion.
4. **Only then encode.** A state whose schedule passes all three goes into the engine behind a state selector;
   every other state refuses by name with "this page cannot check professional tax for your state".

### What the browser read established, and where it stopped

Attempted 17 December 2026 on a cloud browser lease (config-b, rarely blocked on this site):

- The document opens in Chrome's PDF viewer and **page 1 renders legibly** - the header "As on 31.03.2025,
  RATE SCHEDULES UNDER THE PROFESSION TAX ACT, 1975, SCHEDULE I (SEE SECTION 3)" and the table columns are
  readable in a screenshot. So the read route works; it is the pagination that is unsolved.
- Page 1 carries the **1/4/2006 to 30/6/2009** schedule, which is the superseded one. The current period is on
  a later page of a nine-page document.
- Appending `#page=2` to the URL and evaluating JavaScript in the top frame both left the viewer on page 1: the
  viewer lives in a separate extension frame, and the top frame has no `iframe` element to reach it from.
- **The next step is a click on the second page thumbnail in the viewer** (refs from `read-page` on the open PDF),
  then a screenshot of that page, and then the four-step protocol above. Two reads of that page - the full image
  and a zoomed crop - compared before any rate is encoded.

Nothing was encoded. The page still says what it said before, which is true: it does not check professional tax
against any state's schedule.

### The Maharashtra read, 17 December 2026

The schedule was read off the rendered PDF, not from its text extraction. Schedule I, Entry 1, **1/4/2023
onwards**, salary and wage earners, monthly salary:

| who | monthly salary | charge |
| --- | --- | --- |
| men | up to ₹7,500 | Nil |
| men | above ₹7,500, up to ₹10,000 | ₹175 a month |
| men | above ₹10,000 | ₹2,500 a year: ₹200 a month except February, ₹300 for February |
| women | up to ₹25,000 | Nil |
| women | above ₹25,000 | ₹2,500 a year: ₹200 a month except February, ₹300 for February |

Both band lists pass `scripts/check-pt-table.mjs`: contiguous from zero, non-decreasing, inside the monthly
instalment cap, open-ended at the top. The read is stored as `reads/pt-maharashtra-2026-12-17.json` with the
method in it - page 3 read at 100% and at 70% zoom, two reads compared - and the note that page 1 of that
document carries the superseded 2006-2009 schedule.

Two things the tool must carry from this read rather than from the table alone: the February instalment is
₹300 and every other month ₹200, so a monthly figure is not the annual figure divided by twelve; and the
women's exemption runs to ₹25,000 a month where the men's stops at ₹7,500, so the gender has to be an input
rather than an assumption.

Nothing is encoded in an engine yet. This is the read, and the engine work is next.

## The professional tax block, wired

Maharashtra is the first state on the payslip page. `professional-tax.mjs` is inlined into the page by
`tests/build-slip.mjs` beside the engine, so the page stays one self-contained file and there is no second copy
of a rate.

What the page does now:

- a **state** field, defaulting to none chosen, so the page behaves exactly as it did until the reader asks;
- a **category** field whose note says why it is asked - the exemption limit differs by category in the schedule,
  and nothing typed leaves the page;
- when Maharashtra is chosen the figure is computed from the annual gross on the slip divided by twelve, and the
  readout shows **the monthly charge, the February instalment beside it, and the annual charge** - February is
  shown because it is the one month where a reader comparing against their slip would see a difference and
  conclude the page is wrong;
- every other state **refuses by name** and sends the reader back to the manual figure.

Two defects this work produced, both now closed by a check rather than by care:

1. **A name collision in the inlined modules took the whole page script down.** The professional-tax module
   arrived with its own `toPaise` beside the engine's; the duplicate `const` is a syntax error, so the script
   never ran, the page rendered, the form worked, and every computed figure was silently missing. The page-level
   suite caught it. `build-slip.mjs` now counts declarations across the inlined sources and refuses to write a
   page where two modules declare the same name, and `tests/slip-pt.mjs` asserts the page script ran at all.
2. **A native select's option text is truncated at phone width.** The first option read "Choose a state, or leave
   this and type the figure above" and showed as "Choose a state, or leave this and type". Shortened, with the
   meaning carried by the note under the field rather than by the option.
