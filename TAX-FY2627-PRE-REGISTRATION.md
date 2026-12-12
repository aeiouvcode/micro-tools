# Pre-registration: the tax page's slabs for FY 2026-27

Written before any file was changed, 12 December 2026.

## What the sources say (read first, before the predictions)

- **Finance Act, 2026 (No. 4 of 2026)**, assented 30 March 2026, gazette CG-DL-E-31032026-271439
  (`https://egazette.gov.in/WriteReadData/2026/271439.pdf`), read 12 December 2026.
  Section 3(1) charges income-tax "for the tax year commencing on the 1st day of April, 2026"
  under the **Income-tax Act, 2025** at the rates in **Part I-B** of the First Schedule.
  Part I-B, Paragraph A(I), resident individual under sixty, old regime:
  Nil to Rs 2,50,000; 5% to Rs 5,00,000; Rs 12,500 plus 20% to Rs 10,00,000;
  Rs 1,12,500 plus 30% above. Part I-A of the same gazette, for the assessment year
  beginning 1 April 2026 (FY 2025-26) under the Income-tax Act, 1961, carries the identical table.
  Section 3(15) sets the Health and Education Cess at 4% of income-tax and surcharge.
- **Income-tax Act, 2025 (Act 30 of 2025)**, gazette CG-DL-E-22082025-265620
  (`https://egazette.gov.in/WriteReadData/2025/265620.pdf`), read 12 December 2026.
  Section 202(1): new-regime bands Nil / 4L / 8L / 12L / 16L / 20L / 24L at
  Nil / 5 / 10 / 15 / 20 / 25 / 30 per cent. Section 156(1): old-regime rebate, the lower of
  100% of the tax or Rs 12,500, where total income does not exceed Rs 5,00,000.
  Section 156(2): new-regime rebate, the lower of 100% or Rs 60,000 up to Rs 12,00,000,
  with marginal relief above it.

So the FY 2026-27 tables are the FY 2025-26 tables. The page's arithmetic does not change.
What was wrong was the claim attached to it: the page said the current year's old-regime column
was unchecked, and the registry cited a secondary summary for the new regime.

## Predictions

- **P1. No rate value changes.** Every array and number in `rates.json` keeps its value, so
  `page_must_contain` and `rates-drift` pass without being touched. If any value moves, a
  source contradicted the page and the prediction missed.
- **P2. The page's raw bytes grow by less than 1,200 B**, from the two citations in the yearline
  and one sentence in the about section. Brotli stays far under the page budget.
- **P3. 34 suites run and all pass**, the same count as the previous commit. A count below 34
  is a suite that stopped executing.
- **P4. The served page reads back byte-identical** to the local file after the push.
- **P5. The generated rate line moves to "checked 12 December 2026"** and names the two
  instruments, because the line is a build output from `rates.json`, not typed onto the page.
- **P6. The title change touches exactly three files**: the page, `index.html`, and the fixture
  in `tests/index-cards.mjs`. Leaving any one of them behind fails `index-cards` or `nav --check`.
