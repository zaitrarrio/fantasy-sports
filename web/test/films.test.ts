import assert from "node:assert/strict"; import { existsSync } from "node:fs"; import test from "node:test";
import { FILMS, filmUrl, filmsFor, withFilms, type Act } from "../src/lib/films.ts"; import { reel, type Highlight } from "../src/lib/highlights.ts"; import { byId } from "../src/lib/league.ts"; import { castOf, sceneFor, sceneLength } from "../src/watch/plays.ts";

test("every film listed is there, for an athlete who exists, and tells its story before it ends", () => {
  for (const [id, acts] of Object.entries(FILMS)) { assert.ok(byId.has(id), id); for (const [act, f] of Object.entries(acts)) { assert.ok(existsSync(new URL(`../public/${filmUrl(id, act as Act)}`, import.meta.url)), `${id} ${act}`); assert.ok(f!.know < f!.secs); } }
});
test("films take over just before the finish, and scenes without one are untouched", () => {
  let filmed = 0, plain = 0; for (let s = 0; s < 40; s++) { const r = reel("soccer", `f${s}`, 1, s % 2), c = castOf(r); for (const h of r.moments as Highlight[]) { const a = sceneFor(h, r, c), b = withFilms(a, h), n = filmsFor(h).length;
    if (!n) { assert.equal(a, b); plain++; continue; } filmed++; assert.equal(b.segs.length, n + 1); assert.ok(!b.segs[0].film && b.segs[0].to > b.segs[0].from && b.segs[0].to < a.hit, "the finish is not given away twice"); assert.ok(b.segs.slice(1).every((g) => g.film)); assert.ok(sceneLength(b) < 16); } }
  assert.ok(filmed > 5 && plain > 50, `${filmed} filmed, ${plain} plain`);
});
