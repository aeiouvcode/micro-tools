# Gratuity pro rata: predictions written before the code

16 December 2026. The third proviso to section 53(2) of the Code on Social Security 2020 reads: "Provided also that in the case of an employee employed on fixed term employment or a deceased employee, the employer shall pay gratuity on pro rata basis." The section does not say what pro rata means. The page has until now printed a bullet saying it does not compute the figure for that class.

That bullet was honest and it left the reader with nothing on exactly the class the Code newly covers. This unit computes it.

## The reading taken, and how it is stated on the page

Service-proportional: the same fifteen days' wages per year and the same twenty-six day month, applied to the service as a fraction of a year rather than to whole years counted by the six-month rounding rule. A month is one twelfth of a year; days past the last completed month are a fraction of that month, using the number of days in the calendar month they fall in, so no thirty-day convention is introduced.

The page leads with that figure as its answer, and states in one line that the section says pro rata without defining it, that this is the service-proportional reading, and what the six-month rounding rule would have given instead. One number first, the reasoning beneath it, per the rule recorded in DELIVERY.md at 0e34c998.

## Predictions

P1. Ordinary-class output is unchanged: all 5,006 cases in the existing oracle comparison stay at zero differences, because the class defaults to ordinary and no code path for it is edited.

P2. Salary 45,000, service 4 years 6 months, ordinary class: 4 years counted, 45,000 x 15 x 4 / 26 = Rs 1,03,846.15. Same dates, fixed-term: 4.5 years of service, 45,000 x 15 x 54 / (26 x 12) = Rs 1,16,826.92. The pro rata figure is 12.5 per cent higher, and the page prints the rounded reading beneath it as the alternative.

P3. Salary 30,000, service 2 years exactly, fixed-term: pro rata 30,000 x 15 x 24 / (26 x 12) = Rs 34,615.38. The ordinary class at the same dates prints nothing payable, because the five-year condition is not met. The page must not print "nothing is payable" for the fixed-term class: the second proviso waives the five years where employment ends on expiry of a fixed term, and printing the ordinary lead over a pro rata figure would be the page contradicting its own number.

P4. At 412px the new class control renders as three options, the longest label wraps to at most two lines, every tap target is at least 48px, and there is no horizontal scroll.

P5 (expected miss, stated in advance). The "How the years were counted" block prints a line reading "Years the scheme counts". For a pro rata class that line is wrong the moment the service is not a whole number of years, because the figure does not use a whole number of years. If the unit ends without that line changing, the page carries a false statement next to a correct figure.

P6. The statement text copied out of the page names the class and the reading, so a reader pasting it to an employer is not quoting a figure whose basis is invisible.

## What is not claimed

That this is what a tribunal would award. The section is silent, the reading is stated, and the alternative is named. That is the whole claim.

## Results, measured after the build

P1 held. `gr-crosscheck`: 41 checks, 5,006 oracle cases, 0 differences. The ordinary path is untouched.

P2 held. Ordinary class at 45,000 for 4 years 6 months shows Rs 1,03,846.15 and the five-year lead. Fixed-term shows Rs 1,16,826.92, the pro rata lead, and the line beneath naming the section, the reading, the rounding figure (Rs 1,03,846.15) and the difference (Rs 12,980.77) in rupees.

P3 held. Fixed-term at 30,000 for two years shows Rs 34,615.38 with a pro rata lead; the ordinary class at the same dates shows the five-year refusal. The refusal does not sit over the pro rata figure.

P4 held. At 412px the control is 48px tall, sets 16px text, three options, no horizontal scroll (0px overflow), and the pro rata figure survives the phone viewport.

P5 held, and it was fixed: the years block now reads "Years of service the figure uses: 4.5, proportional and not rounded", and the rounding line carries "This figure does not use the rounding rule".

P6 held. The statement names the class, the pro rata basis, the service in years, and the reading, so a pasted figure carries its basis.

## Misses

M1, found by looking at the rendered page and not by any prediction. The sentence directly under the figure was still `yearsSentence`, so the page read "Rs 1,16,826.92 ... so the scheme counts 4 years" - a figure worked out on four and a half years described as four. P5 anticipated that failure in the years block and did not anticipate it in the sentence beside the number, which is the more prominent of the two. Fixed, and the suite now asserts both that the sentence names 4.5 and that it does not say "counts 4 years".

M2, a defect in this suite rather than the page. The first version drove the class control and got the ordinary figure back, because the page's field wiring is a fixed list of input ids and the new select was not in it: the control rendered, read as ordinary, and the reader would have seen no change. Caught only because the suite asserted the figure rather than the presence of the control. The select is now in `FIELDS` and in `DEFAULTS`.

