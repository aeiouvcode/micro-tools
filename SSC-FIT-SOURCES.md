# What the SSC fitter's figures rest on, and how to re-check them

The page's whole value is that its numbers are current and sourced. That is also the thing that rots: the Commission
publishes a new notice, the page keeps printing the old window, and it does so confidently. This file is the re-check
procedure so that the date on the page is real rather than decorative.

## The four sources, as read on 16 December 2026

1. **SSC notice, Junior Engineer Examination 2022, 12.08.2022** - https://ssc.nic.in/SSCFileServer/PortalManagement/UploadedFiles/notice_eng_je_12082022.pdf
   Paras 11.2 and 11.4: photograph JPEG 20 KB to 50 KB at about 3.5 cm x 4.5 cm; signature JPEG 10 to 20 KB at
   4.0 cm x 2.0 cm.
2. **SSC important instructions, 24.09.2021** - https://ssc.nic.in/SSCFileServer/PortalManagement/UploadedFiles/Instructions_rhq_24092021.pdf
   Photograph content rules (face about 40% of the area, no cap, no spectacles, both ears visible); signature 4.0 cm x
   3.0 cm in the upload panel.
3. **SSC Frequently Asked Questions, 08.03.2019** - https://ssc.nic.in/SSCFileServer/PortalManagement/UploadedFiles/Frequently%20Asked%20Questions_08_03_2019.pdf
   Signature 4.0 cm x 3.0 cm, and at least 75% of the frame.
4. **SSC instructions to candidates for uploading of signatures, 15.08.2024** - https://ssc.gov.in/api/attachment/uploads/masterData/NoticeBoards/instructions_photo_signature_15_08_2024.pdf
   Signature should occupy at least 80% of the box.

## The disagreement, and which document is most recent

For a reader picking this up cold, so it does not have to be re-derived every month:

- **12.08.2022** - SSC notice, JE Examination 2022, para 11.4: signature **4.0 cm x 2.0 cm**.
- **24.09.2021** - SSC important instructions, upload panel: signature **4.0 cm x 3.0 cm**.
- **08.03.2019** - SSC FAQ: signature **4.0 cm x 3.0 cm**, and at least 75 per cent of the frame.
- **15.08.2024** - SSC instructions on uploading signatures: at least 80 per cent of the box. This is the most recent
  document of the four, and it sets no height.

So the height disagreement is 2.0 cm (2022) against 3.0 cm (2019 and 2021), and **the 2022 notice is the most recent
document that states a height**. The page prints both heights, sorts the table newest first, and says in one sentence
that the later document is the one most likely to govern while the notice for the reader's own examination is the one
that actually does. It does not pick, and it should not: it cannot see which examination the reader is applying for.

The KB windows do not disagree anywhere: photograph 20 KB to 50 KB, signature 10 KB to 20 KB, in every document that
states one.

## The re-check, in order

1. Fetch all four URLs. If one has moved, search ssc.nic.in and ssc.gov.in for the same title and date rather than
   substituting a third-party page: an exam-prep site's restatement is not the Commission's rule.
2. Compare three figures against the page's table: the photograph KB window, the photograph centimetres, and the
   signature KB window. Then the two signature heights, which disagree between documents and are the reason the table
   has a Date column.
3. If nothing changed: update `data-checked` on the page (and the sentence that prints it) to today's date, run
   `node tests/nav.mjs` to restamp, run `node tests/ssc-fit-gate.mjs`, commit.
4. If a figure changed: change the table row, keep the old row with its date if it explains a disagreement rather than
   correcting it, and add one sentence to the order note naming what changed and when. Do not silently replace a
   figure - a person may be holding a notice that says the old one.
5. If a source has disappeared entirely: say so in the page's checked line ("the 2022 notice is no longer at the URL
   this page cites") rather than dropping the row. An unverifiable figure is worse than a dated one.

## The gate that makes this fail on its own

`tests/ssc-fit-gate.mjs` reads `data-checked` from the page and fails when it is more than 365 days old, and warns
loudly past 120. A page whose value is current rules cannot be allowed to pass indefinitely on a date nobody renewed.
