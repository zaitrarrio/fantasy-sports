# sim/ — canon registry + deterministic sim engine

TypeScript, Node ≥ 20. No runtime dependencies (development tooling only:
`typescript` for `npm run typecheck`). Tests use Node's built-in test runner.

```bash
npm install        # dev tooling only
npm test           # canon validation, scoring, director bounds, determinism
npm run gen-seed   # regenerate src/canon/seed.sql from src/canon/canon.ts
npm run sanity     # 10,000 fixtures per sport -> SANITY-REPORT.md (Gate G2)
npm run typecheck
```

## How it fits together

- `src/canon/canon.ts` — the registry: the full approved universe of
  61 athletes and 8 clubs, from `design/CANON.md` (the original 13, flagged
  `canonCore`) plus `design/ROSTER-G1.md` (the Gate G1 world build, approved
  2026-11-10). Tiers and ratings are sim-balance metadata; canon publishes
  neither.
  `schema.sql` is the D1 schema (clubs and manager squads are separate
  tables; nothing in the manager-squad namespace owns athletes).
  `seed.sql` is generated from the TS data — never edit it by hand.
- `src/rng.ts` — mulberry32 PRNG. String seeds are hashed (FNV-1a) and
  scrambled (splitmix32); every fixture and athlete gets its own derived
  stream, so results are reproducible and independent of lineup order.
- `src/scoring/` — the scoring tables as JSON data, plus the scorers.
  Explained in `SCORING.md`.
- `src/director/mapping.json` — director instructions as data. Each one
  shifts at most 3 named, bounded parameters. Unknown instruction ids are
  rejected, never interpreted.
- `src/football.ts`, `src/soccer.ts` — the per-sport models.
  `src/simulate.ts` is the single entry point:
  `simulate(seed, fixture, director?) -> FixtureResult`.
- Output is results only: stat lines and fantasy points for a fixture that
  has been played by the sim. Season AVG and SEASON BEST figures are
  historical aggregates for callers to compute from stored results.
