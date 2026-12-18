// Records every file this process (and any node child it spawns, through NODE_OPTIONS) reads.
//
// Why: a suite's cache entry is keyed on its own inputs, and the inputs are the files it actually read last time.
// The tree key it replaces invalidated all 146 suites when one page was rebuilt, which is why a passing ledger
// always described an older object. This hook is how the touched set is observed rather than guessed.
const fs = require('node:fs');
const log = process.env.SUITE_TOUCH_LOG;
if (log) {
  let busy = false;
  const record = (p) => {
    if (busy || typeof p !== 'string' || p === log) return;
    busy = true;
    try { fs.appendFileSync(log, p + '\n'); } catch { /* a read must never fail because the log failed */ }
    busy = false;
  };
  for (const name of ['readFileSync', 'openSync', 'createReadStream', 'statSync', 'existsSync', 'readdirSync', 'realpathSync']) {
    const orig = fs[name];
    if (typeof orig !== 'function') continue;
    fs[name] = function (p, ...rest) { record(p); return orig.call(this, p, ...rest); };
  }
  if (fs.promises && typeof fs.promises.readFile === 'function') {
    const origP = fs.promises.readFile;
    fs.promises.readFile = function (p, ...rest) { record(p); return origP.call(this, p, ...rest); };
  }
}
