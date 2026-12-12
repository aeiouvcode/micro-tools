# Pre-registration: the salary slip check and the letter to payroll

Written 12 December 2026, before any engine code and before the page exists. A new tool at a new URL, so it
goes through the go-live bar: if it lands below it, the artefact is recorded and held rather than shipped.

## Scope, decided before the checks are written

Four checks, all decidable from the slip itself. The fifth the order named - professional tax against the
state's schedule - is **refused rather than defaulted**: PT is a state levy under Article 276(2) with
twenty-odd schedules, there is no national rate, and a default would be a wrong number wearing a checkmark.
In v1 professional tax is treated only as the deduction the Act says it is, and the page says in one line that
it does not check the state's rate.

1. **Standard deduction** - computed, never asked. Two statutory figures, regime-dependent (below).
2. **PF employee contribution** - 12 per cent of the PF wages on the slip, against the figure printed.
3. **Tax against the declared regime** - the slabs, rebate and cess the tax page already carries, against the
   TDS on the slip, with the payroll caveat stated: payroll computes TDS on the declarations it holds, so a
   difference is a question about the declaration before it is a question about the arithmetic.
4. **HRA exemption** - only if the rule is re-sourced to the Income-tax Act, 2025 before the code is written.
   The three rates the lane has registered (50 metro, 40 non-metro, 10 of salary) are sourced to the 1961-Act
   rule 10(13A) and Schedule, which is the wrong Act for FY 2026-27. **If the current provision cannot be
   read, HRA is out of v1 and the page says so** rather than carrying a rule from the repealed Act.

Form 16 reconciliation is a second tool, not a second tab: it arrives months later, needs Part A and Part B
parsed separately, and its value is the 26AS tie-out, which needs data this page does not have.

## Sources read on 12 December 2026, before this was written

- **Income-tax Act, 2025 (Act 30 of 2025)**, gazette CG-DL-E-22082025-265620,
  https://egazette.gov.in/WriteReadData/2025/265620.pdf. Schedule II, table of sums deductible from salary:
  Sl. No. 1, tax on employment under Article 276(2) - the entire amount; Sl. No. 2, standard deduction -
  **Rs 75,000 or the salary, whichever is less, where income-tax is computed under section 202(1); Rs 50,000
  or the salary, whichever is less, in any other case**.
- **Finance Act, 2026 (No. 4 of 2026)**, gazette CG-DL-E-31032026-271439: the old-regime table for the tax
  year beginning 1 April 2026 (Part I-B, Paragraph A(I)) and the 4 per cent cess (s.3(15)) - the figures the
  tax page already carries, registered in rates.json with the gazette as their source.
- **PF employee rate 12 per cent**, registered in rates.json against the EPFO contribution-rate document
  (source date 2018-06-01, verified 2026-12-11).

## Predictions

| # | Claim | Predicted value |
| --- | --- | --- |
| P1 | Standard deduction is computed from the Act for both regimes, never asked of the reader | 2 of 2 figures, 0 fields asking for it |
| P2 | PF employee contribution equals 12 per cent of the PF wages on the slip, to the paisa, over generated slips | 100% |
| P3 | The tax check names the payroll-declaration caveat in every letter where TDS differs | 100% |
| P4 | PT is never checked against a rate the page has not sourced, and the page says so in one line | 0 unsourced comparisons |
| P5 | The letter carries exactly one question and no tool URL | 100% |
| P6 | Every numeral in the letter also appears on the statement below it (standing) | 0 stray numerals |
| P7 | Flipping the sign of the difference changes the letter's direction word (standing) | the sentence must differ |
| P8 | Both boxes filled, whole and at least 80 per cent of the viewport wide at 320 and 390 px | 0 failures |
| P9 | Brotli under 25 KB | under 25 KB |
| P10 | 40 suites become 41, all passing; served bytes identical | 41 of 41 |
| P11 | Deterministic | identical |
| P12 | The demo fixture is a plausible slip - a real basic, HRA, PF, PT for a named state, a TDS figure - from the first screenshot, not a stub | 0 fixtures needing an explanation |

## Abandon conditions

