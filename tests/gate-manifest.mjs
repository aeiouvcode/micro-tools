// The declared gate list and the verdict on what the run produced.
//
// Why this exists: "no FAILED line" is not the same claim as "every gate ran and passed". A gate that throws, returns
// early, or is skipped leaves a log that stops after the last one that worked, and a reader looking for failures finds
// none. That happened in this very file's runner: a refactor referenced a variable moved inside a loop, the run died at
// G3, and the log simply ended after G2. Absence of a complaint was read as success.
//
// So the list is declared up front, one line is printed per gate, and a declared gate that produced no line is itself
// the failure. The decision is a pure function so it can be tested without a build, a browser or 224 files.

export const DECLARED_GATES = ['G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8'];

export function manifestVerdict(declared, produced) {
  const missing = declared.filter((id) => !produced.includes(id));
  const extra = produced.filter((id) => !declared.includes(id));
  return { ok: missing.length === 0 && extra.length === 0, missing, extra };
}

export function manifestMessage(declared, produced) {
  const { ok, missing, extra } = manifestVerdict(declared, produced);
  if (ok) return null;
  return `the run declared ${declared.length} gates and produced ${produced.length}`
    + (missing.length ? `; NO LINE FOR ${missing.join(', ')} - a gate that produces no line has not passed` : '')
    + (extra.length ? `; undeclared gate(s) ${extra.join(', ')}` : '');
}
