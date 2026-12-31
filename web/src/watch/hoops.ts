import type { Possession } from "../../../sim/src/basketball.ts";
import {
  Motion,
  loadMotion,
  kitAtlas,
  width,
  height,
  type Pose,
} from "./teamGraph.ts";
import { kitOf } from "./looks.ts";
import { byId } from "../lib/league.ts";

export const possessionSeconds = 3;
type Team = { teamId: string; athletes: { athleteId: string }[] };
type Context = CanvasRenderingContext2D;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function oval(
  c: Context,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  line = 0,
) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  if (line) {
    c.strokeStyle = color;
    c.lineWidth = line;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}
function arena(color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const c = canvas.getContext("2d")!;
  let seed = 37;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = "#101827";
  c.fillRect(0, 0, 960, 540);
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 80; i++) {
      const x = i * 12 + random() * 6,
        y = j * 16 + random() * 6;
      c.globalAlpha = 0.24 + j * 0.065;
      oval(
        c,
        x,
        y + 9,
        7,
        8,
        [color, "#9aadc1", "#373c51", "#171a21"][Math.floor(random() * 4)],
      );
      oval(c, x, y, 4, 5, random() > 0.5 ? "#9b6753" : "#dfb896");
    }
  c.globalAlpha = 1;
  c.fillStyle = "#0e1420";
  c.fillRect(0, 104, 960, 40);
  c.fillStyle = "#edf3ff";
  c.font = "italic 22px Anton, sans-serif";
  for (let i = 0; i < 6; i++)
    c.fillText(i % 2 ? "   GAME DAY" : "FANTASY HQ", 12 + 164 * i, 132);
  for (let i = 0; i < 40; i++) {
    c.fillStyle = "hsl(33 63% " + (65 + random() * 12) + "%)";
    c.fillRect(0, 144 + i * 10, 960, 10);
    for (let x = random() * 165; x < 960; x += 165) {
      c.fillStyle = "#80401033";
      c.fillRect(x, 144 + i * 10, 1, 10);
    }
  }
  const line = "#fff4d5";
  c.strokeStyle = line;
  c.lineWidth = 4;
  c.strokeRect(-5, 159, 874, 352);
  c.fillStyle = color;
  c.fillRect(553, 270, 316, 130);
  c.strokeRect(553, 270, 316, 130);
  oval(c, 553, 335, 80, 50, line, 4);
  c.beginPath();
  c.ellipse(758, 335, 390, 151, 0, Math.PI / 2, 1.5 * Math.PI);
  c.lineTo(869, 184);
  c.moveTo(758, 486);
  c.lineTo(869, 486);
  c.stroke();
  oval(c, -16, 335, 120, 62, line, 4);
  c.fillStyle = "#182138";
  c.fillRect(891, 161, 42, 180);
  c.fillRect(803, 172, 106, 15);
  c.fillStyle = "#e6eff692";
  c.fillRect(790, 102, 38, 110);
  c.strokeStyle = "#fff";
  c.strokeRect(790, 102, 38, 110);
  c.strokeRect(792, 147, 18, 43);
  c.strokeStyle = "#eeeeee";
  c.lineWidth = 2;
  for (let k = -3; k <= 3; k++) {
    c.beginPath();
    c.moveTo(764 + k * 8, 190);
    c.lineTo(764 - k * 5, 224);
    c.stroke();
  }
  oval(c, 764, 190, 27, 7, "#e1450b", 6);
  return canvas;
}

