// Canon registry data — the approved Rose League universe.
// Sources: design/CANON.md (the original 13 athletes, locked 2026-11-09) and
// design/ROSTER-G1.md (the Gate G1 world build, approved by the user
// 2026-11-10: 61 athletes, 8 clubs). The 13 originals carry canonCore: true;
// everyone else is a G1 addition. `listedTeam` is the Team column of the
// original canon table, verbatim. `club` is the resolved club after canon
// decision 2 (2026-11-09): clubs own athletes, manager squads are a separate
// namespace, so a listed team that is in fact a manager squad resolves to a
// real club here (Rose -> Iron Hollow) or to null (Vega — Solaris is a
// manager-squad name, not a club).
//
// `tier` and `rating` are sim-balance engine parameters assigned by the sim;
// canon publishes neither tiers nor ratings, so both are non-canon metadata,
// exactly as ratings were labelled in Session 1. `provisional` is retained
// for schema compatibility: the eight former provisionals were approved
// as-is at Gate G1, so every athlete is final and the flag is false for all.

export type Sport = "football" | "soccer" | "basketball";
export type Tier = "STAR" | "CORE" | "ROTATION";

export interface CanonAthlete {
  id: string;
  name: string;
  displayName: string;
  fullName: string;
  sport: Sport;
  position: string | null;
  /** Underlying position for FLEX athletes ("WR" | "RB"); null otherwise. */
  flexOf: string | null;
  number: number | null;
  listedTeam: string | null;
  club: string | null;
  tier: Tier;
  hook: string;
  canonCore: boolean;
  provisional: boolean;
  rating: number;
  note: string;
}

export interface CanonClub {
  id: string;
  name: string;
  sport: Sport;
  style: string;
  kit: string;
}

export interface ManagerSquad {
  id: string;
  name: string;
}

// The eight clubs of the approved G1 universe. Storm Strikers and RL Premier
// are canon clubs (CANON.md); the other six were named on the G1 sheet.
export const CLUBS: CanonClub[] = [
  { id: "iron-hollow", name: "Iron Hollow", sport: "football", style: "Runs downhill through the smoke", kit: "Poison-red shirt, deep-green centre stripe — Rose's canon kit, worn club-wide" },
  { id: "night-foundry", name: "Night Foundry", sport: "football", style: "Forged for fourth-quarter football", kit: "Ground-black shirt, poison-deep smoke fade, flood-white numbers" },
  { id: "ashfall", name: "Ashfall", sport: "football", style: "Defense first; the ash settles last", kit: "Ground-black shirt, poison-red shoulder bar" },
  { id: "cinder-athletic", name: "Cinder Athletic", sport: "football", style: "Burns slow, finishes hot", kit: "Ground-black shirt, poison-hot side stripe" },
  { id: "storm-strikers", name: "Storm Strikers", sport: "soccer", style: "Presses high, counters at storm speed", kit: "Ground-black shirt, deep-green sash — the green-smoke identity (canon club)" },
  { id: "rl-premier", name: "RL Premier", sport: "soccer", style: "Possession side, patient until the cut", kit: "Ground-black shirt, flood-white pinstripe, deep-green cuffs (canon club)" },
  { id: "veil-athletic", name: "Veil Athletic", sport: "soccer", style: "Low block, sudden daylight", kit: "Ground-black shirt, deep-green hoops — green worn as identity" },
  { id: "emberline", name: "Emberline", sport: "soccer", style: "Wide play, embers on the wings", kit: "Ground-black shirt, poison-red wing stripe, deep-green trim" },
];

// Manager squad names named in CANON.md decision 2. These are fantasy squad
// names (a manager's team), never athlete clubs. Unchanged at G1.
export const MANAGER_SQUADS: ManagerSquad[] = [
  { id: "valkyrie-xi", name: "Valkyrie XI" },
  { id: "siren-storm", name: "Siren Storm" },
  { id: "solaris-dynasty", name: "Solaris Dynasty" },
];

const G1_NOTE = "G1 world build (ROSTER-G1.md, approved 2026-11-10).";