## What this unit did not do

The full 123-suite run. It exceeds one run window at roughly 14 seconds a suite; the suites that touch this page and the fleet checks that count every page were run and are green (build-gr --check byte-identical and two builds agree, gr-page 34, gr-prorata 34, money-format 14 of 14, nav, phone-gate 15 of 57 with nothing regressed). The full run is owed on the next wake.

## M3 and M4, found by main reading the built page

M3. The years table stated the rounding rule's conclusion in the operative position: "6 months and 0 days: not more than six months, so it does not count as a year" sat directly above "Years of service the figure uses: 4.5". A reader scanning the table reads a rule saying the six months do not count and then a figure built on them counting. Fixed by putting the operative row first and the rounding rule beneath it, labelled "For comparison, the six-month rule", ending "This class is paid pro rata, so those months do count". The suite now asserts that the operative row comes before the comparison, that the comparison is labelled, and that it says which rule was applied.

M4. The same defect in the statement, which is the copy that leaves the page and reaches payroll: "so the scheme counts 4 years" was followed by "Gratuity worked out: Rs 1,16,826.92 on a pro rata basis over 4.5 years". Fixed the same way, and the suite now asserts that the statement does not match "so the scheme counts N years" and does name the years the figure used.

M1 to M4 are one defect, not four: the rounding rule's conclusion surviving into a place the pro rata figure does not use it. It was fixed in the sentence beside the figure, then in the years table, then in the statement, each time after someone looked at the rendered output. The lesson is that the fix has to be applied to every place the rule is *described*, not only the place the number is produced, and the checks have to assert the description rather than the value.

## M5, and the evidence rule that came out of it

M5. The bullet list under "What this checks" still stated the rounding rule as the page's rule for every class. It now ends "For the two pro rata classes it does not apply that rounding at all, and says so beside the figure." Verified in a screenshot of the rendered bullet at build 7444480.

Five descriptions of one rule on one page: the sentence beside the figure, the years table, the statement, the bullet list, and the model of it in the pre-registration. Four were wrong for a pro rata figure in some build tonight. The arithmetic was right in every build.

Evidence rule, from main: one screenshot per claimed fix, taken after that fix, and the claim names the build it came from. I attached a screenshot taken before the statement fix and described it as showing the fix, twice in a row. The artefact is evidence only when it is identified by the build that produced it.

Structural fix, owed: compose the sentence about the years from the same function that computes the figure, so the description and the number cannot disagree and a sixth place cannot be missed. Five patches is the signal to stop patching.

## The acceptance test for the structural fix

From main, 07:01. The structural fix is not proven by the current five places agreeing - five patches produce that. It is proven by adding a SIXTH class and getting a correct sentence about the years without editing any sentence: if the description is composed from the function that computes the figure, a new class produces its own correct description for free; if it needs an edit, the composition is not real and the change is a sixth patch with extra steps.

The sixth class is a throwaway test class, not a shipped one, and the result is recorded here either way.

## The structural fix, and its acceptance test result

`yearsDescription(result)` in gratuity.mjs now composes every description of the years: the sentence under the figure, the rows of the years table, and the statement that goes to payroll. A class declares one thing, `yearMode` in `EMPLOYMENT_CLASSES` - `rounded` or `proportional` - and the sentences are written from that and the numbers already computed. The template holds no sentence about the years of its own.

ACCEPTANCE TEST, run and deleted: two throwaway classes were added to `EMPLOYMENT_CLASSES` as data only, `probeProp` (proportional) and `probeRounded` (rounded), with no sentence anywhere edited.

  probeProp, 45,000 for 4y6m, figure 1,16,826.92
    sentence: Service of 4 years and 6 months, used as 4.5 years because this class is paid in proportion to service rather than in whole years.
    rows: Years of service the figure uses => 4.5, proportional and not rounded; For comparison, the six-month rule => ... This class is paid pro rata, so those months do count
  probeRounded, same dates, figure 1,03,846.15
    sentence: Service of 4 years and 6 months exactly, which is not more than six months in the last year, so the scheme counts 4 years.
    rows: What the last year comes to, and the rule => ... does not count as a year; Years the scheme counts => 4

Verdict: PASS. Both modes produced correct descriptions for classes that did not exist when the sentences were written, so the composition is real and not a sixth patch. The probe files were deleted after running and nothing untracked remains in tests/.
