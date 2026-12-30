import { useCallback, useEffect, useState } from "react";
import { validLeague, type League, type Sport } from "./league.ts";

const KEY = "soccer-fantasy-leagues-v1";
export type Saves = Partial<Record<Sport, League>>;

function load(): Saves {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>, out: Saves = {};
    for (const s of ["soccer", "football"] as const) { const l = raw[s]; if (validLeague(l) && l.sport === s) out[s] = l; }
    return out;
  } catch { return {}; }
}
/** Both leagues, saved on this device. */
export function useSaves() {
  const [saves, set] = useState<Saves>(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(saves)); } catch { /* storage unavailable: play on in memory */ } }, [saves]);
  const update = useCallback((sport: Sport, fn: (l: League | undefined) => League | undefined) => set((s) => ({ ...s, [sport]: fn(s[sport]) })), []);
  return [saves, update] as const;
}
