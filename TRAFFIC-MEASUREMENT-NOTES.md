# Traffic measurement: one decision

Written 12 December 2026. Nothing in this file is implemented. No page has been changed, no account
has been created, no script has been added. It is here so the question is one item with a
recommendation and can be answered in a word.

**Answer format:** `1 -> b`, one line, number and letter.

---

## The gap

The fleet is 38 pages (34 of them carrying worked cases) and 60+ gates. Every gate measures whether a page is *correct*: whether the
arithmetic is right, whether the verdict colours differ, whether the statutory rate is current,
whether the served bytes match the tree. Not one of them measures whether a page is *reached*.

For a lane whose point is money tools that earn through traffic, ads or subscriptions, that is the
number that decides whether any of this was worth doing, and right now it is unknown and unknowable
from inside the build. GitHub Pages serves no access logs and runs no counters. There is no file to
read and no endpoint to query.

The cheapest honest thing that exists today, and it is free, is GitHub's own repo page under
Insights → Traffic. It counts views of `github.com/aeiouvcode/micro-tools`, not of the published
pages, and it shows referrers for the repo only. It answers a different question. It is worth a look
once, not a substitute.

---

## The constraint it has to fit

- **Local-first, no backend.** Today every page loads with **zero requests off its own origin**: no
  page carries a `<script src>`, no page links a third-party stylesheet or font, and the only
  outbound URLs are citation anchors, which fire nothing until clicked. An analytics counter is, by
  definition, the first exception to that.
- **GitHub Pages cannot set response headers.** Anything that needs a header (CSP, `Referrer-Policy`,
  edge injection) is unavailable.
- **Privacy.** No page stores anything about the reader. The password page draws from
  `crypto.getRandomValues` and writes nothing to storage, the URL or a share link (checked, below).
- **Removable.** Taking it out again must be one line per page, not a migration.

---

## 1. Do we put a traffic counter on the pages, and which one?

### a. No. Leave the fleet with no measurement
- **What it collects:** nothing.
- **Account:** none. **Cookies:** none. **Third-party script:** none. **Works on Pages:** trivially.
- **Cost:** zero money, zero privacy, zero maintenance.
- **What it costs otherwise:** the lane stays unmeasurable. Every later decision, keep building or
  stop, add ads or don't, is then a guess dressed as judgement. The work already done cannot be
  shown to have reached anyone.

### b. GoatCounter, hosted, free — **RECOMMENDED**
- **What it collects:** per hour, a count per page path and a count per referrer; per day, the same
  with browser name and version, operating system, country, language and screen width, each as a
  separate count with **no way to link any row to another**. It does not store IP addresses, the full
  User-Agent, or any tracker ID. It keeps `site + IP + User-Agent` in memory for up to 8 hours to
  avoid double-counting a session, and that mapping never reaches the database. Any of the fields can
  be switched off in the site settings.
- **Account he must create:** yes. Signup takes an account name (becomes
  `<name>.goatcounter.com`), an email address and a password. The site domain field is **optional**,
  so no domain ownership proof is needed and no DNS change is needed for the basic setup.
- **Cookies:** none on his pages. GoatCounter's own site sets a login cookie for the dashboard, which
  is a different thing from what a visitor's browser gets.
- **Third-party script:** yes, one: `gc.zgo.at/count.js`, about 3.5 KB, async. There is also a
  JavaScript-free option (a 1×1 pixel) if he ever wants the pages to hold no script at all.
- **Works on GitHub Pages without headers:** yes. It is a plain script tag; nothing needs a header.
- **Free tier:** the hosted service is free for "reasonable public usage" (their words), donation
  supported, with no published pageview ceiling and no metered plan to upgrade into.
- **Removal:** delete one line from each page, or flip the build flag. No account action needed to
  remove the code; deleting the account deletes the data, with backups for up to 30 days.
- **What it misses, and this matters:** their own FAQ estimates **about a third of pageviews are
  lost to adblockers**, because the common blocklists include `goatcounter.com`. The number is a
  floor, not a count. Also: one maintainer, donation funded, so it is a service that could change.

### c. Cloudflare Web Analytics, free
- **What it collects:** page views, paths, referrers, country, device type, browser and operating
  system. No client-side state (no cookies, no `localStorage`), no fingerprinting by IP or User-Agent.
  Unsampled beacon data is kept 7 days, then aggregated to about 10%; the dashboard shows six months.
- **Account he must create:** yes, a Cloudflare account. Adding the hostname does **not** require
  moving the domain's nameservers: there is a documented path for "sites not proxied through
  Cloudflare" that is exactly a JS snippet copied from the dashboard.
- **Cookies:** none. **Third-party script:** yes, `static.cloudflareinsights.com/beacon.min.js`.
- **Works on GitHub Pages without headers:** yes, via the snippet. The edge-only mode (no code on the
  page) requires the site to be proxied through Cloudflare, which a `github.io` site is not.
- **Free tier:** free, no published ceiling on pageviews. Site limit for non-proxied sites is capped
  per account, far above one site.
