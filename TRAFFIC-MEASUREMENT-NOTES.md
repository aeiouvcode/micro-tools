# Traffic measurement and the hostname: two decisions

Written 12 December 2026. Nothing in this file is implemented. No page has been changed, no account
has been created, no domain has been bought, no script has been added. It is here so the question is
two items with a recommendation each, and can be answered in a word.

**Answer format:** `1 -> b, 2 -> b`, one line, numbers and letters.

---

## The gap

The fleet is 38 pages (34 of them carrying worked cases) and 60+ gates. Every gate measures whether a
page is *correct*: whether the arithmetic is right, whether the verdict colours differ, whether the
statutory rate is current, whether the served bytes match the tree. Not one of them measures whether a
page is *reached*.

For a lane whose point is money tools that earn through traffic, ads or subscriptions, that is the
number that decides whether any of this was worth doing, and right now it is unknown and unknowable
from inside the build. GitHub Pages serves no access logs and runs no counters. There is no file to
read and no endpoint to query.

The cheapest honest thing that exists today, and it is free, is GitHub's own repo page under
Insights → Traffic. It counts views of `github.com/aeiouvcode/micro-tools`, not of the published
pages, and its referrers are for the repo only. It answers a different question. Worth a look once,
not a substitute.

---

## 1. Do we keep `aeiouvcode.github.io`, or move the fleet to a domain he owns?

This comes first because the analytics answer depends on it.

### The options, one line each

- **a. Keep `aeiouvcode.github.io`.** No spend. The site can never be proxied, so server-side analytics is impossible and every counter below is a script that breaks the zero-external-requests property.
- **b. Buy a domain and move the fleet to it. ← recommended** One registration a year, about ten minutes of DNS and one `CNAME` file. Unlocks proxying, and with it a counter that adds nothing to any page.
- **c. Buy the domain now, move the pages later.** Same spend as b, no risk to the live site today, but it only pays off when the move happens.

### Why

### a. Keep `aeiouvcode.github.io` (status quo)
- **Cost:** nothing, today.
- **What it forecloses:** a `github.io` hostname is GitHub's DNS. He cannot point it at Cloudflare or
  anyone else, so the site can never be proxied, and Cloudflare's server-side analytics, the kind that
  measures every request at the edge with **no script on the page at all**, is only available to
  traffic proxied through Cloudflare. Not at any price, short of a domain. So the choice below stays a
  choice between two beacons, both of which break the fleet's zero-external-requests property.
- **What else it costs:** every project shares one origin, so none of them builds its own standing;
  the hostname reads as a hobby to anyone who notices it; and it is not something that can be put on
  a card, an invoice or a listing as a business asset.

### b. Buy a domain and move the fleet to it — **RECOMMENDED**
- **What it costs:** a registration. Cloudflare Registrar sells at the registry's price with no
  markup, so a `.com` is single-digit to low-teens dollars a year and a `.in` is less; check the
  registrar's own page at the time, prices move. Plus about ten minutes of setup.
- **What the setup is:** add the domain in the repository's Pages settings (this writes a `CNAME` file
  into the repo), then at the DNS provider point the apex at GitHub Pages with `A`/`ALIAS` records and
  `www` with a `CNAME` to `aeiouvcode.github.io`. GitHub issues the certificate and redirects between
  apex and `www` automatically; "Enforce HTTPS" is one checkbox. DNS changes can take up to 24 hours.
- **What it unlocks, in order of value:** Cloudflare proxying, and therefore **server-side analytics
  with zero scripts on any page**, which keeps the property the whole fleet is built on; a CDN and
  caching in front of Pages; one subdomain per project so each tool can stand on its own; and a name
  that can be put on a listing, an invoice or a business profile.
- **What it does not do:** it does not change any page's content, it does not make the tools earn, and
  it does not by itself tell him anything about visitors. It removes the structural block.

### c. Buy the domain now, move the pages later
- Same spend as b, no risk to the live site today. The domain can sit parked (or point at Pages for a
  single landing page) while the fleet moves one project at a time.
- **Cost:** the registration, and the discipline of actually doing the move later.

**Recommendation: 1 → b.** It is the cheapest item on the whole list that changes what the work is
worth, and without it the analytics decision below is permanently the worse version of itself.

---

## 2. Do we put a traffic counter on the pages, and which one?

### The options, one line each

- **a. Nothing.** No spend, no script, no data. The lane stays unmeasurable.
- **b. GoatCounter, hosted, free. ← recommended if 1 is a** No cookies, no personal data, one ~3.5 KB script, free, removable by deleting one line. Loses about a third of pageviews to ad-blockers by its own estimate.
- **c. Cloudflare Web Analytics. ← recommended if 1 is b** Free, cookieless. As a script on Pages it is a beacon like the others; once the domain is proxied it becomes edge analytics with **no script on any page**.
- **d. Plausible.** Best dashboard, no cookies, but $9 a month from the first pageview.
- **e. Self-host GoatCounter.** Full control, a few dollars a month, and a backend to keep alive, which contradicts the architecture.

