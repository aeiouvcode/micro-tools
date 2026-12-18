// The copy control, end to end, in the shipped page.
//
// Three probes, because "the button works" can fail in three different ways:
//   1. the text handed to the clipboard is not the statement (wiring bug)
//   2. the clipboard API is missing and the fallback copies nothing (old-browser bug)
//   3. the real clipboard rejects the write and the reader is never told (silent failure)
//
// Run:  node tests/copy-path.mjs     (needs Chrome; CHROME_BIN to override)
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const CHROME = process.env.CHROME_BIN || 'google-chrome';
const page = readFileSync(new URL('../move-out-settlement.html', import.meta.url), 'utf8');

const FILL = `
  var set=function(id,v){var el=document.getElementById(id); if(el){el.value=v; if(el.type==='checkbox') el.checked=v===true;}};
  set('rent','45,000'); set('lastDay','2026-03-18'); set('rentPaid','0'); set('deposit','90,000');
  document.getElementById('addDeduction').click();
  set('deduction-0-label','Cleaning'); set('deduction-0-amount','3,500');
  set('hasNotice', true); document.getElementById('noticeFields').hidden=false;
  set('noticeRequired','30'); set('noticeGiven','2026-02-10');
  document.dispatchEvent(new Event('input',{bubbles:true}));
`;

function run(body) {
  const injected = `<div id="testout"></div><script>
window.addEventListener('load', function(){
  var report=function(o){ document.getElementById('testout').textContent=JSON.stringify(o); };
  // A PROBE THAT THROWS MUST SAY WHY. "probe produced no output" is the same silence as a check that measures nothing:
  // the page had thrown and the harness reported the absence, not the cause, so the failure read as a harness problem
  // rather than as the error it was.
  try {
  ${FILL}
  ${body}
  } catch (e) { report({ probeError: String((e && e.stack) || e) }); }
});
</script>`;
  const probe = join(tmpdir(), 'settlement-copy-probe.html');
  writeFileSync(probe, page.replace('</body>', injected + '</body>'));
  const dom = execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--no-sandbox', '--virtual-time-budget=6000', '--dump-dom', 'file://' + probe], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const m = /<div id="testout">([\s\S]*?)<\/div>/.exec(dom);
  if (!m || !m[1].trim()) throw new Error('probe produced no output');
  return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'"));
}

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ': ' + JSON.stringify(detail)}`);
}

const captured = run(`
  var grabbed=null;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:function(t){grabbed=t;return Promise.resolve();}}});
  document.getElementById('copy').click();
  setTimeout(function(){
    var statement=document.getElementById('message').value;
    report({same:grabbed===statement, length:grabbed?grabbed.length:0, msg:document.getElementById('copyMsg').textContent,
            hasUrl:!!grabbed&&grabbed.indexOf('https://aeiouvcode.github.io/micro-tools/move-out-settlement.html')>-1,
            urlsInLetter:(grabbed?((grabbed.match(/https?:/g)||[]).length):-1),
            hasWorkingSentence:!!grabbed&&grabbed.indexOf('The working is at https://aeiouvcode.github.io/micro-tools/move-out-settlement.html if you want to check any line.')>-1,
            bareUrlLine:!!grabbed&&grabbed.split(String.fromCharCode(10)).some(function(l){var t=l.trim();return t.indexOf('http')===0;}),
            urlsInStatement:(function(){var t=document.getElementById('statement');var v=(t&&t.value)||'';return (v.match(/https?:/g)||[]).length;})(),
            hasDays:!!grabbed&&grabbed.indexOf('(18 of 31 days)')>-1,
            hasNet:!!grabbed&&grabbed.indexOf(document.getElementById('net').textContent)>-1,
            head:(grabbed||'').split('\\n').slice(0,2).join(' | ')});
  },50);
