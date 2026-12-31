import {portrait} from "./lib/portraits.ts"
import { useEffect, useRef, type ReactNode } from "react";
import { byId, clubByName, fixtureFor, fmt, form, outs, pos, week, type League } from "./lib/league.ts";

export const thumb = (id:string)=>portrait(id,true)
export const photo = (id:string)=>portrait(id)
export const last = (id: string) => byId.get(id)!.fullName.split(" ").slice(1).join(" ");
export const full = (id: string) => byId.get(id)!.fullName;

export function Close({ onClick }: { onClick: () => void }) {
  return <button type="button" className="x" aria-label="Close" onClick={onClick}><svg viewBox="0 0 20 20" fill="none" strokeLinecap="round"><path d="M4 4l12 12M16 4L4 16" /></svg></button>;
}
export function Sheet({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return <dialog ref={ref} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>{children}</dialog>;
}
export function AthleteRow({ l, id, onOpen, action, value, sel, sub }: { l: League; id: string; onOpen: () => void; action?: ReactNode; value?: ReactNode; sel?: boolean; sub?: string }) {
  const out = outs(l.sport, l.seed, l.phase === "season" ? week(l) : 0).get(id);
  return (
    <div className={`ath ${sel ? "sel" : ""}`}>
      <img src={thumb(id)} alt="" loading="lazy" width={52} height={52} />
      <button onClick={onOpen} data-id={id}><b>{full(id)} {out && <span className="tag">Out</span>}</b><small>{pos(id)}, {byId.get(id)!.club}{sub ? `. ${sub}` : ""}</small></button>
      <div className="row" style={{ alignItems: "center", flexWrap: "nowrap", gap: 12 }}>{value ?? <div className="val"><span className="num">{fmt(form(l).get(id)!.avg)}</span><small>avg</small></div>}{action}</div>
    </div>
  );
}
export function Opponent({ l, id }: { l: League; id: string }) {
  const f = fixtureFor(l.sport, l.seed, week(l), id); return <>{f.home ? "v" : "at"} {f.opponent.name}</>;
}
export const clubOf = (id: string) => clubByName.get(byId.get(id)!.club!)!;