export const ATHLETES: CanonAthlete[] = [
  // ---- Iron Hollow (football) ----
  {
    id: "marlowe", name: "MARLOWE", displayName: "Marlowe", fullName: "June Marlowe",
    sport: "football", position: "QB", flexOf: null, number: 8,
    listedTeam: null, club: "Iron Hollow", tier: "STAR",
    hook: "Silent until the snap, then thunder",
    canonCore: true, provisional: false, rating: 85,
    note: "Assignment from canon decision 3 (Football QB), approved as-is at Gate G1; placed at Iron Hollow with Rose for the launch fixture.",
  },
  {
    id: "lumen", name: "LUMEN", displayName: "Lumen", fullName: "Noor Lumen",
    sport: "football", position: "FLEX", flexOf: "WR", number: 13,
    listedTeam: null, club: "Iron Hollow", tier: "ROTATION",
    hook: "Appears where the coverage isn't",
    canonCore: false, provisional: false, rating: 74, note: G1_NOTE,
  },
  {
    id: "voss", name: "VOSS", displayName: "Voss", fullName: "Tessa Voss",
    sport: "football", position: "WR", flexOf: null, number: 17,
    listedTeam: null, club: "Iron Hollow", tier: "CORE",
    hook: "Catches everything thrown into darkness",
    canonCore: false, provisional: false, rating: 83, note: G1_NOTE,
  },
  {
    id: "hale", name: "HALE", displayName: "Hale", fullName: "Wren Hale",
    sport: "football", position: "WR", flexOf: null, number: 19,
    listedTeam: null, club: "Iron Hollow", tier: "ROTATION",
    hook: "Quiet feet, sudden separation",
    canonCore: false, provisional: false, rating: 75, note: G1_NOTE,
  },
  {
    id: "rose", name: "ROSE", displayName: "Poison Rose", fullName: "Marisol Rose",
    sport: "football", position: "RB", flexOf: null, number: 33,
    listedTeam: "Valkyrie XI", club: "Iron Hollow", tier: "STAR",
    hook: "Breaks the smoke wall first",
    canonCore: true, provisional: false, rating: 92,
    note: "The hero. Identity locked to the approved hero still. Captain. Canon decision 2: Valkyrie XI is a manager squad, not her club; her club Iron Hollow was named on the G1 sheet.",
  },
  {
    id: "calder", name: "CALDER", displayName: "Calder", fullName: "Ines Calder",
    sport: "football", position: "LB", flexOf: null, number: 54,
    listedTeam: null, club: "Iron Hollow", tier: "CORE",
    hook: "Reads the run before it forms",
    canonCore: false, provisional: false, rating: 82, note: G1_NOTE,
  },
  {
    id: "stone", name: "STONE", displayName: "Stone", fullName: "Petra Stone",
    sport: "football", position: "TE", flexOf: null, number: 88,
    listedTeam: null, club: "Iron Hollow", tier: "ROTATION",
    hook: "A wall that learned routes",
    canonCore: false, provisional: false, rating: 73, note: G1_NOTE,
  },
  {
    id: "ferro", name: "FERRO", displayName: "Ferro", fullName: "Lia Ferro",
    sport: "football", position: "DL", flexOf: null, number: 97,
    listedTeam: null, club: "Iron Hollow", tier: "ROTATION",
    hook: "First step through the line",
    canonCore: false, provisional: false, rating: 76, note: G1_NOTE,
  },
  // ---- Night Foundry (football) ----
  {
    id: "fabre", name: "FABRE", displayName: "Fabre", fullName: "Odette Fabre",
    sport: "football", position: "QB", flexOf: null, number: 7,
    listedTeam: null, club: "Night Foundry", tier: "CORE",
    hook: "Throws strikes through falling ash",
    canonCore: false, provisional: false, rating: 84, note: G1_NOTE,
  },
  {
    id: "kade", name: "KADE", displayName: "Kade", fullName: "Veda Kade",
    sport: "football", position: "WR", flexOf: null, number: 11,
    listedTeam: null, club: "Night Foundry", tier: "STAR",
    hook: "One cut and the night opens",
    canonCore: true, provisional: false, rating: 83,
    note: "Assignment from canon decision 3 (Football WR), approved as-is at Gate G1.",
  },
  {
    id: "marek", name: "MAREK", displayName: "Marek", fullName: "Ilsa Marek",
    sport: "football", position: "WR", flexOf: null, number: 18,
    listedTeam: null, club: "Night Foundry", tier: "ROTATION",
    hook: "Back-shoulder artist after dark",
    canonCore: false, provisional: false, rating: 74, note: G1_NOTE,
  },
  {
    id: "quill", name: "QUILL", displayName: "Quill", fullName: "Fern Quill",
    sport: "football", position: "FLEX", flexOf: "RB", number: 21,
    listedTeam: null, club: "Night Foundry", tier: "ROTATION",
    hook: "Third-down spark, return threat",
    canonCore: false, provisional: false, rating: 72, note: G1_NOTE,
  },
  {
    id: "tam", name: "TAM", displayName: "Tam", fullName: "Mina Tam",
    sport: "football", position: "RB", flexOf: null, number: 22,
    listedTeam: null, club: "Night Foundry", tier: "CORE",
    hook: "Low, patient, suddenly gone",
    canonCore: false, provisional: false, rating: 81, note: G1_NOTE,
  },
  {
    id: "halvorsen", name: "HALVORSEN", displayName: "Halvorsen", fullName: "Astrid Halvorsen",
    sport: "football", position: "LB", flexOf: null, number: 51,
    listedTeam: null, club: "Night Foundry", tier: "CORE",
    hook: "Sideline to sideline, no pause",
    canonCore: false, provisional: false, rating: 83, note: G1_NOTE,
  },
  {
    id: "brandt", name: "BRANDT", displayName: "Brandt", fullName: "Greta Brandt",
    sport: "football", position: "TE", flexOf: null, number: 86,
    listedTeam: null, club: "Night Foundry", tier: "ROTATION",
    hook: "Seals the edge, slips free",
    canonCore: false, provisional: false, rating: 75, note: G1_NOTE,
  },
  {
    id: "petrova", name: "PETROVA", displayName: "Petrova", fullName: "Zoya Petrova",
    sport: "football", position: "DL", flexOf: null, number: 95,
    listedTeam: null, club: "Night Foundry", tier: "ROTATION",
    hook: "Collapses pockets from the inside",
    canonCore: false, provisional: false, rating: 77, note: G1_NOTE,
  },
  // ---- Ashfall (football) ----
  {
    id: "ando", name: "ANDO", displayName: "Ando", fullName: "Rin Ando",
    sport: "football", position: "QB", flexOf: null, number: 6,
    listedTeam: null, club: "Ashfall", tier: "CORE",
    hook: "Quick release, quicker reset",
    canonCore: false, provisional: false, rating: 82, note: G1_NOTE,
  },
  {
    id: "hamada", name: "HAMADA", displayName: "Hamada", fullName: "Ren Hamada",
    sport: "football", position: "WR", flexOf: null, number: 14,
    listedTeam: null, club: "Ashfall", tier: "CORE",
    hook: "Wins the contested ball",
    canonCore: false, provisional: false, rating: 84, note: G1_NOTE,
  },
  {
    id: "sable", name: "SABLE", displayName: "Sable", fullName: "Romy Sable",
    sport: "football", position: "FLEX", flexOf: "WR", number: 15,
    listedTeam: null, club: "Ashfall", tier: "ROTATION",
    hook: "Small window, sure hands",
    canonCore: false, provisional: false, rating: 73, note: G1_NOTE,
  },
  {
    id: "lindqvist", name: "LINDQVIST", displayName: "Lindqvist", fullName: "Elin Lindqvist",
    sport: "football", position: "RB", flexOf: null, number: 24,
    listedTeam: null, club: "Ashfall", tier: "CORE",
    hook: "North-south, no wasted motion",
    canonCore: false, provisional: false, rating: 83, note: G1_NOTE,
  },
  {
    id: "rue", name: "RUE", displayName: "Rue", fullName: "Calla Rue",
    sport: "football", position: "LB", flexOf: null, number: 52,
    listedTeam: null, club: "Ashfall", tier: "STAR",
    hook: "The tackle everyone hears",
    canonCore: true, provisional: false, rating: 80,
    note: "Assignment from canon decision 3 (Football LB), approved as-is at Gate G1.",
  },
  {
    id: "park", name: "PARK", displayName: "Park", fullName: "Hana Park",
    sport: "football", position: "WR", flexOf: null, number: 80,
    listedTeam: null, club: "Ashfall", tier: "ROTATION",
    hook: "Runs routes like clockwork",
    canonCore: false, provisional: false, rating: 76, note: G1_NOTE,
  },
  {
    id: "weil", name: "WEIL", displayName: "Weil", fullName: "Maren Weil",
    sport: "football", position: "TE", flexOf: null, number: 84,
    listedTeam: null, club: "Ashfall", tier: "ROTATION",
    hook: "Possession hands in traffic",
    canonCore: false, provisional: false, rating: 74, note: G1_NOTE,
  },
  {
    id: "okonkwo", name: "OKONKWO", displayName: "Okonkwo", fullName: "Adaeze Okonkwo",
    sport: "football", position: "DL", flexOf: null, number: 93,
    listedTeam: null, club: "Ashfall", tier: "ROTATION",
    hook: "Two gaps, one answer",
    canonCore: false, provisional: false, rating: 78, note: G1_NOTE,
  },
  // ---- Cinder Athletic (football) ----
  {
    id: "osei", name: "OSEI", displayName: "Osei", fullName: "Efua Osei",
    sport: "football", position: "QB", flexOf: null, number: 9,
    listedTeam: null, club: "Cinder Athletic", tier: "CORE",
    hook: "Extends plays past the whistle",
    canonCore: false, provisional: false, rating: 85, note: G1_NOTE,
  },
  {
    id: "kowalski", name: "KOWALSKI", displayName: "Kowalski", fullName: "Zofia Kowalski",
    sport: "football", position: "WR", flexOf: null, number: 13,
    listedTeam: null, club: "Cinder Athletic", tier: "ROTATION",
    hook: "Boundary toe-tap specialist",
    canonCore: false, provisional: false, rating: 75, note: G1_NOTE,
  },
  {
    id: "dube", name: "DUBE", displayName: "Dube", fullName: "Naledi Dube",
    sport: "football", position: "RB", flexOf: null, number: 26,
    listedTeam: null, club: "Cinder Athletic", tier: "CORE",
    hook: "Patience behind the pulling guard",
    canonCore: false, provisional: false, rating: 82, note: G1_NOTE,
  },
  {
    id: "moreau", name: "MOREAU", displayName: "Moreau", fullName: "Camille Moreau",
    sport: "football", position: "FLEX", flexOf: "RB", number: 28,
    listedTeam: null, club: "Cinder Athletic", tier: "ROTATION",
    hook: "Catches cleanly out of the backfield",
    canonCore: false, provisional: false, rating: 73, note: G1_NOTE,
  },
  {
    id: "richter", name: "RICHTER", displayName: "Richter", fullName: "Lena Richter",
    sport: "football", position: "LB", flexOf: null, number: 58,
    listedTeam: null, club: "Cinder Athletic", tier: "ROTATION",
    hook: "Blitzes off the edge late",
    canonCore: false, provisional: false, rating: 76, note: G1_NOTE,
  },
  {
    id: "anand", name: "ANAND", displayName: "Anand", fullName: "Priya Anand",
    sport: "football", position: "WR", flexOf: null, number: 81,
    listedTeam: null, club: "Cinder Athletic", tier: "ROTATION",
    hook: "Slot craft, instant yards",
    canonCore: false, provisional: false, rating: 74, note: G1_NOTE,
  },
  {
    id: "harlow", name: "HARLOW", displayName: "Harlow", fullName: "Evelyn Harlow",
    sport: "football", position: "TE", flexOf: null, number: 85,
    listedTeam: null, club: "Cinder Athletic", tier: "STAR",
    hook: "The target when it matters most",
    canonCore: true, provisional: false, rating: 79,
    note: "Assignment from canon decision 3 (Football TE), approved as-is at Gate G1. Bench hero in Cinematic Roster.",
  },
  {
    id: "marsh", name: "MARSH", displayName: "Marsh", fullName: "Harriet Marsh",
    sport: "football", position: "DL", flexOf: null, number: 91,
    listedTeam: null, club: "Cinder Athletic", tier: "CORE",
    hook: "Holds the line like a door",
    canonCore: true, provisional: false, rating: 78,
    note: "Assignment from canon decision 3 (Football DL), approved as-is at Gate G1.",
  },
  // ---- Storm Strikers (soccer) ----
  {
    id: "brenner", name: "BRENNER", displayName: "Brenner", fullName: "Katja Brenner",
    sport: "soccer", position: "GK", flexOf: null, number: 1,
    listedTeam: null, club: "Storm Strikers", tier: "ROTATION",
    hook: "Commands her box in the storm",
    canonCore: false, provisional: false, rating: 75, note: G1_NOTE,
  },
  {
    id: "anker", name: "ANKER", displayName: "Anker", fullName: "Freya Anker",
    sport: "soccer", position: "DF", flexOf: null, number: 3,
    listedTeam: null, club: "Storm Strikers", tier: "CORE",
    hook: "Nothing passes on her side",
    canonCore: false, provisional: false, rating: 82, note: G1_NOTE,
  },
  {
    id: "mensah", name: "MENSAH", displayName: "Mensah", fullName: "Akosua Mensah",
    sport: "soccer", position: "DF", flexOf: null, number: 5,
    listedTeam: null, club: "Storm Strikers", tier: "ROTATION",
    hook: "Steps in, plays out clean",
    canonCore: false, provisional: false, rating: 76, note: G1_NOTE,
  },
  {
    id: "linden", name: "LINDEN", displayName: "Linden", fullName: "Saskia Linden",
    sport: "soccer", position: "MF", flexOf: null, number: 6,
    listedTeam: null, club: "Storm Strikers", tier: "ROTATION",
    hook: "Metronome in the middle third",
    canonCore: false, provisional: false, rating: 74, note: G1_NOTE,
  },
  {
    id: "ibarra", name: "IBARRA", displayName: "Ibarra", fullName: "Lucía Ibarra",
    sport: "soccer", position: "MF", flexOf: null, number: 8,
    listedTeam: null, club: "Storm Strikers", tier: "CORE",
    hook: "Turns defense into attack instantly",
    canonCore: true, provisional: false, rating: 82,
    note: "Assignment from canon decision 3 (Soccer MF), approved as-is at Gate G1.",
  },
  {
    id: "okafor", name: "OKAFOR", displayName: "Okafor", fullName: "Chiamaka Okafor",
    sport: "soccer", position: "FWD", flexOf: null, number: 9,
    listedTeam: "Storm Strikers (Siren Storm)", club: "Storm Strikers", tier: "STAR",
    hook: "First to press, first to finish",
    canonCore: true, provisional: false, rating: 91,
    note: "The green-smoke athlete. Soccer-mode face of the app. Siren Storm is her manager-squad mention in the canon table; her club is Storm Strikers.",
  },
  {
    id: "talvi", name: "TALVI", displayName: "Talvi", fullName: "Aino Talvi",
    sport: "soccer", position: "FWD", flexOf: null, number: 11,
    listedTeam: null, club: "Storm Strikers", tier: "ROTATION",
    hook: "Near-post runs, far-post finishes",
    canonCore: false, provisional: false, rating: 77, note: G1_NOTE,
  },
  // ---- RL Premier (soccer) ----
  {
    id: "kira-vance", name: "KIRA VANCE", displayName: "Kira Vance", fullName: "Kira Vance",
    sport: "soccer", position: "GK", flexOf: null, number: 1,
    listedTeam: "RL Premier", club: "RL Premier", tier: "CORE",
    hook: "Calm hands in loud moments",
    canonCore: true, provisional: false, rating: 84,
    note: "Starter, Cinematic Roster.",
  },
  {
    id: "kovac", name: "KOVAC", displayName: "Kovac", fullName: "Petra Kovac",
    sport: "soccer", position: "DF", flexOf: null, number: 2,
    listedTeam: null, club: "RL Premier", tier: "ROTATION",
    hook: "First to every loose ball",
    canonCore: false, provisional: false, rating: 73, note: G1_NOTE,
  },
  {
    id: "harrow", name: "HARROW", displayName: "Harrow", fullName: "Tove Harrow",
    sport: "soccer", position: "DF", flexOf: null, number: 4,
    listedTeam: null, club: "RL Premier", tier: "CORE",
    hook: "Reads crosses two passes early",
    canonCore: false, provisional: false, rating: 81, note: G1_NOTE,
  },
  {
    id: "tara-corvo", name: "TARA CORVO", displayName: "Tara Corvo", fullName: "Tara Corvo",
    sport: "soccer", position: "FWD", flexOf: null, number: 9,
    listedTeam: "RL Premier", club: "RL Premier", tier: "STAR",
    hook: "Scores the goal the move deserved",
    canonCore: true, provisional: false, rating: 86,
    note: "Starter, Cinematic Roster. Canon flags the number clash with Okafor #9: different clubs, acceptable, flagged; kept at G1 approval.",
  },
  {
    id: "renner", name: "RENNER", displayName: "Renner", fullName: "Alina Renner",
    sport: "soccer", position: "MF", flexOf: null, number: 10,
    listedTeam: null, club: "RL Premier", tier: "CORE",
    hook: "Plays the pass before the pass",
    canonCore: false, provisional: false, rating: 83, note: G1_NOTE,
  },
  {
    id: "solis", name: "SOLIS", displayName: "Solis", fullName: "Marina Solis",
    sport: "soccer", position: "MF", flexOf: null, number: 14,
    listedTeam: null, club: "RL Premier", tier: "ROTATION",
    hook: "Keeps the tempo breathing",
    canonCore: false, provisional: false, rating: 75, note: G1_NOTE,
  },
  {
    id: "halden", name: "HALDEN", displayName: "Halden", fullName: "Sigrid Halden",
    sport: "soccer", position: "FWD", flexOf: null, number: 17,
    listedTeam: null, club: "RL Premier", tier: "ROTATION",
    hook: "Drifts in from the left",
    canonCore: false, provisional: false, rating: 76, note: G1_NOTE,
  },
  // ---- Veil Athletic (soccer) ----
  {
    id: "weiss", name: "WEISS", displayName: "Weiss", fullName: "Johanna Weiss",
    sport: "soccer", position: "GK", flexOf: null, number: 1,
    listedTeam: null, club: "Veil Athletic", tier: "CORE",
    hook: "Starts attacks from her own box",
    canonCore: false, provisional: false, rating: 84, note: G1_NOTE,
  },
  {
    id: "ndiaye", name: "NDIAYE", displayName: "Ndiaye", fullName: "Fatou Ndiaye",
    sport: "soccer", position: "DF", flexOf: null, number: 3,
    listedTeam: null, club: "Veil Athletic", tier: "CORE",
    hook: "Wins headers at both ends",
    canonCore: false, provisional: false, rating: 83, note: G1_NOTE,
  },
  {
    id: "solace", name: "SOLACE", displayName: "Solace", fullName: "Amara Solace",
    sport: "soccer", position: "DF", flexOf: null, number: 4,
    listedTeam: null, club: "Veil Athletic", tier: "STAR",
    hook: "The wall attackers plan around",
    canonCore: true, provisional: false, rating: 81,
    note: "Assignment from canon decision 3 (Soccer DF), approved as-is at Gate G1. Bench hero in Cinematic Roster.",
  },
  {
    id: "holloway", name: "HOLLOWAY", displayName: "Holloway", fullName: "Grace Holloway",
    sport: "soccer", position: "MF", flexOf: null, number: 6,
    listedTeam: null, club: "Veil Athletic", tier: "ROTATION",
    hook: "Screens the back four quietly",
    canonCore: false, provisional: false, rating: 74, note: G1_NOTE,
  },
  {
    id: "kowalska", name: "KOWALSKA", displayName: "Kowalska", fullName: "Marta Kowalska",
    sport: "soccer", position: "MF", flexOf: null, number: 8,
    listedTeam: null, club: "Veil Athletic", tier: "CORE",
    hook: "Switches play in one touch",
    canonCore: false, provisional: false, rating: 82, note: G1_NOTE,
  },
  {
    id: "andrade", name: "ANDRADE", displayName: "Andrade", fullName: "Luísa Andrade",
    sport: "soccer", position: "FWD", flexOf: null, number: 9,
    listedTeam: null, club: "Veil Athletic", tier: "CORE",
    hook: "One touch, top corner",
    canonCore: false, provisional: false, rating: 85, note: G1_NOTE,
  },
  {
    id: "ashford", name: "ASHFORD", displayName: "Ashford", fullName: "Ellis Ashford",
    sport: "soccer", position: "FWD", flexOf: null, number: 19,
    listedTeam: null, club: "Veil Athletic", tier: "ROTATION",
    hook: "Arrives late, strikes early",
    canonCore: false, provisional: false, rating: 75, note: G1_NOTE,
  },
  // ---- Emberline (soccer) ----
  {
    id: "bara", name: "BARA", displayName: "Bara", fullName: "Elif Bara",
    sport: "soccer", position: "GK", flexOf: null, number: 1,
    listedTeam: null, club: "Emberline", tier: "ROTATION",
    hook: "Quick off her line",
    canonCore: false, provisional: false, rating: 74, note: G1_NOTE,
  },
  {
    id: "strom", name: "STROM", displayName: "Strom", fullName: "Ingrid Strom",
    sport: "soccer", position: "DF", flexOf: null, number: 2,
    listedTeam: null, club: "Emberline", tier: "CORE",
    hook: "Owns the channel, starts the break",
    canonCore: false, provisional: false, rating: 82, note: G1_NOTE,
  },
  {
    id: "vasquez", name: "VASQUEZ", displayName: "Vasquez", fullName: "Carmen Vasquez",
    sport: "soccer", position: "DF", flexOf: null, number: 5,
    listedTeam: null, club: "Emberline", tier: "ROTATION",
    hook: "Front-foot defender, clean tackles",
    canonCore: false, provisional: false, rating: 76, note: G1_NOTE,
  },
  {
    id: "fenn", name: "FENN", displayName: "Fenn", fullName: "Willa Fenn",
    sport: "soccer", position: "FWD", flexOf: null, number: 7,
    listedTeam: null, club: "Emberline", tier: "STAR",
    hook: "Cuts inside and bends it far",
    canonCore: true, provisional: false, rating: 82,
    note: "Assignment from canon decision 3 (Soccer FWD), approved as-is at Gate G1.",
  },
  {
    id: "adeleke", name: "ADELEKE", displayName: "Adeleke", fullName: "Bisi Adeleke",
    sport: "soccer", position: "MF", flexOf: null, number: 8,
    listedTeam: null, club: "Emberline", tier: "CORE",
    hook: "Carries through the press",
    canonCore: false, provisional: false, rating: 83, note: G1_NOTE,
  },
  {
    id: "falk", name: "FALK", displayName: "Falk", fullName: "Ebba Falk",
    sport: "soccer", position: "MF", flexOf: null, number: 10,
    listedTeam: null, club: "Emberline", tier: "ROTATION",
    hook: "Finds the half-space pocket",
    canonCore: false, provisional: false, rating: 75, note: G1_NOTE,
  },
  {
    id: "kestrel", name: "KESTREL", displayName: "Kestrel", fullName: "Juno Kestrel",
    sport: "soccer", position: "FWD", flexOf: null, number: 18,
    listedTeam: null, club: "Emberline", tier: "ROTATION",
    hook: "Presses keepers into mistakes",
    canonCore: false, provisional: false, rating: 77, note: G1_NOTE,
  },
  // ---- Basketball showcase (unaffiliated in Phase 0) ----
  {
    id: "vega", name: "VEGA", displayName: "Vega", fullName: "Isabela Vega",
    sport: "basketball", position: "G", flexOf: null, number: 7,
    listedTeam: "Solaris", club: null, tier: "STAR",
    hook: "Handles the storm at full speed",
    canonCore: true, provisional: false, rating: 90,
    note: "Stays a basketball guard (canon decision 1). Castable with sim stats in Phase 0; her playable drill arrives with the basketball phase. Solaris is a manager-squad namespace name, not a club — no club in Phase 0.",
  },
];
