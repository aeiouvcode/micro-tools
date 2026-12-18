// Check a professional-tax schedule read off a document, by its structure rather than by its digits.
//
// Run:  node scripts/check-pt-table.mjs schedule.json
//
// The input is what a read produced, not what anyone believes:
//   { "state": "Maharashtra", "source": "<url>", "readOn": "2026-12-17", "period": "from 1 April 2023",
//     "monthlyCap": 2500,
//     "bands": [ { "from": 0, "to": 7500, "perMonth": 0 }, { "from": 7501, "to": 10000, "perMonth": 175 }, ... ] }
//
// A schedule has properties that do not require knowing the right answer, and a garbled extraction almost always
// breaks one of them: brackets that leave a gap or overlap, a rate that falls as income rises, a monthly figure
// above the annual cap divided by twelve. A violation means THE READ IS WRONG, not that the schedule is unusual -
// which is the point: it catches a misread digit without anyone having to remember the correct one.
const path = process.argv[2];
if (!path) { console.error('usage: node scripts/check-pt-table.mjs schedule.json'); process.exit(2); }
const fs = await import('node:fs');
const table = JSON.parse(fs.readFileSync(path, 'utf8'));

const problems = [];
const note = (m) => problems.push(m);

if (!table.state || !table.source || !table.readOn) note('the read must name the state, the source and the date it was read');
if (!Array.isArray(table.bands) || table.bands.length === 0) note('no bands: an empty read is a failed read, not an empty schedule');
else {
  const bands = [...table.bands].sort((a, b) => a.from - b.from);
  if (bands[0].from !== 0) note(`the first bracket starts at ${bands[0].from}, not 0: a schedule that does not begin at zero is missing its first line`);
  for (let i = 0; i < bands.length; i++) {
    const b = bands[i];
    if (!(b.to > b.from) && b.to !== null) note(`bracket ${i} has to ${b.to} which is not above from ${b.from}`);
    if (i > 0) {
      const prev = bands[i - 1];
      if (prev.to === null) note(`bracket ${i - 1} is open-ended, so bracket ${i} cannot follow it`);
      else if (b.from !== prev.to + 1) {
        const gap = b.from - (prev.to + 1);
        note(`bracket ${i} starts at ${b.from} where the previous ends at ${prev.to}: ${gap > 0 ? gap + ' of income is in no bracket' : 'the brackets overlap'}`);
      }
      if (b.perMonth < prev.perMonth) note(`the rate falls from ${prev.perMonth} to ${b.perMonth} at ${b.from}: professional tax does not fall as income rises`);
    }
    if (table.monthlyCap && b.perMonth > table.monthlyCap) note(`bracket ${i} charges ${b.perMonth} a month, above the stated cap of ${table.monthlyCap}`);
  }
  const last = bands[bands.length - 1];
  if (last.to !== null) note('the last bracket is closed: a schedule with a top bracket that ends leaves income above it untaxed');
}

// Two reads of the same document that agree is the cheapest confirmation available, and it catches what structure
// cannot: a digit that is wrong in a way that keeps the shape. Pass a second read and this compares them.
if (process.argv[3]) {
  const second = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
  const a = JSON.stringify(table.bands);
  const b = JSON.stringify(second.bands);
  if (a !== b) note('the two reads disagree: the same document read twice must produce the same bands');
}

if (problems.length) {
  console.log(`check-pt-table: ${problems.length} problem(s) - the read is wrong until these are explained:`);
  for (const p of problems) console.log('  - ' + p);
  process.exit(1);
}
console.log(`check-pt-table: ${table.state}, ${table.bands.length} bands, contiguous from zero, non-decreasing, inside the cap`);
