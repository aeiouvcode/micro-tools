#!/usr/bin/env python3
"""Fleet index, treatment A (the log). Self-contained: needs network, no other files.

Build-time rules:
  - every row is a live link: each ../<build>/ is fetched and only 200s are listed
  - the headline count is derived from the rows actually rendered, never typed
  - the micro-tools count is read off the live index at build time, never typed
  - the footer date is the date of this check
Writes fleet.html next to itself.
"""
import json, re, sys, os, urllib.request, datetime, html

BASE = "https://aeiouvcode.github.io/"
HOST = "../"          # February move to root: change to "./"
HERE = ""

copy = [
[
"vargmyra",
"09-17",
"look",
"a longhouse in Norrland you scroll through, room by room"
],
[
"afternoon",
"09-17",
"use",
"a chat agent that keeps its memory and tasks in your browser"
],
[
"frameforge-studio",
"09-17",
"use",
"a video editor with a timeline, cutting in the browser"
],
[
"edge-ai",
"09-18",
"use",
"what an on-device model can and cannot do, with a probe of your own hardware"
],
[
"open-muse",
"09-18",
"use",
"a personal agent with chat, goals, memory and a small local VM"
],
[
"skytether",
"09-18",
"play",
"a tether-swing run through a grid city"
],
[
"apex-tide",
"09-18",
"play",
"three laps on a track you steer with two arrows"
],
[
"micro-tools",
"09-18",
"use",
"thirty-two calculators that run without a server"
],
[
"proposal-forge",
"09-19",
"use",
"turns rough notes into a client proposal you can print"
],
[
"leadforge",
"09-19",
"use",
"a prospect list you fill by pasting a property listing"
],
[
"flipside",
"09-19",
"use",
"a reseller back office: listings, photos, and what you keep"
],
[
"harbor-mind",
"09-19",
"look",
"a storm-port traffic board, running on no key"
],
[
"keiryu",
"09-19",
"play",
"a mountain stream you fish with a tap"
],
[
"moss-ink",
"09-20",
"look",
"a generative field you drift a cursor through"
],
[
"moss-ink-godot",
"09-20",
"look",
"the same field study, rebuilt in Godot"
],
[
"talus",
"09-20",
"play",
"a valley trail where you collect stones"
],
[
"wildlight",
"09-20",
"play",
"a valley run you drag to steer"
],
[
"kestrel-9",
"09-20",
"play",
"a rail shooter: tap to shoot, drag to aim"
],
[
"kestrel9-godot",
"09-20",
"play",
"the same rail shooter, rebuilt in Godot"
],
[
"nightnet",
"09-21",
"play",
"a Godot build that loads to a canvas and no readable words"
],
[
"suikei-godot",
"09-21",
"play",
"a Godot fishing game on a clear stream"
],
[
"keep-the-light",
"09-21",
"look",
"a 9.4 MB Godot build that loads to a canvas and no words"
],
[
"clock-out",
"09-21",
"play",
"a stealth escape: cross the office before the clock turns"
],
[
"situation",
"09-21",
"look",
"a sample business dashboard with a forecast line"
],
[
"orbit-graph",
"09-21",
"use",
"projects drawn as nodes in a graph"
],
[
"pixelfold",
"09-22",
"use",
"converts HEIC, JPG and PNG without uploading them"
],
[
"qrfold",
"09-22",
"use",
"QR codes in your own colours, generated locally"
],
[
"paperfold",
"09-22",
"use",
"drops a PDF in and compresses it in the browser"
],
[
"temp-mail",
"09-22",
"use",
"throwaway inboxes"
],
[
"keyring-auth",
"09-23",
"use",
"a local authenticator: one vault, one passphrase"
],
[
"vault-key",
"09-23",
"use",
"a local encrypted vault with one passphrase"
],
[
"dev-memory",
"09-23",
"use",
"commit a note, retrieve it, in a local memory demo"
],
[
"vani",
"09-23",
"use",
"voice typing that runs on the device, once a model is loaded"
],
[
"gazescope",
"09-23",
"use",
"nine-point webcam calibration and a gaze readout"
],
[
"cubeflow",
"09-23",
"use",
"a camera pointed at a Rubik's cube, coaching the solve"
],
[
"linefold",
"09-23",
"play",
"a transit game: drag a line from one station to another"
],
[
"outward",
"09-23",
"play",
"an arrow puzzle: tap an arrow whose path is clear"
],
[
"increment",
"09-23",
"play",
"five days aboard a space station; the timeline is the job"
],
[
"tilth",
"09-23",
"play",
"a small valley life, starting on day one"
],
[
"ukiyo-tide",
"09-27",
"look",
"a woodblock sea you touch"
],
[
"low-tide",
"09-27",
"look",
"a coastal piece in four hours, scrolled"
],
[
"ljusvik",
"09-27",
"look",
"a house by the water you scroll through"
],
[
"hitofuri",
"09-28",
"play",
"a sumi-e sword duel decided by reading one strike"
],
[
"aurelia",
"09-28",
"use",
"reads a written score and plays it with sampled instruments"
],
[
"patiala-flatball",
"09-29",
"look",
"Patiala on a globe you drag to turn"
],
[
"tiny-patiala",
"09-29",
"look",
"an old-city view with a kite in it"
],
[
"tidemill",
"09-29",
"play",
"tap the sea to raise land"
],
[
"kin-living-pond",
"09-29",
"play",
"a pond you feed, startle and orbit"
],
[
"hushfield",
"09-29",
"look",
"a quiet field with rain and nothing to catch up on"
],
[
"how-to-live-better",
"09-29",
"read",
"chapters on spending money, time and effort, each with its sources"
],
[
"afterimage-index",
"09-29",
"look",
"twelve plates you page through with two arrows"
],
[
"frame-zero",
"09-29",
"read",
"a visual novel you tap through, chapter by chapter"
],
[
"the-acorn",
"09-29",
"read",
"a paper story with an export-film button"
],
[
"reality-js",
"09-29",
"look",
"a canvas demo whose page says only “reality.js”"
],
[
"relay-agent",
"09-29",
"use",
"an encrypted workbench that opens with a passphrase"
],
[
"o-empire-reborn",
"09-29",
"play",
"a first-person walk through a ruin, ward by ward"
],
[
"optimus-prime",
"09-29",
"look",
"a model viewer that switches between code sculpt and AI mesh"
],
[
"stillwater-harbor",
"09-29",
"look",
"a 267 KB build that loads and then shows nothing readable"
],
[
"nocatch",
"09-29",
"use",
"a directory of AI tools with a source beside each price"
]
]  # [name, MM-DD, verb, line] - embedded, no external files
meta = {
"Instinct": "2026-09-17",
"vargmyra": "2026-09-17",
"afternoon": "2026-09-17",
"frameforge-studio": "2026-09-17",
"harbor-mind": "2026-09-17",
"ljusvik": "2026-09-17",
"hitofuri": "2026-09-17",
"nocatch": "2026-09-17",
"open-muse": "2026-09-18",
"o-empire-reborn": "2026-09-18",
"orbit-graph": "2026-09-18",
"clock-out": "2026-09-18",
"proposal-forge": "2026-09-18",
"vault-key": "2026-09-18",
"relay-agent": "2026-09-18",
"keyring-auth": "2026-09-18",
"leadforge": "2026-09-18",
"frame-zero": "2026-09-19",
"dev-memory": "2026-09-19",
"edge-ai": "2026-09-19",
"optimus-prime": "2026-09-19",
"temp-mail": "2026-09-19",
"flipside": "2026-09-19",
"gazescope": "2026-09-19",
"afterimage-index": "2026-09-20",
"moss-ink": "2026-09-20",
"kin-living-pond": "2026-09-20",
"cubeflow": "2026-09-20",
"tidemill": "2026-09-20",
"linefold": "2026-09-20",
"stillwater-harbor": "2026-09-21",
"tiny-patiala": "2026-09-21",
"patiala-flatball": "2026-09-21",
"apex-tide": "2026-09-21",
"sift": "2026-09-21",
"aurelia": "2026-09-21",
"how-to-live-better": "2026-09-22",
"kestrel-9": "2026-09-22",
"kestrel9-godot": "2026-09-22",
"ukiyo-tide": "2026-09-22",
"wildlight": "2026-09-23",
"agent-specific-notes": "2026-09-23",
"research-archive": "2026-09-23",
"plan-orchestrator": "2026-09-23",
"slapjam-template": "2026-09-23",
"skytether": "2026-09-23",
"keep-the-light": "2026-09-23",
"outward": "2026-09-23",
"moss-ink-godot": "2026-09-23",
"the-acorn": "2026-09-23",
"keiryu": "2026-09-23",
"increment": "2026-09-23",
"suikei-godot": "2026-09-23",
"situation": "2026-09-24",
"nightnet": "2026-09-24",
"vani": "2026-09-26",
"agent-context": "2026-09-27",
"low-tide": "2026-09-27",
"hushfield": "2026-09-27",
"talus": "2026-09-28",
"tilth": "2026-09-28",
"micro-tools": "2026-09-29",
"paperfold": "2026-09-29",
"reality-js": "2026-09-29",
"pixelfold": "2026-09-29",
"qrfold": "2026-09-29",
"kin-goldfish": "2026-12-02"
}

