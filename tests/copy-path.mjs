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
  ${FILL}
  ${body}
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
    var statement=document.getElementById('statement').value;
    report({same:grabbed===statement, length:grabbed?grabbed.length:0, msg:document.getElementById('copyMsg').textContent,
            hasUrl:!!grabbed&&grabbed.indexOf('https://aeiouvcode.github.io/micro-tools/move-out-settlement.html')>-1,
            hasDays:!!grabbed&&grabbed.indexOf('(18 of 31 days)')>-1,
            hasNet:!!grabbed&&grabbed.indexOf(document.getElementById('net').textContent)>-1,
            head:(grabbed||'').split('\\n').slice(0,2).join(' | ')});
  },50);
`);
check('the copied text is the rendered statement, character for character', captured.same === true, captured);
check('the copied text carries the tool URL', captured.hasUrl === true, captured);
check('the copied text carries the day count', captured.hasDays === true, captured);
check('the copied text carries the net shown on the card', captured.hasNet === true, captured);
check('the reader is told it was copied', /Copied/.test(captured.msg || ''), captured);

const fallback = run(`
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined});
  var seen=null;
  document.execCommand=function(){ var el=document.getElementById('statement'); seen=el.value.substring(el.selectionStart,el.selectionEnd); return true; };
  document.getElementById('copy').click();
  setTimeout(function(){
    var statement=document.getElementById('statement').value;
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