### Why

### a. No. Leave the fleet with no measurement
- **What it collects:** nothing. **Account:** none. **Cookies:** none. **Script:** none.
- **Cost:** zero money, zero privacy, zero maintenance.
- **What it costs otherwise:** the lane stays unmeasurable, and every later decision (keep building,
  stop, add ads, charge) is a guess dressed as judgement.

### b. GoatCounter, hosted, free — **RECOMMENDED if 1 → a**
- **What it collects:** per hour, a count per page path and per referrer; per day, the same plus
  browser name and version, operating system, country, language and screen width, each as a separate
  count with **no way to link one row to another**. It does not store IP addresses, the full
  User-Agent, or any tracker ID. It keeps `site + IP + User-Agent` in memory for up to 8 hours to
  avoid double-counting a session, and that mapping never reaches the database. Any field can be
  switched off in the site settings.
- **Account he must create:** yes. An account name (becomes `<name>.goatcounter.com`), an email and a
  password. The site domain field is **optional**, so no domain and no DNS change are needed.
- **Cookies:** none on his pages. Its own dashboard login sets a cookie on goatcounter.com, which is a
  different thing from what a visitor's browser gets.
- **Third-party script:** one, `gc.zgo.at/count.js`, about 3.5 KB, async. A JavaScript-free 1×1 pixel
  option exists if he ever wants the pages to hold no script at all.
- **Works on GitHub Pages without headers:** yes, it is a plain script tag.
- **Free tier:** the hosted service is free for "reasonable public usage", donation supported, with
  no published pageview ceiling and no metered plan to upgrade into.
- **Removal:** delete one line per page, or flip the build flag. No account action needed to remove
  the code; deleting the account deletes the data, with backups for up to 30 days.
- **What it misses:** their own FAQ estimates **about a third of pageviews are lost to adblockers**,
  because the common blocklists include `goatcounter.com`. The number is a floor, not a count. Also:
  one maintainer, donation funded.

### c. Cloudflare Web Analytics, free
- **What it collects:** page views, paths, referrers, country, device type, browser, operating
  system. No client-side state (no cookies, no `localStorage`), no fingerprinting by IP or
  User-Agent. Unsampled beacon data is kept 7 days, then aggregated to about 10%; six months of
  history in the dashboard.
- **Account he must create:** yes, a Cloudflare account, and the hostname added to it. Adding the
  hostname does **not** require moving nameservers: there is a documented path for sites not proxied
  through Cloudflare that is exactly a JS snippet copied from the dashboard.
- **Cookies:** none. **Third-party script:** yes, `static.cloudflareinsights.com/beacon.min.js`.
- **Works on GitHub Pages without headers:** yes, via the snippet.
- **The catch, and it is the one that matters here:** Cloudflare's **edge** analytics, the kind that
  needs no script and cannot be blocked, is available only to traffic proxied through Cloudflare,
  which needs the domain's DNS. On a `github.io` hostname that is impossible. So on Pages this is a
  beacon like the others, and Cloudflare says plainly that its beacon is blocked by ad-blockers.
- **Free tier:** free, no published pageview ceiling; the non-proxied site limit is far above one site.
- **Removal:** delete the snippet line, remove the site from the dashboard.
- **With 1 → b, this changes shape:** once the domain is on Cloudflare's DNS, edge analytics needs no
  code on any page and nothing can block it. That is the only option here that keeps the fleet's
  zero-external-requests property intact.

### d. Plausible, hosted
- **What it collects:** page views, paths, referrers, country, browser, OS, device, goals, funnels. No
  cookies, no persistent identifiers, no cross-site tracking. Hosted in the EU.
- **Account:** yes, plus the domain added. **Cookies:** none. **Script:** yes, from `plausible.io`.
  **Works on Pages:** yes.
- **Free tier: none for ongoing use.** A 30-day trial, then from **$9/month** at up to 10k monthly
  pageviews. The best dashboard of the three and the only one paid from the first pageview.
- **Removal:** delete the script line, cancel the subscription.

### e. Self-hosted GoatCounter on a small server
- **What it collects:** whatever it is configured to, under his control. **Account:** none with a
  vendor; a server, a domain and a certificate from someone. **Cost:** a few dollars a month plus
  maintenance, and a second thing that can break.
- **Why it is listed and not recommended:** it adds a backend, which contradicts the architecture this
  fleet is built on. It is the only option that keeps every byte in his own hands.

---

## What already exists, with the switch off

The mechanism is built and does nothing: `analytics.mjs` plus `analytics.json` (`enabled: false`), which
injects the vendor's own snippet before `</body>` for whichever branch he picks. `tests/analytics-flag.mjs`
proves the part that matters while the answer is outstanding: **with the flag off, every one of the 38
pages it writes is byte-identical to the page in the tree**, so the live site cannot drift. It also
proves the two snippets are each added exactly once, that a counter with no site code or token is
refused rather than shipped broken, and that no page in the tree carries a counter today. Run
`node analytics.mjs --check` and it fails if the flag and the tree ever disagree.

