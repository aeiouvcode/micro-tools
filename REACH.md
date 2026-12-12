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

## What this lane will keep measuring

`tests/indexing.json` records, per page, whether the canonical URL is indexed and whether the page ranks for the
question it answers, with the evidence and the date. `tests/indexing.mjs` fails if the record is incomplete,
unevidenced, or more than thirty days old, and prints the tally every run. Until one of those numbers moves,
every report from this lane says **built and measured, no evidence of use**, and not "shipped".
