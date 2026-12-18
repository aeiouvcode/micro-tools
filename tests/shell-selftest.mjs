// The shell's own suite: every state of the letter block and every way the provenance record can be incomplete.
// Run: node tests/shell-selftest.mjs
import { letterBlock, provenance, SHELL_VERSION } from '../check-shell.mjs';

let checks = 0; const failures = [];
const ok = (cond, what) => { checks += 1; if (!cond) failures.push(what); };
const throws = (fn, what) => { checks += 1; try { fn(); failures.push(what + ' (did not throw)'); } catch (e) { /* expected */ } };

ok(/^\d{4}-\d{2}-\d{2}\.\d+$/.test(SHELL_VERSION), 'the shell states its version: ' + SHELL_VERSION);

const letter = letterBlock('letter', { voice: 'reader' });
ok(letter.heading === 'The statement to send', 'the letter state keeps the page heading');
ok(letter.blockHidden === false && letter.noteHidden === true, 'the letter state shows the block and no note');
ok(letter.copyDisabled === false && letter.copyLabel === 'Copy it for me', 'the letter state enables copy in the reader voice');
ok(letterBlock('letter', { voice: 'example' }).copyLabel === 'Copy the example', 'the example voice labels copy differently');

const none = letterBlock('none-to-send', {});
ok(none.heading === 'There is nothing to send', 'the agreeing state states the consequence');
ok(none.blockHidden === true && none.noteHidden === true, 'the agreeing state hides the block and the note, so nothing restates the verdict');
ok(none.copyDisabled === true && none.copyLabel === 'Nothing to copy yet', 'the agreeing state disables copy');
ok(!/right|agrees|matches|correct/i.test(none.heading), 'the consequence heading never restates a verdict');

const empty = letterBlock('empty', { emptyNote: 'Nothing to check yet.' });
ok(empty.heading === 'The statement to send' && empty.noteHidden === false && empty.note === 'Nothing to check yet.', 'the empty state explains itself in one line');
ok(empty.blockHidden === true && empty.copyDisabled === true, 'the empty state hides the box and disables copy');

throws(() => letterBlock('empty', {}), 'the empty state refuses to exist without its line');
throws(() => letterBlock('agrees', {}), 'an unknown state throws rather than defaulting to a letter');

const complete = { source: 's', sourceDate: 'd', checkedOn: 'c', secondImplementation: 'i', corpus: 'n' };
ok(provenance(complete).source === 's', 'a complete provenance record comes back trimmed and whole');
for (const key of Object.keys(complete)) {
  const partial = { ...complete }; delete partial[key];
  throws(() => provenance(partial), 'a page without ' + key + ' does not build');
}
throws(() => provenance(null), 'a page with no provenance record does not build');
throws(() => provenance({ ...complete, corpus: '   ' }), 'a blank field is a missing field');

if (failures.length) { failures.forEach((f) => console.error('  - ' + f)); console.error(`shell-selftest: ${failures.length} of ${checks} checks failed`); process.exit(1); }
console.log(`shell-selftest: ${checks} checks, all passed`);