- **Removal:** delete the snippet line and remove the site from the dashboard.
- **What it misses:** it is a CDN operator's analytics, so the same privacy objection people raise
  about Google applies in kind, even though the technical collection here is genuinely cookieless.
  Its beacon is blocked less often than GoatCounter's, so its number is closer to complete.

### d. Plausible, hosted
- **What it collects:** page views, paths, referrers, country, browser, OS, device, plus goals and
  funnels. No cookies, no persistent identifiers, no cross-site tracking. Hosted in the EU.
- **Account he must create:** yes, plus the domain added to the dashboard.
- **Cookies:** none. **Third-party script:** yes, from `plausible.io`. **Works on Pages:** yes.
- **Free tier:** **none for ongoing use.** A 30-day trial, then from **$9/month** at up to 10k
  monthly pageviews. It is the best dashboard of the three and the only one that is paid from the
  first pageview.
- **Removal:** delete the script line, cancel the subscription. Its code is open source, so a
  self-hosted copy is possible, which needs a server.

### e. Self-hosted GoatCounter on a small server
- **What it collects:** whatever it is configured to, under his control.
- **Account:** none with a vendor; a server, a domain and a TLS certificate with someone.
- **Cost:** about $5/month and ongoing maintenance, plus a second thing that can break.
- **Why it is listed and not recommended:** it adds a backend, which contradicts the architecture
  this fleet is built on. It is the only option that keeps every byte in his own hands.

---

## What changes in the repo if he says yes (any of b, c or d)

1. One script line added to each of the 38 pages by the fleet generator, behind a single flag in
   `gen-fleet.py`, so the pages are identical to today's when the flag is off.
2. The property "every page loads with zero requests off its own origin" is replaced by a gate with
   a narrower claim: **exactly one** off-origin request, to the one known analytics host, and **zero**
   when the flag is off. That gate gets the same treatment as every other one here: shown to fail by
   pointing it at a page with a second external host, then shown green.
3. A gate that no page sets a cookie or writes to `localStorage`, `sessionStorage` or the URL. True
   today by inspection; it would become enforced rather than asserted.
4. Removal is flipping the flag and rebuilding. The account can be deleted separately, and nothing on
   the pages depends on it existing.

## What does not change

No page gains an account, a login, a form or a backend. No page sends anything the reader typed.
The tools stay usable with the network blocked, except that the counter silently fails to record,
which is the correct failure.

---

## Recommendation

**1 → b.** This agrees with the read that GoatCounter is the right default: open source, no cookies,
no personal data, about 3.5 KB, free, and removable by deleting one line.

One caveat I would put in front of him rather than behind: **GoatCounter's own estimate is that about
a third of pageviews never arrive** because adblockers block its domain. So the number it shows is a
floor. For "did anyone use this at all", a floor is enough. For "how many people used this", it is
not, and the honest answer at that point is to add Cloudflare's beacon alongside it, which doubles the
scripts on the page. Start with one. Add the second only when a real decision turns on the absolute
number.

If he would rather not create a GoatCounter account and does not care about the code being open,
**1 → c** is the least effort: free, no ceiling, cookieless, and a number that is closer to complete.

---

## Sources, read 12 December 2026

- GoatCounter privacy policy, 8 June 2025 revision: <https://www.goatcounter.com/help/privacy> —
  stored fields, the 8-hour in-memory session map, no cookies or `localStorage`.
- GoatCounter getting started: <https://www.goatcounter.com/help/start> — the script line and the
  pixel option.
- GoatCounter FAQ: <https://www.goatcounter.com/help/faq> — adblocker estimate of about a third,
  self-hosting, custom domain.
- GoatCounter home: <https://www.goatcounter.com/> — "free for reasonable public usage", ~3.5 KB,
  open source. Signup fields: <https://www.goatcounter.com/signup> (domain optional).
- Cloudflare Web Analytics, getting started:
  <https://developers.cloudflare.com/web-analytics/get-started/> — the "sites not proxied through
  Cloudflare" snippet path.
- Cloudflare Web Analytics, limits and FAQ:
  <https://developers.cloudflare.com/web-analytics/limits/> — site limits, 7-day unsampled retention,
  6 months of history, CORS requirement on hostname match.
- Cloudflare Web Analytics product page: <https://www.cloudflare.com/web-analytics/> — free, no
  client-side state, no fingerprinting.
- Plausible, privacy: <https://plausible.io/privacy-focused-web-analytics> — no cookies, no personal
  data, no consent banner; pricing from $9/month at 10k pageviews, 30-day trial.

## What was checked in the repo for this note, 12 December 2026

- All 38 pages were loaded in a headless browser and made **no request off their own origin**
  (`tests/no-external.mjs`, shown to fail by adding one third-party script line to one page).
- No page in the repo carries a `<script src>` to a third party, a third-party stylesheet or a
  third-party font. The only off-origin URLs in the pages are citation anchors.
- `password-generator.html` calls `crypto.getRandomValues` twice and never calls `Math.random`.
- No page in the repo reads or writes `localStorage`, `sessionStorage`, `location.hash`,
  `history.replaceState`, `URLSearchParams` or `document.cookie`, and no page has a share link. The
  only clipboard use is the copy buttons, which copy the output the reader asked for.