OVERRIDE = {
    "reality-js": "an open sea with sky and shore, drawn in the browser; the only label on the page is its own name",
    "stillwater-harbor": "a night harbour you drag to orbit; tap the water to turn it",
    "keep-the-light": "a storm-night lighthouse climb: gather five lens panes and relight the lamp before the oil runs out",
    "kestrel9-godot": "the KESTREL-9 rail shooter: campaign, endless holdout, an armory and options",
    "the-acorn": "an animated short: a figure, an acorn, a sprout, and a caption card or two",
    "nightnet": "a 60-second basketball shootout on a night court: drag to move, hold to shoot, drive and dunk",
    "moss-ink-godot": "a dithered ink landscape you click to germinate: lift a plant and throw it, move to lean",
    "suikei-godot": "a fly-fishing river: tap the water to cast, tap to set the hook, tap again to land the fish",
}

def status(url):
    try:
        req = urllib.request.Request(url, method="GET", headers={"User-Agent": "fleet-index-build/1.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status
    except Exception:
        return 0

def micro_count():
    try:
        req = urllib.request.Request(BASE + "micro-tools/", headers={"User-Agent": "fleet-index-build/1.0"})
        body = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
        return len(set(re.findall(r'href="([a-z0-9-]+\.html)"', body)))
    except Exception:
        return 0

def words(n):
    ones = ("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen "
            "fifteen sixteen seventeen eighteen nineteen").split()
    tens = "twenty thirty forty fifty sixty seventy eighty ninety".split()
    if n < 20: return ones[n]
    if n < 100:
        t, o = divmod(n, 10)
        return tens[t - 2] + ("-" + ones[o] if o else "")
    return str(n)

mt = micro_count()
backlabel = ("the %d tools" % mt) if mt else "all the tools"

rows, dropped = [], []
for name, mmdd, verb, line in copy:
    line = OVERRIDE.get(name, line)
    if name == "micro-tools":
        n = mt
        if n:
            line = "%s calculators that run without a server" % words(n)
    code = status(BASE + name + "/")
    if code == 200:
        rows.append((name, mmdd, line))
    else:
        dropped.append((name, code))

n = len(rows)
dates = sorted(r[1] for r in rows)
first, last = dates[0].replace("-", "."), dates[-1].replace("-", ".")
today = datetime.date.today()
stamp = "%d %s %d" % (today.day, today.strftime("%B").lower(), today.year)

body = []
for name, mmdd, line in rows:
    body.append(
        "<a class=rowA href='%s%s/'><span class=num>%s</span>"
        "<span class=name>%s</span>"
        "<div class=line>%s</div></a>" % (HOST, name, mmdd.replace("-", "."), html.escape(name), html.escape(line))
    )

page = """<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>
<title>%(nw)s things, published in a fortnight</title>
<style>
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%%}
body{margin:0;background:#f6f4ee;color:#191713;font:400 15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.w{max-width:620px;margin:0 auto;padding:30px 20px 72px}
a{color:inherit;text-decoration:none}
.back{margin:0 0 18px;font:500 11px/1 ui-monospace,Menlo,monospace;letter-spacing:.1em;text-transform:uppercase;color:#6b665c}
.eyebrow{font:500 10px/1 ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.18em;text-transform:uppercase;color:#6b665c;margin:0}
h1{font:400 36px/1.02 ui-serif,Georgia,"Times New Roman",serif;margin:14px 0 12px;letter-spacing:-.01em}
.lede{font-size:15px;line-height:1.45;color:#4a463e;margin:0 0 6px}
.meta{font:400 11px/1.5 ui-monospace,Menlo,monospace;color:#6b665c;margin:14px 0 0;letter-spacing:.04em}
.rowA{display:grid;grid-template-columns:44px 1fr;column-gap:10px;padding:13px 0;border-top:1px solid rgba(25,23,19,.13)}
.rowA .name{grid-column:2}
.rowA .line{grid-column:2}
.rowA:active .name{opacity:.6}
.name{font:400 20px/1.2 ui-serif,Georgia,serif;letter-spacing:-.005em}
.line{font-size:13.5px;line-height:1.4;color:#5c574e;margin-top:3px}
.num{font:400 10px/1 ui-monospace,Menlo,monospace;color:#6b665c;letter-spacing:.08em}
.foot{margin-top:34px;padding-top:16px;border-top:1px solid rgba(25,23,19,.13);font:400 11px/1.6 ui-monospace,Menlo,monospace;color:#6b665c}
</style></head><body><div class=w>
<p class=back><a href="%(here)s">&larr; %(backlabel)s</a></p>
<p class=eyebrow>a body of work &middot; september 2026</p>
<h1>%(cap)s things,<br>published in a fortnight.</h1>
<p class=lede>Games, tools, studies and stories. One person, thirteen days in September 2026. Each line is a page; the date is the day it was published.</p>
<p class=meta>%(n)d &middot; %(first)s &rarr; %(last)s</p>
%(rows)s
<p class=foot>all %(n)d checked live on %(stamp)s &middot; one HTML file, no images, no scripts.<br>five of the %(n)d are game-engine builds: they take 20 to 45 seconds to start on a cold load, then one tap. the rest open at once.</p>
</div></body></html>""" % dict(
    n=n, nw=words(n), cap=words(n).capitalize(), first=first, last=last,
    rows="\n".join(body), stamp=stamp, here=HERE or "./", backlabel=backlabel
)

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fleet.html")
open(out, "w").write(page)
print("listed %d, dropped %d %s, headline '%s things', %d bytes" % (n, len(dropped), dropped, words(n), len(page)))
