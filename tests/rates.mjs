// The fleet's statutory rate registry: one machine-readable list of every rate a page computes on,
// with the source that states it, the source's own date, and the date the value was last checked
// against that source.
//
// Why this exists. A page can be arithmetically perfect and still wrong, because the number it
// multiplies by was retired by a notification. That is exactly what happened to the PF wage ceiling:
// the page's default sat at Rs 15,000 while S.O. 5109(E) of 17 September 2026 had moved it to
// Rs 25,000, so the arithmetic was right and the law had moved. A hand-typed "as of" date does not
// fix that class of failure - it goes stale the same way, one layer down. So the rate lives here, the
// page carries a {{rate:id}} token, the build substitutes the value, and tests/rates-check.mjs
// re-reads each source and reports a moved or unverified one.
//
// What is enforced at build time, rather than promised in a document:
//   - a {{rate:id}} token with no registry entry is fatal, so a page cannot carry an invented rate;
//   - a token left unsubstituted after the build is fatal, so a page cannot ship a placeholder;
//   - the footer's rate line is generated from the registry, so no page hand-writes its own date.
// What is enforced by the checker: a page that still carries a retired value, or a value that no
// longer matches the registry, is reported by name.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

export const registry = JSON.parse(readFileSync(join(root, 'rates.json'), 'utf8'));
const byId = new Map(registry.rates.map((entry) => [entry.id, entry]));

export function rate(id) {
  const entry = byId.get(id);
  if (!entry) throw new Error(`rates: no entry "${id}" in rates.json; a page may only carry a rate the registry lists`);
  return entry;
}

export function ratesFor(page) {
  return registry.rates.filter((entry) => (entry.pages || []).includes(page));
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function stampDate(iso) {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) throw new Error(`rates: "${iso}" is not a yyyy-mm-dd date`);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export function applyRates(html) {
  const out = html.replace(/\{\{rate:([A-Za-z0-9._-]+)\}\}/g, (_match, id) => rate(id).display);
  const left = /\{\{rate:([^}]*)\}\}/.exec(out);
  if (left) throw new Error(`rates: the token {{rate:${left[1]}}} was not substituted; the registry has no such entry`);
  return out;
}

// The footer sentence. It names the rates the page computes on and the date they were last checked,
// both generated: the date comes from the registry, never from a person remembering to edit a page.
export function stampLine(page) {
  const entries = ratesFor(page);
  const headlines = entries.filter((entry) => entry.headline).map((entry) => entry.headline);
  if (!headlines.length) return null;
  const verified = entries.map((entry) => entry.verified).sort().pop();
  // A rate whose value came from a dated instrument names that instrument in the same generated line as the
  // value and the checked date, because "checked on 12 December 2026" says when someone looked and not what
  // they looked at. S.O. 5109(E) is the difference between a figure a reader can verify and one they take on
  // trust.
  const withInstruments = headlines.map((headline) => {
    const entry = entries.find((candidate) => candidate.headline === headline && candidate.instrument);
    return entry ? `${headline}, by ${entry.instrument}` : headline;
  });
  const list = withInstruments.length === 1
    ? withInstruments[0]
    : `${withInstruments.slice(0, -1).join(', ')} and ${withInstruments[withInstruments.length - 1]}`;
  const secondary = entries.filter((entry) => entry.provenance === 'secondary').map((entry) => entry.short || entry.label);
  const caveat = secondary.length
    ? ` Not confirmed against a primary source: ${secondary.join('; ')}.`
    : '';
  return `Rates checked ${stampDate(verified)}: ${list}.${caveat}`;
}
