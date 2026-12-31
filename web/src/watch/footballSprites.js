import * as T from "three";
import { ANIM } from "./body.js";
import { Motion, kitAtlas, columns, rows } from "./teamGraph.ts";

export function footballKits(image, kits, previous) {
  previous?.forEach((texture) => texture.dispose());
  return new Map(
    kits.map((kit) => {
      const texture = new T.CanvasTexture(kitAtlas(image, kit.shirt));
      texture.colorSpace = T.SRGBColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = T.LinearFilter;
      return [kit, texture];
    }),
  );
}

export class FootballActor {
  constructor(scene, graph) {
    this.graph = graph;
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
    this.seed = ((player.seed >>> 0) % 97) / 97;
    this.card.material.map = textures.get(kit);
    this.card.material.needsUpdate = true;
    this.root.scale.setScalar((player.big ? 1.08 : 0.96) + this.seed * 0.06);
    this.afresh();
  }
  afresh() {
    this.motion = null;
    this.sign = 1;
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
    else if (a === ANIM.PASS || a === ANIM.THROW || a === ANIM.SPIKE)
      pose = st.at < 0.36 ? "load" : "ready";
    else if ([ANIM.CATCH, ANIM.BLOCK, ANIM.GUARD, ANIM.JOY].includes(a))
      pose = "guard";
    else if (st.speed > 1.1)
      pose = Math.abs(ahead) < 0.74 ? "side" : ahead > 0 ? "front" : "back";
    this.motion ??= new Motion(this.graph, pose, this.seed);
    const { row, frame } = this.motion.step(
      pose,
      dt,
      Math.min(1.5, st.speed / 6),
    );
    this.holding =
      st.has && ((row === 9 && frame >= 6) || (row === 10 && frame < 5));
    const uv = this.card.geometry.attributes.uv;
    for (let i = 0; i < 4; i++) {
      const right = (i % 2 === 1) === this.sign > 0;
      uv.setXY(
        i,
        (frame + (right ? 0.995 : 0.005)) / columns,
        1 - (row + (i < 2 ? 0.005 : 0.995)) / rows,
      );
    }
    uv.needsUpdate = true;
  }
}
