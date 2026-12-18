// The check-page shell: the apparatus every check page carries, written once instead of rebuilt per page.
//
// Measured on 17 December 2026: 22 pages carried a verdict block, 30 a live region, 34 a letter box, 27 a copy
// control and 21 a privacy line, and no two counts agreed. The apparatus was being re-implemented page by page, and
// arriving at it after the fact was about three quarters of a page's cost. This file is where the parts that can be
// written once live. It does not own art direction: every page keeps its own look.
//
//   - the letter block's state machine, so "there is nothing to send" and "nothing to copy yet" are decided once;
//   - the provenance record, which a builder must supply or the page does not build.
// The money formatter already lives in money.mjs and is inlined by the builders; there is one of it.

export const SHELL_VERSION = '2026-12-17.1';

/**
 * The letter block's three states. The heading for the no-letter state is fixed and the function never accepts the
 * verdict sentence, which is the structural form of the rule the passbook page learned over three commits: where a
 * verdict region already states the verdict, the block states the consequence and cannot restate the verdict because
 * it is never given it.
 *
 *   'letter'       - there is something to send: the box, the copy control, the reader's own label.
 *   'none-to-send' - the check ran and the answer is that nothing needs querying: heading only.
 *   'empty'        - the check has not run: one line saying so, and copy disabled.
 */
export function letterBlock(state, opts) {
  const voice = (opts && opts.voice) || 'example';
  if (state === 'letter') {
    return {
      heading: 'The statement to send', note: '', noteHidden: true, blockHidden: false,
      copyDisabled: false, copyLabel: voice === 'reader' ? 'Copy it for me' : 'Copy the example',
    };
  }
  if (state === 'none-to-send') {
    return {
      heading: 'There is nothing to send', note: '', noteHidden: true, blockHidden: true,
      copyDisabled: true, copyLabel: 'Nothing to copy yet',
    };
  }
  if (state === 'empty') {
    const note = opts && opts.emptyNote;
    if (!note) throw new Error('letterBlock: the empty state needs emptyNote, because it is the only state that explains itself');
    return {
      heading: 'The statement to send', note, noteHidden: false, blockHidden: true,
      copyDisabled: true, copyLabel: 'Nothing to copy yet',
    };
  }
  throw new Error('letterBlock: unknown state ' + state);
}

/**
 * The provenance record every check page must carry, as fields rather than as a paragraph someone remembers to
 * write. A builder calls this with what it has; a missing field throws and the page does not build, which is what
 * turns "five of fifty-eight pages say how they were checked" into the default.
 */
export function provenance(record) {
  const required = [
    ['source', 'the source the figures or the rule come from'],
    ['sourceDate', 'the date that source carries'],
    ['checkedOn', 'the date it was read'],
    ['secondImplementation', 'the independent implementation it was checked against'],
    ['corpus', 'the corpus that check ran over'],
  ];
  const missing = required.filter(([key]) => !record || !String(record[key] || '').trim()).map(([key, what]) => key + ' (' + what + ')');
  if (missing.length) throw new Error('provenance: a check page cannot ship without ' + missing.join(', '));
  return {
    source: String(record.source).trim(),
    sourceDate: String(record.sourceDate).trim(),
    checkedOn: String(record.checkedOn).trim(),
    secondImplementation: String(record.secondImplementation).trim(),
    corpus: String(record.corpus).trim(),
  };
}
