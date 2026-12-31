// How each athlete and club looks in 3D, matched by eye to the portraits.
import { byId, clubById } from "../lib/league.ts";

const SKIN = { a: "#e8c3ab", b: "#d9ab8c", c: "#bd8a66", d: "#8f5f42", e: "#6a4230", f: "#4c2e22" } as const;
const HAIR = { k: "#17110f", n: "#3a2418", m: "#6a4427", g: "#c79a5f", l: "#dcbf8c", r: "#8d3a1c" } as const;
const STYLE = { s: "short", t: "tied", l: "long", f: "afro" } as const;
const CODE: Record<string, string> = {
  adeleke: "ekf", anand: "ckl", ando: "bkt", andrade: "ckl", anker: "amt", ashford: "cnf", bara: "ckt", brandt: "ant", brenner: "agt", calder: "ckl", dube: "eks", fabre: "ant", falk: "alt", fenn: "arl", ferro: "ckt",
  halden: "all", hale: "dkl", halvorsen: "agl", hamada: "bmt", harlow: "all", harrow: "ant", holloway: "bmt", ibarra: "cnl", kade: "ekl", kestrel: "arl", "kira-vance": "art", kovac: "bnt", kowalska: "agt", kowalski: "agl", linden: "amt",
  lindqvist: "all", lumen: "cnt", marek: "amt", marlowe: "arl", marsh: "ekl", mensah: "ekt", moreau: "dkl", ndiaye: "fkl", okafor: "fkl", okonkwo: "dkl", osei: "eks", park: "bkt", petrova: "ant", quill: "arl", renner: "bml", richter: "agt",
  rose: "cnl", rue: "dkl", sable: "ckt", solace: "eks", solis: "cnl", stone: "alt", strom: "agl", talvi: "all", tam: "bkt", "tara-corvo": "bkl", vasquez: "cnt", voss: "bml", weil: "bnt", weiss: "bnt",
};
export interface Look { skin: string; hair: string; style: string }
export const lookOf = (id: string): Look => { const c = CODE[id] ?? (id.startsWith("grid-")?["eks","bns","dkf","ams","fks","cks"][Number(id.slice(5))%6]:"bnt"); return { skin: SKIN[c[0] as keyof typeof SKIN], hair: HAIR[c[1] as keyof typeof HAIR], style: STYLE[c[2] as keyof typeof STYLE] }; };
/** Unnamed players who fill out a football side. */
export const extraLook = (n: number): Look => ({ skin: Object.values(SKIN)[(n * 7) % 6], hair: Object.values(HAIR)[(n * 5) % 4], style: n % 2 ? "tied" : "long" });
export const hash = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; };
export const shirtOf = (id: string) => ({ num: byId.get(id)!.number ?? 0, name: byId.get(id)!.fullName });

export interface Kit { shirt: string; shirt2: string; shorts: string; socks: string; pattern: number; num: string; gk: string; helmet: string; stripe: string; glow: string }
const k = (shirt: string, shirt2: string, shorts: string, socks: string, pattern: number, num: string, glow: string, helmet = shirt, stripe = "#c8102e"): Kit => ({ shirt, shirt2, shorts, socks, pattern, num, glow, helmet, stripe, gk: "#c98a1c" });
const G = "#1b7a5c", RED = "#b0142a", INK = "#141416", BONE = "#ece7df";
const KITS: Record<string, Kit> = {
  "storm-strikers": k(INK, G, INK, INK, 3, "#f5f1ea", "#2fae82"), "rl-premier": k(INK, "#cfcac2", INK, INK, 2, "#f5f1ea", "#dfe6ee"),
  "veil-athletic": k(INK, "#15543f", INK, INK, 1, "#f5f1ea", "#1f9a72"), emberline: k(INK, RED, INK, INK, 0, "#f5f1ea", "#ff3b4a"),
  "iron-hollow": k(RED, "#0e4d3a", "#8f1022", "#0e4d3a", 4, "#f5f1ea", "#ff3b4a", RED, "#0e4d3a"), "night-foundry": k(INK, "#6e0a1b", INK, INK, 6, "#f5f1ea", "#c8102e", INK, "#6e0a1b"),
  ashfall: k(INK, RED, INK, RED, 5, "#f5f1ea", "#ff2a3c", INK, RED), "cinder-athletic": k(INK, "#ff4a3c", INK, INK, 0, "#f5f1ea", "#ff7a45", INK, "#ff4a3c"),
};
/** Away sides wear white with their own trim, because most club kits are black. */
export function kitOf(club: string, away: boolean): Kit {
  const color=clubById.get(club)?.color; const h = color?k(color,"#b4d7ff",color,color,6,"#ffffff",color,color,"#ffffff"):KITS[club]; if (!away) return h;
  const accent = ["rl-premier"].includes(club) ? "#8d99a8" : h.shirt2 === "#6e0a1b" ? RED : h.shirt2 === "#0e4d3a" ? RED : h.shirt2;
  return { ...h, shirt: BONE, shirt2: accent, shorts: BONE, socks: accent, num: "#17110f", gk: "#5b3a8c" };
}