When he answers, it is one field in that file, not a rebuild of the idea. No account, site code or
token exists anywhere in the repo, and none is needed until he says yes.

## What changes in the repo if he says yes

1. **If 1 → b:** a `CNAME` file at the repo root, written by the Pages setting rather than by hand, and
   one line in the build that knows the canonical origin so the `rel=canonical` links and the copy
   buttons stop naming `aeiouvcode.github.io`. Nothing else changes; Pages serves the same bytes.
2. **If 2 → b, c or d:** one script line in each of the 38 pages, added by the fleet generator behind a
   single flag in `gen-fleet.py`, so with the flag off the pages are byte-identical to today's.
3. The property "every page loads with zero requests off its own origin" is replaced by a gate with a
   narrower claim: **exactly one** off-origin request, to the one known analytics host, and **zero**
   when the flag is off. That gate gets the treatment every gate here gets: shown red by pointing it at
   a page with a second external host, then green.
4. A gate that no page sets a cookie or writes to `localStorage`, `sessionStorage` or the URL. True
   today by measurement (`tests/no-external.mjs` and `tests/pw-page.mjs`); it becomes enforced.
5. Removal is flipping the flag and rebuilding.

**If 1 → b and 2 → c, item 3 does not apply at all:** edge analytics adds no request from the browser,
so the zero-external-requests property survives unchanged and the gate stays as strict as it is now.

---

## Recommendation

**1 → b, then 2 → c.** Buy the domain, put it behind Cloudflare, and use edge analytics: no script on
any page, nothing for a blocker to block, and the property the fleet is built on is preserved rather
than traded away. The only ongoing cost is the registration.

**If he does not want a domain yet, 2 → b.** GoatCounter is the right default among the beacons: open
source, no cookies, no personal data, about 3.5 KB, free, removable by deleting one line. With one
caveat in front of him rather than behind it: **about a third of pageviews never arrive**, by their own
estimate. A floor is enough for "did anyone use this at all", and not enough for "how many people used
this". At that point the honest move is Cloudflare's beacon alongside it, which doubles the scripts.

**If he would rather not create a GoatCounter account and does not care about the code being open,
2 → c on its own** is the least effort of the beacons: free, no ceiling, cookieless, and a number that
is closer to complete.

---

## Sources, read 12 December 2026

- Cloudflare Web Analytics FAQ: <https://developers.cloudflare.com/web-analytics/faq/> — edge
  analytics "available to any customer who proxies traffic through Cloudflare" and "cannot be
  blocked"; the beacon is blocked by ad-blockers; the `/cdn-cgi/rum` vs `cloudflareinsights.com`
  endpoints.
- Cloudflare Web Analytics, getting started:
  <https://developers.cloudflare.com/web-analytics/get-started/> — the "sites not proxied through
  Cloudflare" snippet path, and the proxied automatic-injection path.
- Cloudflare Web Analytics, limits: <https://developers.cloudflare.com/web-analytics/limits/> — site
  limits, 7-day unsampled retention, 6 months of history.
- Cloudflare Web Analytics product page: <https://www.cloudflare.com/web-analytics/> — free, no
  client-side state, no fingerprinting.
- GitHub Pages, managing a custom domain:
  <https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site>
  — `CNAME` file written by the setting, apex `A`/`ALIAS`, `www` `CNAME`, automatic certificate and
  redirects, "Enforce HTTPS", 24-hour propagation.
- Cloudflare Registrar: <https://www.cloudflare.com/products/registrar/> — at-cost pricing, no markup.
- GoatCounter privacy policy, 8 June 2025 revision: <https://www.goatcounter.com/help/privacy> —
  stored fields, the 8-hour in-memory session map, no cookies or `localStorage`.
- GoatCounter getting started: <https://www.goatcounter.com/help/start> — the script line, the pixel.
- GoatCounter FAQ: <https://www.goatcounter.com/help/faq> — adblocker estimate of about a third,
  self-hosting, custom domain. Home page: "free for reasonable public usage", ~3.5 KB, open source.
  Signup: <https://www.goatcounter.com/signup> (domain optional).
- Plausible: <https://plausible.io/privacy-focused-web-analytics> — no cookies, no personal data, no
  consent banner; pricing from $9/month at 10k pageviews, 30-day trial.

## What was checked in the repo for this note, 12 December 2026

- All 38 pages were loaded in a headless browser and made **no request off their own origin**
  (`tests/no-external.mjs`, shown red by adding one third-party script line to one page, green when
  restored).
- No page carries a `<script src>` to a third party, a third-party stylesheet or a third-party font.
  The only off-origin URLs are citation anchors and the `rel=canonical` link, neither of which fires a
  request.
- `password-generator.html` calls `crypto.getRandomValues` twice and never calls `Math.random`.
- No page reads or writes `localStorage`, `sessionStorage`, `location.hash`, `history.replaceState`,
  `URLSearchParams` or `document.cookie`, and no page builds a share link. The only clipboard use is
  the copy buttons.
