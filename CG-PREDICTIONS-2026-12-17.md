# Predictions before the code: capital-gains-check.html

Written before a line of the page existed, on the parent's instruction that every canary states
its predictions first, measures them, and reports misses as misses.

The tool: tax on a sale of listed equity shares or equity-oriented mutual fund units, for a
transfer on or after 23 July 2024. Section 111A for short-term (20%), Section 112A for long-term
(12.5% on the amount above the ₹1,25,000 yearly exemption). The holding line is 12 months.

Six predictions, each falsifiable:

- **P1 - size.** The engine, the template, the builder and the page come to under 400 lines of new
  source between them, not counting the inlined shell and formatter, which are build output.
- **P2 - the repo's tax on a new page.** One new suite file, and three existing counts move:
  `EXPECTED_SUITES` in the runner, the tool count in the fleet test, and the card count in the
  index test. If a fourth moves, that is a miss.
- **P3 - the floor, first try.** The page passes the phone-first gate the first time: no body text
  under 16px, no overflow at 390 or 320, no contrast failure. Writing at 16px from the start is the
  whole point of the lift that came before it.
- **P4 - wall clock.** From the first file written to the pushed commit, under 30 minutes.
- **P5 - the arithmetic.** An independent implementation in the suite agrees with the page on every
  case, and the boundary cases behave: a long-term gain below ₹1,25,000 carries no tax, a gain of
  exactly ₹1,25,000 carries no tax, and the first rupee above it is taxed at 12.5%.
- **P6 - friction.** At least one guard in the repository rejects the first build - most likely the
  provenance record, the fleet count or the nav block - and it takes one extra commit to fix.
