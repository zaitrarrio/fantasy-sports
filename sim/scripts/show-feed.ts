// One-off: print the 6B event feed for candidate launch seeds.
import { simulate } from "../src/simulate.ts";
import { deriveEvents } from "../src/events.ts";
import { launchFixture } from "./find-launch-fixture.ts";

const fixture = launchFixture();
for (const seed of process.argv.slice(2)) {
  const r = simulate(seed, fixture);
  const feed = deriveEvents(seed, fixture, r);
  console.log(`\n=== ${seed}: ${feed.homeScore}-${feed.awayScore} ===`);
  for (const e of feed.events) {
    const m = e.stoppage ? `${e.minute}+${e.stoppage}` : `${e.minute}`;
    const who = [e.athleteId, e.assisterId ? `ast ${e.assisterId}` : "", e.opponentGkId ? `vs ${e.opponentGkId}` : ""]
      .filter(Boolean)
      .join(" ");
    console.log(`  ${String(e.sequence).padStart(2)} ${m.padStart(5)} ${e.type.padEnd(10)} ${(e.teamId ?? "-").padEnd(15)} ${who}`);
  }
}
