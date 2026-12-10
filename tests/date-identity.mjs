// One date arithmetic for two pages.
//
// dayNumber and monthLabel live in payoff.mjs and are lifted into both generated pages by their
// builds. This module is the check that the two pages carry the same text, so a fix to the date
// arithmetic cannot land on one page and miss the other. The fork control in dm-crosscheck.mjs
// feeds a mutated copy in and requires the check to reject it.
const NAMES = ['dayNumber', 'monthLabel'];

/** Slice one top-level function out of a source file, verbatim, by matching its braces. */
export function sliceFunction(source, name) {
  const pattern = new RegExp(`(^|\\n)(export )?function ${name}\\(`);
  const match = pattern.exec(source);
  if (!match) throw new Error(`date-identity: function ${name} not found`);
  const start = match.index + (match[1] === '\n' ? 1 : 0);
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) {
        const newline = source.indexOf('\n', index);
        return source.slice(start, newline === -1 ? source.length : newline).replace(/^export /, '');
      }
    }
  }
  throw new Error(`date-identity: could not find the end of ${name}`);
}

export function dateHelperText(payoffSource) {
  return NAMES.map((name) => sliceFunction(payoffSource, name));
}

/**
 * Throws unless both generated pages carry the date helpers as the same text. `pages` maps a page
 * name to its HTML, so the error says which page forked.
 */
export function assertDateIdentity(payoffSource, pages) {
  const texts = dateHelperText(payoffSource);
  for (const [page, html] of Object.entries(pages)) {
    for (let index = 0; index < NAMES.length; index += 1) {
      if (!html.includes(texts[index])) {
        throw new Error(`date-identity: ${NAMES[index]} in ${page} is not the text in payoff.mjs: the two pages have forked their date arithmetic`);
      }
    }
  }
  return NAMES.length;
}