1. **If the TDS check cannot be stated without assuming a declaration.** Payroll's figure depends on what the
   employee declared; if the page has to assume a declaration to compare, it stops comparing and asks instead.
2. **If the HRA provision cannot be read in the Income-tax Act, 2025.** Out of v1, stated on the page, rather
   than a rate carried over from the repealed Act.
3. **If a state PT schedule is added without a source and a verified date.** Not added at all.
4. **If the tool lands below the go-live bar.** Recorded and held, not shipped and not asked about: he is away.


## Sourcing finding, before any code: where HRA lives in the Act, and why it is still out of v1

Searched 12 December 2026 in the Income-tax Act, 2025 gazette text (CG-DL-E-22082025-265620). The exemption is
**Schedule III (see section 11), Sl. No. 11 - "Any special allowance from employer"**. Its conditions: the
allowance is granted to meet expenditure actually incurred on payment of rent for residential accommodation;
the accommodation is not owned by the assessee; the rent is actually incurred; and the exemption runs **"to such
extent as may be prescribed having regard to the area or place in which such accommodation is situated and other
relevant considerations"**.

So the Act grants the exemption and does not state the formula. The 50 / 40 / rent-less-10-per-cent arithmetic
is **prescribed**, not enacted: the lane's registered entries cite rule 10(13A) of the Income-tax Rules, 1962,
made under the repealed Act. Using those numbers for FY 2026-27 would be using a rule made under an Act that no
longer governs the year.

**HRA is therefore out of v1** - abandon condition 2, as written. It comes back the day the prescribing rule for
the Act in force is read and registered with its own source and verified date. The page says in one line that it
does not check the HRA exemption, rather than checking it against a rule from the repealed Act.

This is a better outcome than the one the pre-registration anticipated: the provision is not missing, it is
delegated, and the difference between "the Act does not say" and "the Act says it is prescribed" is exactly what
a plausible number papers over.

## Results, measured 12 December 2026 after the page was built

| # | Predicted | Measured | Verdict |
| --- | --- | --- | --- |
| P1 | 2 of 2 figures, 0 fields asking | 2 of 2, no field asks for it | met |
| P2 | 100% to the paisa | 600 generated slips, every one to the paisa | met |
| P3 | 100% of letters name the payroll caveat | 600 of 600 | met |
| P4 | 0 unsourced comparisons, one line saying so | 0, and the line is on the page | met |
| P5 | exactly one question, no URL | 600 of 600; no URL, no page-relative phrase, no accusation | met |
| P6 | 0 stray numerals | 0 over 600 slips | met |
| P7 | the sentence must differ | 3 sign-flip checks, TDS either side and PF either side, all differ | met |
| P8 | 0 failures at 320 and 390 | 0, after a real fix: the comparison table's min-content was 386 px inside a 320 px viewport | met, second attempt |
| P9 | brotli under 25 KB | brotli -q11 5,193 B, raw 18,807 B | met |
| P10 | 40 suites become 41, all passing; served bytes identical | **43** suites in the runner, all passing; served bytes identical to the tree | **missed on the number**: the predicted 41 was written against a stale count |
| P11 | identical | build-slip --check byte for byte, two passes | met |
| P12 | a plausible slip with a real basic, HRA, PF, PT for a named state | plausible (18,00,000 gross, 9,00,000 PF wages, 1,08,000 PF, 90,000 TDS, 2,500 PT), but **no state is named** | **partly missed**, and the clause was a bad prediction: naming a state would have implied the schedule the page refuses to check (P4, abandon condition 3) |

### Defects found by measuring, and fixed before the verdict

1. **The comparison table overflowed a 320 px screen.** The table's min-content width was 386 px, so the layout
   viewport widened to 404 px and the two textareas sat at 71 per cent of it. The boxes passed their own height
   check and the table failed a width the page never asserted. Fixed by stacking each row at 410 px and below.
2. **One question mark was carrying two questions.** The letter asked payroll to confirm the declaration on record
   *and* whether the PF figure included anything beyond the employee share. P5 counted question marks and passed;
   the sentence was still asking two things. The PF ask was removed, because the letter already states both PF
   figures.
