import {
  ATHLETES,
  CLUBS,
  type CanonAthlete,
  type CanonClub,
} from "../../../sim/src/index.ts";
export const leagues = {
  soccer: {
    game: "soccer",
    division: "Women’s",
    name: "Soccer",
    cover: "okafor",
    team: "Valkyrie XI",
  },
  football: {
    game: "football",
    division: "Women’s",
    name: "Football",
    cover: "rose",
    team: "Valkyrie Blitz",
  },
  gridiron: {
    game: "football",
    division: "Men’s",
    name: "Football",
    cover: "grid-0",
    team: "Harbor Blitz",
  },
  basketball: {
    game: "basketball",
    division: "Men’s",
    name: "Basketball",
    cover: "hoop-0",
    team: "Skyline Five",
  },
} as const;
export type Sport = keyof typeof leagues;
export const sports = Object.keys(leagues) as Sport[];
export const title = (s: Sport) => leagues[s].division + " " + leagues[s].name;
export const clubs: (CanonClub & { league: Sport; color?: string })[] =
  CLUBS.map((c) => ({ ...c, league: c.sport }));
export const athletes: (CanonAthlete & { league: Sport })[] = ATHLETES.map(
  (a) => ({ ...a, league: a.sport }),
);
const football = ["QB", "RB", "WR", "TE", "LB", "DL", "WR", "RB"];
const basketball = ["PG", "SG", "SF", "PF", "C"];
const notes: Record<string, string> = {
  QB: "Reads the blitz and attacks the deep middle",
  RB: "Turns a narrow seam into a breakaway",
  WR: "Tracks the deep ball over either shoulder",
  TE: "Finds space between the linebackers",
  LB: "Pursues runners from sideline to sideline",
  DL: "Collapses the pocket with a quick first step",
  PG: "Controls the tempo and finds cutters",
  SG: "Runs off screens for catch-and-shoot threes",
  SF: "Attacks closeouts and finishes in traffic",
  PF: "Boxes out and scores from the elbow",
  C: "Protects the rim and cleans up the glass",
};
const names = [
  "Marcus Cole|Theo Knox|Devin Holt|Grant Webb|Omar Kane|Miles Boone|Felix Hart|Dante Ross",
  "Adrian Bell|Curtis Lane|Jalen Dean|Jonah West|Nico Wade|Dominic King|Isaiah Hyde|Blake Avery",
  "Caleb Moss|Mason Ellis|Kai Silva|Andre Banks|Noah Nash|Darius Parks|Sean Wynn|Ty Jordan",
  "Julian Cruz|Reese Perry|Jordan Young|Isaac Long|Logan Dunn|Eli Brooks|Bryce Hall|Cole Rivers",
  "Malik Hayes|Diego Marin|Dorian Miles|Idris Reed|Jonas Bauer|Cameron Vale|Eric Nolan|Viktor Petrov",
  "Luc Morel|Miles Bishop|Jesse Ford|Hugo Costa|Tomas Novak|Aaron Price|Oscar James|Lionel Scott",
  "Zion Fields|Drew Porter|Robin Chen|Bruno Alves|Andre Foster|Corey Grant|Leon Ellis|Amir Knight",
  "Ezra Davis|Jamal Ellis|Ari Brooks|Troy Gray|Luca Ricci|Jay Finch|Kofi Mensah|Ivan Markovic",
];
const teams = [
  ["Lake City", "233fba", "Deep passes and play action"],
  ["Bay Forge", "7452bd", "Power runs and tight formations"],
  ["North Union", "037e84", "Fast starts and pressure defence"],
  ["Delta Rush", "b42c45", "Quick throws and outside runs"],
  ["Mesa Heat", "df6017", "High screens and quick cuts"],
  ["Capitol Wave", "116aad", "Ball movement and corner threes"],
  ["Forest City", "087856", "Half-court sets and post play"],
  ["Metro Rise", "913991", "Transition and relentless pace"],
];
export const slots = {
  soccer: ["GK", "DF", "MF", "FWD", "FLEX:DF,MF,FWD"],
  football: ["QB", "RB", "WR", "FLEX:RB,WR,TE", "DEF:LB,DL"],
  basketball: ["PG", "SG", "SF", "PF", "C"],
};
teams.forEach(([club, color, style], i) => {
  const hoops = i >= 4,
    league = hoops ? "basketball" : "gridiron",
    sport = leagues[league].game,
    prefix = hoops ? "hoop-" : "grid-";
  clubs.push({
    league,
    sport,
    name: club,
    id: prefix + "club-" + (i % 4),
    style,
    color: "#" + color,
    kit: "#" + color,
  });
  names[i].split("|").forEach((fullName, j) => {
    const position = hoops ? basketball[j < 5 ? j : (j + i) % 5] : football[j],
      displayName = fullName.split(" ")[1],
      rating = 93 - ((j * 7 + i * 5) % 29);
    athletes.push({
      league,
      id: prefix + ((i % 4) * 8 + j),
      sport,
      position,
      fullName,
      displayName,
      name: displayName.toUpperCase(),
      number: (hoops
        ? [3, 11, 23, 32, 55, 7, 22, 44]
        : [12, 24, 88, 81, 54, 91, 16, 31])[j],
      rating,
      tier: rating > 85 ? "STAR" : rating > 73 ? "CORE" : "ROTATION",
      club,
      listedTeam: club,
      flexOf: null,
      canonCore: false,
      provisional: false,
      note: "",
      hook: notes[position],
    });
  });
});
