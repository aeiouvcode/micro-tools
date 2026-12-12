// Five guards, ported from harness/guards.py in aeiouvcode/agent-specific-notes.
//
// The language is not the point, the mutant is. Each mechanism below has a self-test case that fails when
// the mechanism is neutered, and `--mutate NAME` runs the self-test with one mechanism disabled and requires
// it to fail. A test that would pass without the mechanism is the same defect one level up.
//
// Run:  node tests/guards.mjs                    self-test, every case must pass
//       node tests/guards.mjs --mutate population   neuter one mechanism, the self-test must fail
//       node tests/guards.mjs --list            the mechanism names --mutate accepts
//
// No network and no browser in this file. The transport for Probe and the fetch for fetchUrl are passed in,
// so every case here runs offline and a failure is about the guard rather than about a server.

import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const neutered = new Set();

export class PopulationEmpty extends Error {}
export class StaleReply extends Error {}
export class ProbeTimeout extends Error {}
export class RefusedUrl extends Error {}

// 1. assert_population: returns the collection the loop must consume, so the assertion cannot be skipped by
//    iterating the original. Wrap the FILTERED collection, because a filter that matched nothing is the case
//    that used to pass. An empty match set satisfies every assertion about its members and reads exactly
//    like a clean page.
export function assertPopulation(items, label, atLeast = 1) {
  if (neutered.has('population')) return items;
  if (!Array.isArray(items)) throw new PopulationEmpty(`${label}: expected a collection, got ${typeof items}`);
  if (items.length < atLeast) throw new PopulationEmpty(`${label}: found ${items.length}, need at least ${atLeast}`);
  return items;
}

// 2. Probe: a per-request nonce, a caller-owned timeout, and a reply without the matching nonce raises
//    StaleReply instead of returning a value. A reused nonce matches a stale reply just as happily as a
//    fresh one, so the nonce is generated per ask and never held on the instance.
export class Probe {
  constructor(transport, { timeoutMs = 5000 } = {}) {
    if (typeof transport !== 'function') throw new TypeError('Probe: transport must be a function');
    this.transport = transport;
    this.timeoutMs = timeoutMs;
  }

  async ask(payload) {
    const nonce = randomUUID();
    let timer;
    const timeout = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new ProbeTimeout(`Probe: no reply within ${this.timeoutMs}ms`)), this.timeoutMs);
    });
    try {
      const reply = await Promise.race([this.transport(payload, nonce, this.timeoutMs), timeout]);
      if (neutered.has('probe')) return reply && reply.body;
      if (!reply || reply.nonce !== nonce) {
        throw new StaleReply(`Probe: reply nonce ${reply && reply.nonce} does not match request nonce ${nonce}`);
      }
      return reply.body;
    } finally {
      clearTimeout(timer);
    }
  }
}

// 3. compareOutputs: returns BOTH answers, determinism and currency. Comparing only against the committed
//    artifact is what passed on a page that no longer carried the change, because the comparison was made
//    against the wrong object; comparing only two regenerations says nothing about what is on disk.
export function compareOutputs(regenA, regenB, committed) {
  const same = (a, b) => a === b;
  const deterministic = same(regenA, regenB);
  const aCurrent = same(regenA, committed);
  const bCurrent = same(regenB, committed);
  const current = aCurrent && bCurrent;
  return {
    deterministic: neutered.has('compare') ? true : deterministic,
    current,
    aCurrent,
    bCurrent,
    ok: deterministic && current,
    detail: { deterministic, aCurrent, bCurrent },
  };
}

// 4. fetchUrl: refuses anything that is not http(s), always cache-busts, and has no code path that opens a
//    local path. A harness that cannot open a file cannot test the wrong object.
export function fetchUrl(url, fetchImpl = globalThis.fetch, { param = 'cb', now = () => Date.now() } = {}) {
  let parsed;
  try {
    parsed = new URL(String(url));
  } catch {
    throw new RefusedUrl(`fetchUrl: not a URL: ${url}`);
  }
  if (!neutered.has('fetch') && parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new RefusedUrl(`fetchUrl: refuses ${parsed.protocol} (only http and https)`);
  }
  if (typeof fetchImpl !== 'function') throw new TypeError('fetchUrl: no fetch implementation');
  if (!neutered.has('cachebust')) parsed.searchParams.set(param, `${now()}-${randomUUID()}`);
  return fetchImpl(parsed.toString());
}

