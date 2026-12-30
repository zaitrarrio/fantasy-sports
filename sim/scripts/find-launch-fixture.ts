// One-off search for the 6B launch fixture seed.
// Run: node scripts/find-launch-fixture.ts
// Criteria (from the 6B.1 brief): Okafor scores at least once, Vance makes
// at least 2 saves, scoreline 2–1 or 3–2 either way, no red cards.
// Prints every match in the scanned range so a human can pick a watchable
// one; the chosen seed is recorded in sim/6B-FIXTURE.json.
import { ATHLETES } from "../src/canon/canon.ts";
import { simulate } from "../src/simulate.ts";
import type { Fixture } from "../src/types.ts";

export function launchFixture(): Fixture {
  const byId = new Map(ATHLETES.map((a) => [a.id, a]));
  const side = (teamId: string, ids: string[]): Fixture["home"] => ({
    teamId,
    athletes: ids.map((id) => {
      const a = byId.get(id)!;
      return { id: a.id, position: a.position!, rating: a.rating };
    }),
  });
  return {
    id: "rose-league-launch-01",
    sport: "soccer",
    home: side("storm-strikers", ["brenner", "anker", "mensah", "linden", "ibarra", "okafor", "talvi"]),
    away: side("rl-premier", ["kira-vance", "kovac", "harrow", "tara-corvo", "renner", "solis", "halden"]),
  };
}

const isMain = process.argv[1]?.endsWith("find-launch-fixture.ts");
if (!isMain) {
  // Imported for launchFixture() only (e.g. by show-feed.ts / tests).
} else {
  main();
}

function main(): void {
  const fixture = launchFixture();
  const stat = (r: ReturnType<typeof simulate>, team: "home" | "away", id: string, key: string) =>
    r[team].athletes.find((a) => a.athleteId === id)!.stats[key] ?? 0;
  const goals = (r: ReturnType<typeof simulate>, team: "home" | "away") =>
    r[team].athletes.reduce((s, a) => s + (a.stats.goals ?? 0), 0);
  const reds = (r: ReturnType<typeof simulate>) =>
    [...r.home.athletes, ...r.away.athletes].reduce((s, a) => s + (a.stats.redCards ?? 0), 0);

  let found = 0;
  for (let i = 1; i <= 5000 && found < 15; i++) {
    const seed = `rl-launch-${String(i).padStart(3, "0")}`;
    const r = simulate(seed, fixture);
    const hg = goals(r, "home");
    const ag = goals(r, "away");
    const scorelineOk =
      (hg === 2 && ag === 1) || (hg === 1 && ag === 2) || (hg === 3 && ag === 2) || (hg === 2 && ag === 3);
    const okafor = stat(r, "home", "okafor", "goals");
    const vanceSaves = stat(r, "away", "kira-vance", "saves");
    if (okafor >= 1 && vanceSaves >= 2 && scorelineOk && reds(r) === 0) {
      found++;
      const corvo = stat(r, "away", "tara-corvo", "goals");
      const brennerSaves = stat(r, "home", "brenner", "saves");
      const yellows = [...r.home.athletes, ...r.away.athletes].reduce((s, a) => s + (a.stats.yellowCards ?? 0), 0);
      console.log(
        `${seed}: ${hg}-${ag}  Okafor ${okafor}g  Corvo ${corvo}g  Vance ${vanceSaves}sv  Brenner ${brennerSaves}sv  yellows ${yellows}`,
      );
    }
  }
  console.log(`matches in range: ${found}`);
}