export async function basketball(home: Team, away: Team) {
  const { graph, image } = await loadMotion("hoop");
  const teams = [home, away];
  const colors = teams.map((t, i) => kitOf(t.teamId, i === 1).shirt);
  const kits = colors.map((color) => kitAtlas(image, color));
  const floor = arena(colors[0]);
  return function possession(p: Possession) {
    const shot = !["turnover", "steal"].includes(p.outcome);
    const sx = p.distance === 3 ? 288 : 458,
      sy = 338 + p.angle * 61;
    const slots = [
      [
        [sx, sy],
        [173, 265],
        [239, 457],
        [493, 222],
        [621, 466],
      ],
      [
        [sx + 100, sy + 14],
        [303, 225],
        [387, 464],
        [625, 240],
        [713, 373],
      ],
    ];
    const players = teams.flatMap((team, side) => {
      const offense = side === p.side;
      const roster = team.athletes.map((a) => a.athleteId);
      const lead = offense ? p.shooter : p.defender;
      const ids = [
        ...new Set(
          [lead, offense ? p.helper : undefined, p.rebound, ...roster].filter(
            (id): id is string => !!id && roster.includes(id),
          ),
        ),
      ];
      return ids.slice(0, 5).map((id, j) => {
        const [x, y] = slots[offense ? 0 : 1][j];
        const primary = id === p.shooter;
        const motion = new Motion(
          graph,
          primary ? "side" : offense ? "ready" : "guard",
          (j * 0.19 + side * 0.08) % 1,
        );
        return { id, x, y, primary, offense, side, motion, j };
      });
    });
    let last = 0;
    return function draw(c: Context, t: number) {
      const dt = t - last;
      last = t;
      c.drawImage(floor, 0, 0);
      const advance = clamp(t / 0.76);
      const release = 1.32 + (6 / 16) * 0.76;
      const loose = players.find(
        (a) => a.id === (p.outcome === "steal" ? p.defender : p.rebound),
      );
      const target = players.find((a) => !a.offense && a.j === 0)!;
      const actors = players
        .map((a) => {
          let pose: Pose = a.offense ? "ready" : "guard";
          const x =
            a.x - (a.primary ? 95 : a.j === 0 ? 48 : 25) * (1 - advance);
          const y = a.y + (a.j ? 9 * Math.sin(t * 2 + a.j) : 0);
          let cell = a.motion.step(pose, 0);
          const steps = Math.ceil(dt * 60);
          for (let n = 1; n <= steps; n++) {
            const time = t - dt + ((n - 0.5) * dt) / steps;
            if (a.primary) {
              pose =
                time < 0.63
                  ? "side"
                  : shot && time >= 0.94 && time < 1.32
                    ? "load"
                    : "ready";
            } else if (a === loose && time > 2.12) pose = "ready";
            else if (a.offense && time > 1.5 && a.j === 3) pose = "guard";
            cell = a.motion.step(pose, dt / steps);
          }
          const h = 95 + (y - 200) * 0.28;
          return { ...a, x, y, h, cell };
        })
        .sort((a, b) => a.y - b.y);
      for (const a of actors) {
        oval(c, a.x, a.y, 31, 7, "#29180050");
        if (a.primary) oval(c, a.x, a.y, 39, 10, "#c4ff63", 4);
      }
      for (const { x, y, h, side, offense, cell, id, primary } of actors) {
        c.save();
        const jump =
          cell.row === 10 ? Math.max(0, 1 - Math.abs(cell.frame - 6) / 4) : 0;
        c.translate(x, y - jump * h * 0.14);
        c.scale(offense ? 1 : -1, 1);
        const w = (h * width) / height;
        c.drawImage(
          kits[side],
          cell.frame * width,
          cell.row * height,
          width,
          height,
          -w / 2,
          -h + 2,
          w,
          h,
        );
        c.restore();
        if (primary || id === p.defender || id === p.rebound) {
          oval(c, x, y + 19, 16, 12, primary ? "#c4ff63" : "#112034");
          c.font = "bold 16px sans-serif";
          c.fillStyle = primary ? "#15221a" : "#fff";
          c.textAlign = "center";
          c.fillText(String(byId.get(id)?.number ?? ""), x, y + 24);
        }
      }
      const hero = actors.find((a) => a.primary)!;
      const cell = hero.cell;
      if (
        (cell.row === 9 && cell.frame >= 2) ||
        (cell.row === 10 && cell.frame < 6)
      )
        return;
      let x = hero.x + 26,
        y = sy - hero.h * 0.54 + Math.abs(Math.sin(t * 10)) * hero.h * 0.43;
      if (shot && t >= release) {
        const blocked = p.outcome === "block";
        const u = clamp((t - release) / (blocked ? 0.29 : 0.78));
        const tx = blocked ? target.x : 764,
          ty = blocked ? target.y - 148 : 190;
        x = mix(sx + 22, tx, u);
        y = mix(sy - hero.h * 1.12, ty, u) - (blocked ? 75 : 352) * u * (1 - u);
        if (u === 1) {
          const v = clamp((t - release - (blocked ? 0.29 : 0.78)) / 0.68);
          x = mix(tx, loose ? loose.x + 24 : tx, v);
          y =
            mix(ty, loose ? loose.y - 75 : 327, v) -
            (loose ? 170 : 0) * v * (1 - v);
        }
      } else if (!shot && t > 1) {
        const u = clamp((t - 1) / 0.8);
        x = mix(sx + 26, loose ? loose.x - 20 : 951, u);
        y =
          mix(sy - 52, loose ? loose.y - 69 : 502, u) -
          Math.abs(Math.sin(u * Math.PI * 2)) * 28;
      }
      oval(c, x, y, 11, 11, "#56200e");
      oval(c, x, y, 9, 9, "#ee742d");
      oval(c, x, y, 4, 9, "#762708", 1.6);
    };
  };
}
