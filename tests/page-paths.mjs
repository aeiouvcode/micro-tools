// Drive the shipped page through its own DOM for every invalid path and for one
// good settlement, then read back what a reader would see.
//
// Run:  node tests/page-paths.mjs
// Needs a Chrome binary (CHROME_BIN or google-chrome on PATH). Exits 1 on a miss.
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const CHROME = process.env.CHROME_BIN || 'google-chrome';
const page = readFileSync(new URL('../move-out-settlement.html', import.meta.url), 'utf8');

function probe(script) {
  const injected = `<div id="testout"></div><script>
window.addEventListener('load', function(){
  var set=function(id,v){var el=document.getElementById(id); if(!el) return; el.value=v;
    if(el.type==='checkbox') el.checked=v===true; };
  ${script}
  // Only touch the page when a scenario fills something: dispatching input on an
  // untouched page is exactly what the "empty on load" case checks against.
  if (${JSON.stringify(script.trim() !== '')}) document.dispatchEvent(new Event('input',{bubbles:true}));
  var ids=['rent','lastDay','rentPaid','deposit','method','noticeRequired','noticeGiven','deductions','credits'];
  var errors={};
  ids.forEach(function(k){var el=document.getElementById('err-'+k); if(el&&el.textContent.trim()) errors[k]=el.textContent.trim();});
  document.getElementById('testout').textContent=JSON.stringify({
    net: document.getElementById('net').textContent,
    netLabel: document.getElementById('netLabel').textContent,
    netDir: document.getElementById('netDir').textContent,
    netMeta: document.getElementById('netMeta').textContent,
    errors: errors,
    statement: document.getElementById('statement').value,
    rows: document.querySelectorAll('#lines tr').length,
    firstRow: (document.querySelector('#lines tr')||{textContent:''}).textContent.replace(/\\s+/g,' ').trim(),
    rowsText: Array.prototype.map.call(document.querySelectorAll('#lines tr'), function(t){return t.textContent;}).join(' | '),
    noticeNote: document.getElementById('noticeNote').hidden ? '' : document.getElementById('noticeNote').textContent
  });
});
</script>`;
  const file = join(tmpdir(), 'settlement-page-paths-probe.html');
  writeFileSync(file, page.replace('</body>', injected + '</body>'));
  const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--virtual-time-budget=3000', '--dump-dom', 'file://' + file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const match = /<div id="testout">([\s\S]*?)<\/div>/.exec(dom);
  if (!match) throw new Error('no probe output');
  return JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
}

const good = `
  set('rent','45,000'); set('lastDay','2026-03-18'); set('rentPaid','0'); set('deposit','90,000');
  document.getElementById('addDeduction').click();
  set('deduction-0-label','Cleaning'); set('deduction-0-amount','3,500');
  document.getElementById('addCredit').click();
  set('credit-0-label','Overpaid rent, Feb'); set('credit-0-amount','1,150');
  set('hasNotice', true); document.getElementById('noticeFields').hidden=false;
  set('noticeRequired','30'); set('noticeGiven','2026-02-10');
`;

const scenarios = [
  { name: 'empty page on load', script: '', expect: (r) => r.net === '—' && r.statement === '' && r.rows === 1 && Object.keys(r.errors).length === 0 },
  { name: 'rent empty', script: "set('lastDay','2026-03-18'); set('deposit','1');", expect: (r) => r.errors.rent === 'Type an amount.' && r.net === '—' && r.statement === '' },
  { name: 'rent letters', script: "set('rent','abc'); set('lastDay','2026-03-18'); set('deposit','1');", expect: (r) => /digits only/.test(r.errors.rent || '') && r.net === '—' },
  { name: 'rent zero', script: "set('rent','0'); set('lastDay','2026-03-18'); set('deposit','1');", expect: (r) => r.errors.rent === 'Use a rent above zero.' },
  { name: 'last day empty', script: "set('rent','45000'); set('deposit','1');", expect: (r) => r.errors.lastDay === 'Pick a date.' && r.net === '—' },
  { name: 'deposit negative', script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','-5');", expect: (r) => r.errors.deposit === 'A deposit cannot be negative.' },
  { name: 'rent paid letters', script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','1'); set('rentPaid','x');", expect: (r) => /digits only/.test(r.errors.rentPaid || '') },
  { name: 'deduction without a name', script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','1'); document.getElementById('addDeduction').click(); set('deduction-0-amount','500');", expect: (r) => r.errors.deductions === 'Give deduction 1 a name.' && r.net === '—' },
  { name: 'deduction amount letters', script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','1'); document.getElementById('addDeduction').click(); set('deduction-0-label','Paint'); set('deduction-0-amount','zz');", expect: (r) => /digits only/.test(r.errors.deductions || '') },
  { name: 'notice days missing', script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','1'); set('hasNotice',true); document.getElementById('noticeFields').hidden=false; set('noticeGiven','2026-02-10');", expect: (r) => /notice the agreement asks for/.test(r.errors.noticeRequired || '') },
  { name: 'notice after the last day', script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','1'); set('hasNotice',true); document.getElementById('noticeFields').hidden=false; set('noticeRequired','30'); set('noticeGiven','2026-04-01');", expect: (r) => r.errors.noticeGiven === 'The notice date is after the last day of stay.' },
  { name: 'a full settlement', script: good, expect: (r) => r.net === '₹61,520.97' && r.netLabel === 'The tenant should receive' && Object.keys(r.errors).length === 0 && r.statement.includes('https://aeiouvcode.github.io/micro-tools/move-out-settlement.html') && /Notice: 37 days served of 30 required/.test(r.noticeNote) },
  {
    name: 'the tenant owes: deposit 0, 60,000 of deductions, part month 26,129.03 -> -86,129.03',
    script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','0'); set('rentPaid','0'); document.getElementById('addDeduction').click(); set('deduction-0-label','Damage'); set('deduction-0-amount','60000');",
    expect: (r) => r.netLabel === 'The tenant still owes'
      && r.net === '₹86,129.03'
      && /balance is due from the tenant/.test(r.netDir)
      && /Net the tenant still owes: ₹86,129.03/.test(r.statement)
      && /^Net\s+−₹86,129\.03$/m.test(r.statement)
      && /Deposit paid\s+₹0\.00/.test(r.statement),
  },
  {
    name: 'rent paid left empty says "left empty", not "what you typed"',
    script: "set('rent','45000'); set('lastDay','2026-03-18'); set('deposit','90000'); set('rentPaid','');",
    expect: (r) => /left empty/.test(r.rowsText || '') && r.net === '₹63,870.97',
  },
];

let fails = 0;
for (const s of scenarios) {
  const r = probe(s.script);
  const ok = s.expect(r);
  if (!ok) { fails += 1; console.log('FAIL ' + s.name); console.log(JSON.stringify(r, null, 1).slice(0, 700)); }
  else console.log('ok   ' + s.name);
}
console.log(`\n${scenarios.length - fails}/${scenarios.length} paths as specified`);
process.exit(fails === 0 ? 0 : 1);