// The self-test. Each case either returns (pass) or throws; a case that must throw declares the error name
// it expects, so a mechanism that throws the wrong thing is not counted as caught.
const CASES = [
  {
    name: 'population: a non-empty collection comes back for the loop',
    run: () => {
      const found = [1, 2, 3];
      const looped = [];
      for (const item of assertPopulation(found, 'numbers')) looped.push(item);
      if (looped.length !== 3) throw new Error(`loop consumed ${looped.length} of 3`);
    },
  },
  { name: 'population: an empty collection throws', expects: 'PopulationEmpty', run: () => assertPopulation([], 'an empty match') },
  { name: 'population: a minimum above the size throws', expects: 'PopulationEmpty', run: () => assertPopulation([1], 'one row', 3) },
  { name: 'population: a non-collection throws', expects: 'PopulationEmpty', run: () => assertPopulation(null, 'nothing') },
  {
    name: 'probe: a fresh nonce is echoed and the body comes back',
    run: async () => {
      const probe = new Probe((payload, nonce) => Promise.resolve({ nonce, body: { echoed: payload } }));
      const body = await probe.ask({ q: 1 });
      if (!body || body.echoed.q !== 1) throw new Error('probe lost the body');
    },
  },
  {
    name: 'probe: a reply carrying another nonce raises StaleReply',
    expects: 'StaleReply',
    run: async () => {
      const probe = new Probe(() => Promise.resolve({ nonce: 'a-reply-to-an-earlier-request', body: { stale: true } }));
      await probe.ask({ q: 1 });
    },
  },
  {
    name: 'probe: a transport that never answers raises ProbeTimeout',
    expects: 'ProbeTimeout',
    run: async () => {
      const probe = new Probe(() => new Promise(() => {}), { timeoutMs: 30 });
      await probe.ask({ q: 1 });
    },
  },
  {
    name: 'compare: two identical regenerations that match the committed artifact are ok',
    run: () => {
      const out = compareOutputs('page', 'page', 'page');
      if (!out.ok || !out.deterministic || !out.current) throw new Error(JSON.stringify(out.detail));
    },
  },
  {
    name: 'compare: two regenerations that differ are reported as not deterministic',
    run: () => {
      const out = compareOutputs('page-a', 'page-b', 'page-a');
      if (out.deterministic) throw new Error('non-determinism not reported');
      if (out.ok) throw new Error('a non-deterministic pair was reported ok');
    },
  },
  {
    name: 'compare: a committed artifact neither regeneration produces is reported as not current',
    run: () => {
      const out = compareOutputs('page', 'page', 'an older page');
      if (out.current) throw new Error('a stale artifact was reported current');
      if (out.ok) throw new Error('a stale artifact was reported ok');
    },
  },
  {
    name: 'fetch: an https url is fetched with a cache buster appended',
    run: async () => {
      let seen = null;
      await fetchUrl('https://example.invalid/page.html', (final) => { seen = final; return Promise.resolve({ ok: true }); });
      const parsed = new URL(seen);
      if (!parsed.searchParams.get('cb')) throw new Error(`no cache buster in ${seen}`);
    },
  },
  {
    name: 'fetch: two calls to the same url produce different cache busters',
    run: async () => {
      const seen = [];
      const impl = (final) => { seen.push(final); return Promise.resolve({ ok: true }); };
      await fetchUrl('https://example.invalid/page.html', impl);
      await fetchUrl('https://example.invalid/page.html', impl);
      if (seen[0] === seen[1]) throw new Error(`the same url was requested twice: ${seen[0]}`);
    },
  },
  { name: 'fetch: a file path is refused', expects: 'RefusedUrl', run: () => fetchUrl('/etc/hostname', () => Promise.resolve({})) },
  { name: 'fetch: a file url is refused', expects: 'RefusedUrl', run: () => fetchUrl('file:///etc/hostname', () => Promise.resolve({})) },
  { name: 'fetch: something that is not a url is refused', expects: 'RefusedUrl', run: () => fetchUrl('not a url', () => Promise.resolve({})) },
];

const MUTANTS = ['population', 'probe', 'compare', 'fetch', 'cachebust'];

async function selfTest() {
  let failures = 0;
  for (const testCase of CASES) {
    try {
      await testCase.run();
      if (testCase.expects) {
        failures += 1;
        console.log(`FAIL ${testCase.name}: expected ${testCase.expects}, nothing was thrown`);
      } else {
        console.log(`ok   ${testCase.name}`);
      }
    } catch (error) {
      if (testCase.expects && error.constructor.name === testCase.expects) {
        console.log(`ok   ${testCase.name}`);
      } else if (testCase.expects) {
        failures += 1;
        console.log(`FAIL ${testCase.name}: expected ${testCase.expects}, got ${error.constructor.name}: ${error.message}`);
      } else {
        failures += 1;
        console.log(`FAIL ${testCase.name}: ${error.constructor.name}: ${error.message}`);
      }
    }
  }
  return failures;
}

// The self-test runs only when this file is the thing that was run. A module that runs its own tests on
// import would have made every importer exit with the self-test's status before its own code ran, which is
// the same defect one level up: a check reporting on the wrong object.
const invokedDirectly = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

const args = process.argv.slice(2);
if (!invokedDirectly) {
  // imported: export the mechanisms and nothing else
} else if (args.includes('--list')) {
  console.log(MUTANTS.join('\n'));
} else if (args.includes('--mutate')) {
  const name = args[args.indexOf('--mutate') + 1];
  if (!MUTANTS.includes(name)) {
    console.log(`guards: no mutant called ${name}; --list shows the ones there are`);
    process.exit(2);
  }
  neutered.add(name);
  const failures = await selfTest();
  if (failures === 0) {
    console.log(`\nguards: MUTANT SURVIVED - ${name} was neutered and every case still passed. That mechanism has no guard.`);
    process.exit(1);
  }
  console.log(`\nguards: caught-with=${name}, ${failures} case(s) failed once ${name} was neutered`);
  process.exit(0);
} else {
  const failures = await selfTest();
  console.log(failures === 0 ? `\nguards: ${CASES.length} self-test cases pass` : `\nguards: ${failures} case(s) failed`);
  process.exit(failures === 0 ? 0 : 1);
}
