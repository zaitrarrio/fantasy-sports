import {
  take,
  inFilm,
  releaseProgress,
  runRows,
  celebrate,
  takeScale,
  stripReader,
  filmCols,
} from "./personal.ts";
import { athlete } from "./athlete.ts";
import { plant, passFrame, at } from "./kinematics.ts";
import * as T from "three";
import { ANIM } from "./body.js";
import { Motion, kitAtlas, columns, rows } from "./teamGraph.ts";

export function footballKits(image, kits, previous, images, steps) {
  previous?.forEach((texture) => texture.dispose());
  const textures = new Map(
    kits.map((kit) => {
      const texture = new T.CanvasTexture(kitAtlas(image, kit.shirt));
      texture.colorSpace = T.SRGBColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = T.LinearFilter;
      return [kit, texture];
    }),
  );
  textures.images = images;
  for (const kit of kits) {
    const map = new T.CanvasTexture(kitAtlas(steps, kit.shirt));
    map.colorSpace = T.SRGBColorSpace;
    map.minFilter = T.LinearFilter;
    map.generateMipmaps = false;
    textures.set(kit.shirt, map);
  }
  return textures;
}
function personal(textures, key, kit) {
  const image = textures.images.get(key);
  if (!image) return null;
  const tex = new T.CanvasTexture(kitAtlas(image, kit.shirt));
  tex.colorSpace = T.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = T.LinearFilter;
  textures.set(key, tex);
  return tex;
}
export class FootballActor {
  constructor(scene, { division, feet, anchors }) {
    this.division = division;
    this.feet = feet;
    this.anchors = anchors;
    this.root = new T.Group();
    scene.add(this.root);
    this.card = new T.Mesh(
      new T.PlaneGeometry(1.86, 2.17),
      new T.MeshBasicMaterial({
        alphaTest: 0.36,
        toneMapped: false,
        side: T.DoubleSide,
      }),
    );
    this.card.position.y = 1.055;
    const shade = new T.Mesh(
      new T.CircleGeometry(0.43, 18).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: 0x101621,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    );
    shade.position.y = 0.018;
    shade.scale.z = 0.55;
    this.root.add(this.card, shade);
  }
  dress(player, kit, textures) {
    this.id = player.id;
    this.player = athlete(player.id, this.division, player.seed);
    this.graph = this.player.graph;
    this.seed = this.player.phase;
    this.card.scale.x = this.player.build;
    this.team = textures.get(kit);
    this.steps = textures.get(kit.shirt);
    this.personal = personal(textures, player.id, kit);
    const key = player.id + "-season",
      image = textures.images.get(key);
    this.season = image && stripReader(image, kit.shirt);
    if (image) {
      this.strip = new T.CanvasTexture(this.season(0));
      this.strip.colorSpace = T.SRGBColorSpace;
      this.strip.minFilter = T.LinearFilter;
      this.strip.generateMipmaps = false;
      textures.set(key, this.strip);
    }
    this.card.material.map = this.team;
    this.card.material.needsUpdate = true;
    this.root.scale.setScalar(this.player.size);
    this.afresh();
  }
  afresh() {
    this.motion = null;
    this.sign = 1;
  }
  event(st, row, frame) {
    const play = (name, u) => take(this.graph, name, u);
    const { anim, at: t, plan, f } = st;
    switch (anim) {
      case ANIM.SPIKE:
      case ANIM.JOY: {
        const start = anim === ANIM.SPIKE ? 0.55 : 0;
        if (t < start) return play("low", t / 1.1);
        return play(
          celebrate(this.seed, (f / 60 - t) * 10),
          (t - start) / 1.94,
        );
      }
      case ANIM.TACKLE:
        return t < 1 ? play("contact", t) : play("recover", (t - 1) / 1.2);
      case ANIM.FALL:
        return play(
          "recover",
          t < 0.55
            ? (t / 0.55) * 0.52
            : 0.52 + (Math.max(0, t - 1.25) * 0.48) / 1.1,
        );
      case ANIM.CATCH:
        return play("reach", t / 0.87);
      case ANIM.PASS:
        return play("action", releaseProgress(this.id, t / 1.2));
      case ANIM.BLOCK:
        return play("brace", Math.min(0.52, t / 0.7));
      case ANIM.GUARD:
        if (st.speed < 1.1) return play("shuffle", (t % 1.7) / 1.7);
        break;
    }
    // Detect the strongest change of heading near a planted step, including on replay.
    if (plan && anim === ANIM.RUN && st.speed > 1.1) {
      if (this.path !== plan) {
        this.path = plan;
        this.cuts = [];
        for (let i = 12; i < plan.vx.length - 12; i++) {
          const x = plan.vx[i - 12],
            z = plan.vz[i - 12],
            u = plan.vx[i + 12],
            v = plan.vz[i + 12];
          if (Math.min(Math.hypot(x, z), Math.hypot(u, v)) < 1.55) continue;
          const angle = Math.atan2(x * v - z * u, x * u + z * v);
          if (Math.abs(angle) < 0.65) continue;
          const prev = this.cuts.at(-1);
          if (prev && i - prev.i < 36) {
            if (Math.abs(angle) > Math.abs(prev.angle))
              Object.assign(prev, { i, angle });
          } else this.cuts.push({ i, angle });
        }
      }
      const cut = this.cuts.find((c) => Math.abs(c.i - f) < 17);
      if (cut)
        return play(
          st.has && Math.abs(cut.angle) > 1.9
            ? "cross"
            : cut.angle > 0
              ? "right"
              : "cut",
          0.5 + (f - cut.i) / 34,
        );
    }
    if (row === 0) return play("ready", frame / 15);
    if (row >= 6 && row <= 8 && st.speed > 1)
      return play(
        st.has ? "carry" : row === 6 ? "drive" : row === 7 ? "burst" : "back",
        frame / 29,
      );
    return null;
  }
  pose(st, dt, look, cam) {
    const dx = cam.position.x - this.root.position.x,
      dz = cam.position.z - this.root.position.z;
    this.root.rotation.y = Math.atan2(dx, dz);
    const side = Math.cos(this.root.rotation.y + st.face);
    if (Math.abs(side) > 0.12) this.sign = Math.sign(side);
    const ahead = Math.sin(this.root.rotation.y + st.face);
    const a = st.anim;
    let pose = "ready";
    if (a === ANIM.FALL || a === ANIM.TACKLE) pose = "down";
    else if (a === ANIM.THROW || a === ANIM.SPIKE)
      pose = st.at < 0.36 ? "load" : "ready";
    else if (a === ANIM.PASS) pose = "ready";
    else if ([ANIM.CATCH, ANIM.BLOCK, ANIM.GUARD, ANIM.JOY].includes(a))
      pose = "guard";
    else if (st.speed > 1.1)
      pose = Math.abs(ahead) < 0.74 ? "side" : ahead > 0 ? "front" : "back";
    this.motion ??= new Motion(this.graph, pose, this.seed);
    let { row, frame } = this.motion.step(
      pose,
      dt,
      Math.min(1.5, st.speed / 6),
    );
    const women = this.division === "women";
    if (a === ANIM.PASS) ({ row, frame } = passFrame(st.at, women));
    this.holding =
      !!st.has &&
      ((row === 9 && frame >= (women ? 4 : 3)) ||
        (row === 10 && frame < (women ? 4 : 6)));
    this.card.position.set(0, 1.055, 0);
    this.card.rotation.z = 0;
    let stride = null;
    if (st.plan && row >= 1 && row <= 3) {
      const { build, size, sprint } = this.player;
      if (st.speed > sprint) row += 11;
      const rx = Math.cos(this.root.rotation.y),
        rz = -Math.sin(this.root.rotation.y);
      const step = plant(
        st.plan,
        st.f,
        this.root.position.x,
        this.root.position.z,
        rx,
        rz,
        this.sign,
        (1.86 * size * build) / 192,
        row,
        this.feet,
        this.anchors,
      );
      frame = step.frame;
      stride = step.index;
      const acceleration =
        at(st.plan.ax, st.f) * rx + at(st.plan.az, st.f) * rz;
      const lean = Math.max(-0.115, Math.min(0.115, acceleration * 0.011));
      this.card.rotation.z = -lean;
      this.card.position.x = step.shift / size + Math.sin(lean) * 1.055;
      this.card.position.y =
        1.055 * Math.cos(lean) +
        step.lift / size +
        ((step.anchor * this.sign * 1.86 * build) / 192) * Math.sin(lean);
    }
    let sheet = this.team,
      ncols = columns,
      nrows = rows,
      flip = this.sign;
    const line = runRows.indexOf(row);
    // Sample event takes by simulation time so the catch and release survive cuts.
    const special = this.season && this.event(st, row, frame);
    this.card.scale.set(this.player.build, 1, 1);
    if (special) {
      const image = this.season(special.row, flip < 0);
      if (this.strip.image !== image) {
        this.strip.image = image;
        this.strip.needsUpdate = true;
      }
      sheet = this.strip;
      row = 0;
      frame = special.frame;
      ncols = filmCols;
      nrows = 1;
      this.holding =
        inFilm(this.id, special) &&
        (st.has || a === ANIM.CATCH || (a === ANIM.SPIKE && st.at < 0.55));
      const scale = takeScale(this.id, special.row);
      this.card.scale.set(this.player.build * scale, scale, 1);
      this.card.rotation.z = 0;
      this.card.position.set(0, 1.055 * scale, 0);
    } else if (stride !== null) {
      sheet = this.steps;
      frame = stride % 16;
      row = Math.floor(stride / 16);
      nrows = 8;
    } else if (this.personal && line >= 0) {
      sheet = this.personal;
      row = line;
      nrows = 4;
      flip = 1;
    }
    this.card.material.map = sheet;
    const uv = this.card.geometry.attributes.uv;
    for (let i = 0; i < 4; i++) {
      const right = (i % 2 === 1) === flip > 0;
      uv.setXY(
        i,
        (frame + (right ? 0.995 : 0.005)) / ncols,
        1 - (row + (i < 2 ? 0.005 : 0.995)) / nrows,
      );
    }
    uv.needsUpdate = true;
  }
}
