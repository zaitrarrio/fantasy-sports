// Seeded RNG.
// Choice: mulberry32 — a small, well-known 32-bit PRNG with good statistical
// behaviour for game simulation, trivially portable across JS engines, and
// deterministic for a given 32-bit state (integer math only, so results do
// not depend on floating-point platform quirks in the stream itself).
// Seed derivation: a string seed is hashed with FNV-1a (32-bit), then run
// through one splitmix32 step to spread entropy across the state space
// before mulberry32 takes over. Sub-streams are derived per fixture and per
// athlete by hashing seed + fixture id + athlete id, so a result never
// depends on lineup ordering.

export type Rng = () => number;

export function hashSeedString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function splitmix32(state: number): number {
  let z = (state + 0x9e3779b9) >>> 0;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
  return (z ^ (z >>> 16)) >>> 0;
}

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A deterministic stream for one named sub-stream of a fixture. */
export function streamFor(seed: string, fixtureId: string, streamId: string): Rng {
  const hashed = hashSeedString(`${seed}::${fixtureId}::${streamId}`);
  return mulberry32(splitmix32(hashed));
}

/** Standard normal sample (Box–Muller) from a uniform stream. */
export function gauss(rng: Rng, mean: number, sd: number): number {
  const u1 = Math.max(rng(), 1e-12);
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * sd;
}

/** Poisson sample (Knuth) — fine for the small rates used here. */
export function poisson(rng: Rng, lambda: number): number {
  if (lambda <= 0) return 0;
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rng();
  } while (p > limit);
  return k - 1;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}