3. **The regime select truncated at 390 px**, showing "New, section 20". The field now takes its own row on narrow
   screens.
4. **The suite could not reach the agreeing class.** The first run produced 600 slips with at least one differing
   line and none that agreed, so the sign-flip rows had nothing to compare against. The generator now builds an
   agreeing slip from the engine's own computed tax.

### Verdict

The artefact meets all twelve axes in substance. Two predictions were written badly: P10's suite count was stale,
and P12's named-state clause contradicted the PT refusal the same document makes. Both are misses and are
recorded as misses rather than revised.

The page is built, pushed and served byte-identical, and it is **not on the front door**: listing a new tool is a
new go-live, and the decision to list it is the owner's, recorded here for his return rather than taken in his
absence. Until it is listed the footer count stays at the hub's 37, which is the number a reader can count.

### Added after the verdict, not a revision of it

P10 stays a miss at 41 against 43. Two things happened after the results table was written, both recorded here
rather than folded back into the prediction:

1. **The runner now has a positive control.** `node tests/run-all.mjs --selftest` runs the same judge against four
   synthetic suites: one that exits 0, one that prints and fails, one that fails silently, one that throws. It
   requires the first to pass and the other three to be counted as failures. The reason is that the failure count
   in this lane is the number that says "all pass", and my own report of it read zero because the count was taken
   with a case-blind matcher. A number that can silently read zero needs to be shown non-zero on a case that must
   fail. The self-test caught its own first bug: the judge joined a temp path onto the tests directory, so the
   passing case was judged a failure.
2. **The suite count is 44, not 43**, with the self-test as the forty-fourth. No single process has printed
   "44 of 44" yet: the last full run reached 40 of 43 in one process and the rest ran individually. That sentence
   is earned by the next full run in a longer window, and not before.

## The PT question, read from the Act on 12 December 2026

