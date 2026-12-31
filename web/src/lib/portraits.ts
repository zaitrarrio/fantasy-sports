import { byId, clubByName } from "./league.ts";
const uniforms = new Map<string, string>();
export function portrait(id: string, thumb = false) {
  const a = byId.get(id)!;
  if (!a || a.league === "soccer" || a.league === "football")
    return "./" + (thumb ? "thumbs" : "athletes") + "/" + id + ".webp";
  if (id === "hoop-0" || id === "grid-0") return "./athletes/leads.webp#" + id;
  if (uniforms.has(id)) return uniforms.get(id)!;
  const color = clubByName.get(a.club!)!.color,
    hoops = a.sport === "basketball";
  const shape = hoops
    ? "M63 40L93 30Q110 89 127 30L157 40Q151 97 177 106L181 236H39L43 106Q69 97 63 40Z"
    : "M24 55L87 31L110 53L133 31L196 55L217 111L177 124L171 106L177 236H43L49 106L43 124L3 111Z";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 260">
 <defs><radialGradient id="bg" cy="35%" r="72%"><stop stop-color="${color}"/><stop offset="1" stop-color="#070a10"/></radialGradient>
 <linearGradient id="light"><stop stop-opacity=".55"/><stop offset=".38" stop-color="white" stop-opacity=".13"/><stop offset=".75" stop-opacity=".15"/><stop offset="1" stop-opacity=".65"/></linearGradient></defs>
 <path fill="url(#bg)" d="M0 0H220V260H0Z"/>
 <path d="${shape}" fill="${color}" stroke="#fff" stroke-width="3"/>
 <path d="${shape}" fill="url(#light)"/>
 <g fill="white" font-family="Arial,sans-serif" font-weight="900" text-anchor="middle"><text x="110" y="88" font-size="12" letter-spacing="1">${a.name}</text><text x="110" y="158" font-size="76">${a.number}</text></g></svg>`;
  const src = "data:image/svg+xml," + encodeURIComponent(svg);
  uniforms.set(id, src);
  return src;
}
