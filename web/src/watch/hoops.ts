import type { Possession } from "../../../sim/src/basketball.ts";
import {
  Motion,
  loadMotion,
  kitAtlas,
  width,
  height,
  type Pose,
} from "./teamGraph.ts";
import {
  take,
  inFilm,
  releaseProgress,
  celebrate,
  stripReader,
  loadCastFilms,
  runRows,
  takeScale,
  shotProgress,
  filmWidth,
  filmHeight,
} from "./personal.ts";
import { athlete } from "./athlete.ts";
import { arc, bounce, ease, plant } from "./kinematics.ts";
import { planSteps } from "./steps.ts";
import { kitOf } from "./looks.ts";
import { byId } from "../lib/league.ts";

export function possessionSeconds(p: Possession) {
  return p.outcome === "two" || p.outcome === "three" ? 4.18 : 3.25;
}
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
  const { feet, image, steps: stepImage, anchors } = await loadMotion("hoop");
  const teams = [home, away];
  const colors = teams.map((t, i) => kitOf(t.teamId, i === 1).shirt);
  const strides = colors.map((color) => kitAtlas(stepImage, color));
  const kits = colors.map((color) => kitAtlas(image, color));
  const films = await loadCastFilms(
    teams.flatMap((team) => team.athletes.map((a) => a.athleteId)),
  );
  const personal = new Map<string, HTMLCanvasElement>();
  const strips = new Map<string, ReturnType<typeof stripReader>>();
  for (const [key, film] of films) {
    const homePlayer = home.athletes.some(
      (a) => key === a.athleteId || key === a.athleteId + "-season",
    );
    const colour = colors[homePlayer ? 0 : 1];
    if (key.endsWith("-season"))
      strips.set(key.slice(0, -7), stripReader(film, colour));
    else personal.set(key, kitAtlas(film, colour));
  }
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
        const player = athlete(id, "hoop");
        const h = (95 + (y - 200) * 0.28) * player.size;
        const scale = h / 2.2;
        const travel = primary ? (p.distance === 3 ? 1.35 : 1.84) : 0;
        const stop = 0.84 / player.tempo;
        const track = (t: number) => x - travel * scale * (1 - ease(t / stop));
        const plan = primary
          ? planSteps(
              65,
              (f, k) => (k === 0 ? track(f / 60) / scale : 0),
              60,
              () => "walk",
              player.phase,
            )
          : null;
        const cut: Pose | undefined =
          j === 2 ? "front" : j === 3 ? "back" : undefined;
        const motion = new Motion(
          player.graph,
          primary ? "side" : (cut ?? (offense ? "ready" : "guard")),
          player.phase,
        );
        return {
          id,
          x,
          y,
          primary,
          offense,
          side,
          motion,
          j,
          player,
          h,
          scale,
          track,
          plan,
          stop,
          cut,
        };
      });
    });
    let last = 0;
    return function draw(c: Context, t: number) {
      const dt = t - last;
      last = t;
      // Once the shot falls, follow the scorer without revealing the edge of the court.
      c.save();
      if (p.outcome === "two" || p.outcome === "three") {
        const zoom = 1 + 0.86 * ease((t - 2.58) / 0.52);
        c.translate(
          -Math.min(960 * (zoom - 1), Math.max(0, sx * zoom - 480)),
          -Math.min(540 * (zoom - 1), Math.max(0, (sy - 70) * zoom - 270)),
        );
        c.scale(zoom, zoom);
      }
      c.drawImage(floor, 0, 0);

      const release = 1.32 + (6 / 16) * 0.76;
      const loose = players.find(
        (a) => a.id === (p.outcome === "steal" ? p.defender : p.rebound),
      );
      const target = players.find((a) => !a.offense && a.j === 0)!;
      const actors = players
        .map((a) => {
          let pose: Pose = a.offense ? "ready" : "guard";
          let x = a.track(t);
          const y =
            a.y +
            (a.cut
              ? (a.cut === "front" ? -1 : 1) * 64 * (1 - ease(t / a.stop))
              : 0);
          const { h, scale } = a;
          let cell = a.motion.step(pose, 0);
          const steps = Math.ceil(dt * 60);
          for (let n = 1; n <= steps; n++) {
            const time = t - dt + ((n - 0.5) * dt) / steps;
            if (a.cut && time < a.stop - 0.2) pose = a.cut;
            else if (a.primary) {
              pose =
                time < a.stop - 0.24
                  ? "side"
                  : shot && time >= 0.94 && time < 1.32
                    ? "load"
                    : "ready";
            } else if (a.id === p.helper && time < 0.44) pose = "guard";
            else if (a === loose && time > 2.65) pose = "ready";
            else if (!a.offense && a.j === 0 && time < 1.02) pose = "ready";
            else if (a.offense && time > 1.5 && a.j === 3) pose = "guard";
            cell = a.motion.step(pose, dt / steps);
          }
          let lift = 0,
            stride: number | null = null;
          if (a.plan && cell.row === 1 && t < 1) {
            const row = p.distance === 2 ? 12 : 1;
            const step = plant(
              a.plan,
              t * 60,
              x / scale,
              0,
              1,
              0,
              1,
              (h * a.player.build) / height / scale,
              row,
              feet,
              anchors,
            );
            cell = { row, frame: step.frame };
            stride = step.index;
            x += step.shift * scale;
            lift = step.lift * scale;
          }
          if (a.cut && (cell.row === 2 || cell.row === 3)) {
            const distance = Math.abs(a.y - y);
            const cycle = (64 - distance) / 64 + a.player.phase;
            cell = {
              row: a.player.tempo > 1 ? cell.row + 11 : cell.row,
              frame: Math.floor((cycle % 1) * 15),
            };
          }
          if (a.primary && shot && t >= release - 0.21)
            lift = arc(t - release + 0.21, 0.42) * scale;
          else if (a === target && shot)
            lift =
              arc(t - release + 0.12, p.outcome === "block" ? 0.6 : 0.43) *
              scale;
          else if (a === loose && p.outcome === "miss")
            lift = arc(t - 2.66, 0.49) * scale;
          return { ...a, x, y, lift, cell, stride };
        })
        .sort((a, b) => a.y - b.y);
      for (const a of actors) {
        oval(c, a.x, a.y, 31, 7, "#29180050");
        if (a.primary) oval(c, a.x, a.y, 39, 10, "#c4ff63", 4);
      }
      let filmedBall = false;
      for (const {
        x,
        y,
        h,
        side,
        offense,
        cell,
        id,
        primary,
        lift,
        stride,
        player,
      } of actors) {
        c.save();
        c.translate(x, y - lift);
        const line = runRows.indexOf(cell.row);

        const season = strips.get(id);
        const clip =
          season &&
          (() => {
            const graph = player.graph;
            if (primary) {
              if (t >= 2.58 && (p.outcome === "two" || p.outcome === "three"))
                return take(
                  graph,
                  celebrate(player.phase, p.seconds + p.period),
                  (t - 2.58) / 1.56,
                );
              if (shot && t >= 1.03 && t < 2.19)
                return take(
                  graph,
                  "action",
                  releaseProgress(id, shotProgress(t, release)),
                );
              if (!shot && t >= 1 && t < 2.15)
                return take(
                  graph,
                  p.angle > 0 ? "right" : "cut",
                  (t - 1) / 1.15,
                );
              if (t < 1.03)
                return take(
                  graph,
                  p.helper ? "reach" : p.distance === 2 ? "cross" : "carry",
                  t / 1.03,
                );
              if (!shot && t >= 2.15)
                return take(graph, "recover", (t - 2.15) / 1.4);
            }
            if (id === p.helper && t < 0.6)
              return take(graph, "brace", t / 0.6);
            if (id === p.defender) {
              if (shot && t > 1.23 && t < 2.27)
                return take(graph, "rise", (t - 1.23) / 1.04);
              if (!shot && t < 1.9)
                return take(
                  graph,
                  p.outcome === "steal" ? "contact" : "shuffle",
                  t / 1.9,
                );
            }
            if (id === p.rebound && t > 2.45)
              return take(
                graph,
                p.outcome === "block" ? "low" : "reach",
                (t - 2.45) / 1.15,
              );
            if (cell.row === 0) return take(graph, "ready", cell.frame / 15);
            if (cell.row === 4)
              return take(graph, "brace", 0.28 + cell.frame / 42);
            if (cell.row === 8) return take(graph, "back", cell.frame / 28);
            return null;
          })();
        const showFilm = !!clip;
        const sheet = !clip && line >= 0 ? personal.get(id) : undefined;
        if (showFilm) {
          if (
            inFilm(id, clip) &&
            ((primary && (!shot || t < release)) ||
              (id === p.defender && p.outcome === "steal" && t > 1) ||
              (id === p.rebound && t > 2.6))
          )
            filmedBall = true;
          if (clip.row === 6 || clip.row === 8) c.translate(0, lift);
          const scale = takeScale(id, clip.row);
          c.scale(scale, scale);
        }
        c.scale(offense || sheet ? 1 : -1, 1);
        const w = ((h * width) / height) * player.build;
        const sw = sheet ? 108 : showFilm ? filmWidth : width,
          sh = sheet ? 126 : showFilm ? filmHeight : height;
        if (!clip && stride !== null)
          c.drawImage(
            strides[side],
            (stride % 16) * 144,
            Math.floor(stride / 16) * 168,
            144,
            168,
            -w / 2,
            -h + 2,
            w,
            h,
          );
        else
          c.drawImage(
            sheet ?? (showFilm ? season!(clip!.row, !offense) : kits[side]),
            (showFilm ? clip!.frame : cell.frame) * sw,
            (sheet ? line : clip ? 0 : cell.row) * sh,
            sw,
            sh,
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
      if (filmedBall) {
        c.restore();
        return;
      }
      const hero = actors.find((a) => a.primary)!;
      const cell = hero.cell;
      const ownShot = strips.has(p.shooter) && shot && t >= 1.03 && t < release;
      if (
        shot &&
        t < release &&
        !ownShot &&
        ((cell.row === 9 && cell.frame >= 2) ||
          (cell.row === 10 && cell.frame < 6))
      ) {
        c.restore();
        return;
      }
      const hand = hero.h * 0.51;
      const period = 0.49;
      let x = hero.x + hero.h * 0.18,
        y =
          sy -
          hand +
          bounce(t / period, period, (hand - 10) / hero.scale) * (hand - 10);
      const passer = actors.find((a) => a.id === p.helper);
      const rebound = actors.find((a) => a.id === loose?.id);
      if (ownShot) {
        const gather = ease((t - 1.03) / (release - 1.03));
        x = mix(x, sx + 22, gather);
        y = mix(sy - hand, sy - hero.h * 1.12, gather);
      } else if (!passer && p.distance === 2 && t < 1) {
        x -= hero.h * 0.36 * Math.sin(Math.PI * t) ** 2;
      }
      if (passer && t < 0.49) {
        const u = t / 0.49;
        x = mix(passer.x + 18, x, u);
        y =
          mix(passer.y - passer.h * 0.61, sy - hand, u) -
          arc(t, 0.49) * hero.scale;
      } else if (shot && t >= release) {
        const block = p.outcome === "block";
        const defender = actors.find((a) => a.id === target.id)!;
        const duration = block ? 0.23 : p.distance === 3 ? 0.96 : 0.82;
        const flight = t - release;
        const u = clamp(flight / duration);
        const tx = block ? defender.x - 15 : p.outcome === "miss" ? 741 : 764;
        const ty = block
          ? target.y - target.h * 0.88 - arc(0.35, 0.6) * target.scale
          : 190;
        x = mix(sx + 22, tx, u);
        y = mix(sy - hero.h * 1.12, ty, u) - arc(flight, duration) * hero.scale;
        if (u === 1) {
          const elapsed = flight - duration;
          if (rebound) {
            const time = block ? 0.66 : 0.48;
            const v = clamp(elapsed / time);
            x = mix(tx, rebound.x - 18, v);
            y =
              mix(ty, rebound.y - rebound.h * 0.62 - rebound.lift, v) -
              arc(elapsed, time) * rebound.scale;
          } else {
            // Continue down through the net, then rebound off the floor.
            const velocity =
              (190 - sy + hero.h * 1.12) / duration +
              4.905 * duration * hero.scale;
            const fall =
              (Math.sqrt(velocity ** 2 + 2 * 9.81 * hero.scale * 137) -
                velocity) /
              (9.81 * hero.scale);
            y =
              elapsed < fall
                ? 190 + velocity * elapsed + 4.905 * hero.scale * elapsed ** 2
                : 327 - arc(elapsed - fall, 0.73) * hero.scale;
          }
        }
      } else if (!shot && t > 1) {
        const u = clamp((t - 1) / 0.8);
        x = mix(sx + 26, rebound ? rebound.x - 20 : 951, u);
        y =
          mix(sy - hand, rebound ? rebound.y - rebound.h * 0.62 : 502, u) +
          bounce(u, 0.8, 1) * 0.56 * hand;
      }
      oval(c, x, y, 11, 11, "#56200e");
      oval(c, x, y, 9, 9, "#ee742d");
      oval(c, x, y, 4, 9, "#762708", 1.6);
      c.restore();
    };
  };
}