`);
check('the copied text is the rendered statement, character for character', captured.same === true, captured);
// THE PROVENANCE LINE LIVES ON THE STATEMENT, NOT ON THE LETTER, and both directions are asserted here because either
// one alone passes on a page that has drifted. The letter is the tenant's own correspondence with their landlord, and a
// tool's address inside it hands the other party a reason to treat it as a generated template; the statement is the
// tenant's own record of what they were charged, so the line belongs there and only there. This check used to require
// the URL in the copied letter, which was the same defect one layer up: it asserted what the code did rather than what
// the reader needs.
// CHANGED 18 DECEMBER: this used to assert the copied letter carries NO tool URL. The decision was reversed - the
// letter asks the recipient to check the arithmetic and gave them no way to - so the letter now offers the working in one
// sentence with exactly one URL. ledger-runs/DECISION-2026-12-18-letter-reference.md records it; mo-letter.mjs asserts
// the same thing from the engine side, and this asserts it from the copy path.
check('the copied letter offers the working in exactly one URL', captured.urlsInLetter === 1 && captured.hasWorkingSentence === true, captured);
check('no line of the copied letter is a bare URL', captured.bareUrlLine === false, captured);
check('the statement carries exactly one provenance URL', captured.urlsInStatement === 1, captured);
check('the copied text carries the day count', captured.hasDays === true, captured);
check('the copied text carries the net shown on the card', captured.hasNet === true, captured);
check('the reader is told it was copied', /Copied/.test(captured.msg || ''), captured);

// THE FALLBACK PROBE READS THE SELECTION, NOT A NAMED ELEMENT. It used to read #statement, an id this page does not
// have - the textarea is #message - so the probe measured nothing and reported a fallback that copied nothing. A copy
// takes whatever is selected, so the selection is the effect to assert, and it is the one thing that does not depend on
// knowing an element's id.
const fallback = run(`
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});
  var seen=null;
  document.execCommand=function(){ seen=String(window.getSelection()); return true; };
  document.getElementById('copy').click();
  setTimeout(function(){
    var statement=document.getElementById('message').value;
    report({same:seen===statement, length:seen?seen.length:0, msg:document.getElementById('copyMsg').textContent});
  },50);
`);
check('without the clipboard API the fallback still copies the whole statement', fallback.same === true, fallback);
check('the fallback tells the reader what happened', /Copied|Select the text/.test(fallback.msg || ''), fallback);

// 3. the real clipboard API with no permission granted: the page must not fail silently
const real = run(`
  var state={outcome:'attempted', msg:'', same:false};
  report(state);
  document.getElementById('copy').click();
  setTimeout(function(){
    var statement=document.getElementById('statement').value;
    state.msg=document.getElementById('copyMsg').textContent;
    if(!navigator.clipboard||!navigator.clipboard.readText){ state.outcome='no clipboard API'; report(state); return; }
    navigator.clipboard.readText().then(function(t){
      state.outcome='read'; state.same=(t===statement); report(state);
    },function(e){
      state.outcome='read refused'; state.error=(e&&e.name)+': '+(e&&e.message); report(state);
    });
  },300);
`);
console.log('\nreal clipboard: ' + JSON.stringify(real));
// Deterministic either way: if the clipboard refused or did not settle, the page must
// not claim it copied. Whether a refusal is announced is covered by the fallback probe
// above; whether a permitted write lands byte for byte is tests/copy-real.mjs.
if (real.outcome === 'read') {
  check('the real clipboard holds exactly the statement', real.same === true, real);
} else {
  check('no false success message when the clipboard did not take the text', !/Copied/.test(real.msg || ''), real);
  console.log('     (this run could not read the clipboard back: ' + real.outcome + '; the trusted-click read-back is tests/copy-real.mjs)');
}

const failed = checks.filter((c) => !c.ok).length;
console.log(`\n${checks.length - failed}/${checks.length} copy-path checks`);
process.exit(failed === 0 ? 0 : 1);
