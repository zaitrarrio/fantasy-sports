// Offline LTX Graph renderer. The game only reads approved MP4 assets.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { athletes, clubs } from "../web/src/lib/registry.ts";
const actions = {
  throw:
    "The quarterback plants his back foot, rotates his shoulders and releases one tight spiral downfield.",
  run: "The ball carrier tucks a brown oval football securely under his arm and accelerates past the camera.",
  three:
    "The guard takes a smooth three point jump shot, releases one orange basketball and holds his follow-through. The hoop is outside the frame.",
  two: "A forward drives into the lane and lifts one orange basketball off his fingertips for a layup. Cut before the result.",
};
const work = resolve(process.env.FILM_WORK ?? "sports-takes");
const root = fileURLToPath(new URL("../web/", import.meta.url));
const manifest = resolve(root, "src/lib/approved.json");
const jobs = [];
for (const a of athletes.filter((a) =>
  a.club && ["basketball", "gridiron"].includes(a.league),
)) {
  const club = clubs.find((c) => c.name === a.club);
  const hoops = a.league === "basketball";
  for (const act of hoops
    ? ["two", "three"]
    : a.position === "QB"
      ? ["throw"]
      : ["WR", "TE", "RB"].includes(a.position)
        ? ["run"]
        : []) {
    const kit = hoops
      ? "sleeveless basketball uniform on a polished hardwood court"
      : "padded American football uniform with helmet on a grass field";
    const prompt = `Realistic sports broadcast, one uninterrupted tracking shot under arena lights. One fictional adult male athlete, ${kit}, jersey color ${club.color}, white number ${a.number}. ${actions[act]} Natural athletic motion, full body in frame. No graphics, captions, branding or music.`;
    jobs.push({
      id: a.id,
      act,
      key: a.id + "-" + act,
      seed: 1101 + jobs.length,
      prompt,
    });
  }
}
function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { stdio: "inherit", ...options });
  if (result.status !== 0) throw result.error ?? Error(cmd + " failed");
  return result.stdout;
}
const [command = "plan", ...keys] = process.argv.slice(2);
if (
  !["plan", "render", "approve"].includes(command) ||
  keys.some((k) => !jobs.some((j) => j.key === k)) ||
  (command !== "plan" && !keys.length)
)
  throw Error(
    "Use plan [keys], render keys or approve keys, e.g. hoop-0-three",
  );
for (const job of jobs.filter((j) => !keys.length || keys.includes(j.key))) {
  const out = resolve(work, job.key + ".mp4");
  const args = [
    "ltx-graph",
    "--steps",
    "4",
    "--width",
    "384",
    "--height",
    "288",
    "--frames",
    "81",
    "--fps",
    "16",
    "--seed",
    String(job.seed),
    "--prompt",
    job.prompt,
    "--out",
    out,
  ];
  if (command === "plan") {
    console.log(JSON.stringify({ key: job.key, args }));
    continue;
  }
  if (command === "render") {
    const runner = resolve(
      process.env.FVD_OTS ?? "fastvideo-ots",
      "scripts/run.sh",
    );
    if (!existsSync(runner))
      throw Error("Set FVD_OTS to your configured fastvideo-ots checkout");
    if (existsSync(out)) throw Error("Take already exists: " + out);
    mkdirSync(work, { recursive: true });
    run("bash", [runner, ...args], {
      env: { ...process.env, OTS_ACTION: "generate" },
    });
  }
  const info = JSON.parse(
    run(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-count_frames",
        "-show_entries",
        "stream=width,height,nb_read_frames,avg_frame_rate",
        "-of",
        "json",
        out,
      ],
      { stdio: "pipe", encoding: "utf8" },
    ),
  ).streams[0];
  if (
    info?.width !== 384 ||
    info.height !== 288 ||
    Number(info.nb_read_frames) !== 81 ||
    info.avg_frame_rate !== "16/1"
  )
    throw Error("Unexpected LTX Graph output geometry");
  if (command === "approve") {
    const dest = resolve(root, "public/films", job.key + ".mp4");
    run("ffmpeg", [
      "-n",
      "-loglevel",
      "error",
      "-i",
      out,
      "-an",
      "-map_metadata",
      "-1",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      dest,
    ]);
    const data = JSON.parse(readFileSync(manifest, "utf8"));
    data[job.id] ??= {};
    data[job.id][job.act] = { secs: 81 / 16, know: 0, y: 50 };
    writeFileSync(manifest, JSON.stringify(data, null, 2) + "\n");
  }
}