The critic named s.19 Sl. 1 and s.202(2). Both read in the Income-tax Act, 2025 gazette text
(CG-DL-E-22082025-265620, https://egazette.gov.in/WriteReadData/2025/265620.pdf), text extracted at 16:36 IST
today, read again 18:23 IST.

**s.19(1), Table Sl. No. 1** - the sum paid as a tax on employment under Article 276(2) is deductible from
salaries, "Entire amount". Unconditional in s.19.

**s.202(2)(a)(iv)** - where tax is computed under s.202(1), the total income "shall be computed ... without any
exemption or deduction under ... section 19(1) (Table: Sl. No. 1)". Standard deduction is Sl. No. 2 of the same
Table and is not in that list, which is why the Act gives it its own regime split.

**So professional tax is NOT deductible under the new regime.** The page currently deducts it in both regimes,
which understates the tax in its own default configuration: taxable should be 17,25,000, not 17,22,500, and the
tax 1,50,800, not 1,50,280. The 520 the critic found is real, and it is the arithmetic, not only the sentence.

Not implemented in the run that found it, deliberately: this changes the tax computation on a money page and
deserves its own predictions and its own suite run rather than the last minutes of a session. The next run:
condition the deduction on the regime in the engine, state it with the section on the page, register the
regime rule where the other statutory figures live, and measure the 1,50,800 against the tax page's worked
figures as the external oracle.

## The professional tax condition, and the copy the critic caught in the rendered frame

**PT is not deductible in the new regime.** s.19(1) Table Sl. No. 1 allows it; s.202(2)(a)(iv) excludes that same
entry where tax is computed under s.202(1). The page now deducts it only in the old regime and says why, naming
the section, in the statement and in the letter.

| Regime | Before | After |
| --- | --- | --- |
| New, gross 18,00,000 | taxable 17,22,500, tax 1,50,280 | taxable 17,25,000, tax 1,45,000 + cess 5,800 = **1,50,800** |
| Old, gross 18,00,000 | taxable 17,47,500, tax 3,50,220 | unchanged, **3,50,220** |

Both totals are computed in the suite from the slabs and the cess, not read back from the engine. Assertions run
both directions: the new regime must not deduct PT, and the old regime must keep deducting it, so the fix cannot
break the path that was right.

Two copy defects the critic found in the rendered 390 px frame, both fixed:

1. **The PF clause said the same thing twice and never said whether it agreed.** It read "at 12 per cent of
   Rs 9,00,000.00 is Rs 1,08,000.00, against Rs 1,08,000.00 on the slip". It now reads "comes to Rs 1,08,000.00,
   which matches the slip", or, when it differs, names the direction and the amount. P16 asserts all three
   properties, including that no letter says "on the slip" twice in one clause.
2. **The headline promised a narrower letter than the page writes.** It said the letter names "the one that
   differs"; the letter sets out all three checks. The headline now says it sets out what was checked and what
   differs. P17 asserts the old phrase is gone from the built page.

A third defect fell out of P6 while fixing the first: the letter's new difference figure was not on the statement,
so the statement now carries a PF difference line. Every numeral in the letter is on the statement, still.

**Runner:** `--from N --count M` slices the same ordered list for a shell window that cannot hold all of it, and an
empty slice now fails rather than passing with nothing run. Full coverage measured in two slices, 22 + 22, both
clean: 44 of 44 suites pass. That is not the same sentence as "44 of 44 in one process", which is still unearned.

## Open defect found while covering the critic's gaps: no surcharge above Rs 50 lakh

The page computes tax from the slabs and the 4 per cent cess and carries no surcharge at all. Surcharge starts at
Rs 50,00,000 of total income, which is inside the range a salary slip can reach.

Measured 12 December 2026 on a slip with taxable income of Rs 60,25,000 in the new regime:

- Page: tax before cess Rs 13,87,500, cess Rs 55,500, **Rs 14,43,000**.
- With the 10 per cent surcharge that applies in that band, then cess on the surcharged amount: Rs 15,26,250 plus
  Rs 61,050 cess = **Rs 15,87,300**.
- **Understated by Rs 1,44,300**, and carried into the letter as the computed tax against the TDS.

Not fixed in the run that found it, for one reason worth recording: the critic is reading the staged branch, and
editing the branch while it is being read makes the read describe bytes that no longer exist. It is the next unit
after that read.

The shape of the fix is the tax page's own precedent rather than new arithmetic: the tax page blocks at Rs 50 lakh
and says why, because that is where surcharge starts. This page should do the same, refusing the tax comparison
above that line with the reason stated, rather than computing a figure that is wrong by a lakh and a half. The
refusal is also the honest one, because the surcharge bands in rates.json still cite a First Schedule PDF dated
2025-12-26 rather than the Finance Act 2026, so the numbers a surcharge computation would need are not sourced to
the instrument that governs the year.

### Which instrument governs, read from the gazette on 12 December 2026

**The charge.** Finance Act, 2026 (No. 4 of 2026), gazette CG-DL-E-31032026-271439,
https://egazette.gov.in/WriteReadData/2026/271439.pdf, s.3(1): income-tax for the year commencing 1 April 2026 is
charged at the rates in the First Schedule, and the First Schedule's **Part I-B** is headed "INCOME-TAX UNDER THE
INCOME-TAX ACT, 2025" and refers throughout to Act 30 of 2025 as "the said Act". Part I-A of the same Schedule is
the AY 2026-27 table under the 1961 Act, which is a different year's charge and a different Act's numbering.

**The surcharge, for an individual.** Same Schedule, Part I-B, **Paragraph F** ("Surcharge on income-tax"),
Table 1, Sl. No. 1: 10 per cent where total income exceeds Rs 50,00,000, 15 per cent above Rs 1,00,00,000,
25 per cent above Rs 2,00,00,000, 37 per cent above Rs 5,00,00,000; a cap of 15 per cent on the income-tax
attributable to dividend income and capital gains under ss.196, 197 and 198; and marginal relief at each threshold
by the Table 2 formula Wn = Un + Vn.

**Does rates.json match?** No. The `tax.surcharge.bands` entry cites
incometaxindia.gov.in/documents/20117/42998/First-Schedule with source date 2025-12-26, titles it "First Schedule,
Part I Paragraph A", and its own note says the effective date is "FY 2025-26, assessed as AY 2026-27". That is the
previous year's First Schedule under the 1961 Act's paragraph numbering, not Part I-B of the Finance Act 2026.
The band values in the file (10/15/25/37) do agree with what Part I-B Paragraph F states, but the file cites a
different instrument, for a different year, and says so in its own note.

**So every surcharge number in the file is unsourced for the year this page computes.** The refusal above
Rs 50,00,000 is therefore not a workaround, it is the only defensible state until the entry is re-sourced to the
Finance Act 2026 gazette with its own verified date and recheck window. No number in rates.json was changed on the
strength of this reading.

**One question left open, stated as open.** Under the 1961 Act the new regime capped surcharge at 25 per cent
(s.115BAC). I did not find an equivalent cap in s.202 of the 2025 Act or in Part I-B Paragraph F. That is "not
found", not "does not exist", and it must be settled before any surcharge figure is computed for the new regime.

### The cap question, settled by a search of the whole instrument (12 December 2026, 18:58 IST)

The earlier "not found" was a look in two places. This is the search, with its terms and its counts, so the
statement is "searched and did not find" rather than "did not see".

**In the Income-tax Act, 2025 (Act 30 of 2025), whole gazette text, 2,276,209 characters:**

- `surcharge`, case-insensitive: **7 occurrences**, every one read. They are: the definition of "maximum marginal
  rate" (s.2(70)), which defers surcharge to "the Finance Act of the relevant year"; a definition of tax that
  includes surcharge or cess; a levy of cess/surcharge in a penalty context; a reference in a search-assessment
  provision (s.192(2)); and two "tax includes surcharge and cess" readings. **None sets a rate and none caps one.**
- `twenty-five per cent`, case-insensitive: **0 occurrences**.

**In the Finance Act, 2026 gazette text:**

- Part I-A (the 1961-Act table for AY 2026-27) has a **separate row for s.115BAC(1A)**, the new regime, whose
  surcharge bands stop at **twenty-five per cent** above Rs 2,00,00,000.
- Part I-B (the 2025-Act table for the tax year beginning 1 April 2026) has **one row, Table 1 Sl. No. 1, for every
  individual**, running 10 / 15 / 25 / **37 per cent** (the 37 per cent at gazette line 4856), with no separate
  new-regime row, and `twenty-five per cent` appears **nowhere in Part I-B**.

**Conclusion.** The 25 per cent cap did not survive into the 2025 Act's schedule: it was implemented in the 1961 Act
by giving the new regime its own row that stops at 25, and the 2025-Act table has no such row. That is structural
rather than an omission, and it means a new-regime individual above Rs 5 crore is charged 37 per cent under the
Finance Act 2026.

**The limits of this answer, stated.** It covers the text of these two instruments. It does not cover rules,
notifications or circulars made under them, and it does not cover anything the Finance Act 2027 may change. Any
surcharge computation should carry that scope on its face, and the recheck window already set on the entry
(2027-03-30) is the right one.

## Three things this page taught that belong in the lane record

**1. The lowest contrast on the page is 4.71:1 on body text.** That is above the 4.5:1 standard and it is the
floor, not a comfortable margin. The two muted greys (`.sub`, `.note`, `footer`) all sit at 4.71. No muted colour
may be lightened without re-running `tests/slip-a11y.mjs`, which computes contrast from the painted colours and
fails below 4.5:1 for body text and 3:1 for large or bold text.

**2. A described change hides the regression it causes.** The column labels in the stacked phone layout were CSS
`::before` content, which a screen reader may not announce. Described on its own, replacing them with a
visually-hidden span reads as a straight improvement. Making the change showed it also removed the labels from
sighted readers, leaving two bare numbers side by side. The answer is one real span per cell, hidden on desktop
where the header row is visible and shown above each number on the phone, so both readers get the label from one
element. Filing the fix instead of making it would have shipped the description and missed the regression.

**3. A claim about absence has to be measured, and the first one here was wrong.** The phone layout hid the
header row with `display:none`, which is exactly the case where readers drop headers from the tree, so "the
headers stay in the accessibility tree" was construction and would have been false. The row is clipped now, and
the suite reads four `columnheader` nodes out of the tree at 390 px and fails if that reverts.
