// Import only a complete, reviewed batch. Run from the repository root.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import jobs from "./pi-shots.json" with { type: "json" };

const source = process.argv[2];
if (!source)
  throw Error(
    "Pass the directory containing the reviewed MP4s and checksums.txt",
  );
const hashes = new Map(
  readFileSync(join(source, "checksums.txt"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [hash, name] = line.trim().split(/\s+/);
      return [name, hash];
    }),
);
const manifestPath = "web/src/lib/approved.json";
const approved = JSON.parse(readFileSync(manifestPath, "utf8"));
const unique = new Set();
for (const { key } of jobs) {
  const match = /^((?:grid|hoop)-\d+)-(run|throw|two|three)$/.exec(key);
  if (!match) throw Error("Invalid key " + key);
  const [, id, act] = match;
  const file = key + ".mp4";
  const path = join(source, file);
  const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
  if (hash !== hashes.get(file) || unique.has(hash))
    throw Error("Duplicate or incorrect file " + file);
  unique.add(hash);
  const { streams } = JSON.parse(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-count_frames", "-show_streams", "-of", "json", path],
      { encoding: "utf8" },
    ),
  );
  const s = streams[0];
  if (
    streams.length !== 1 ||
    s.codec_name !== "h264" ||
    s.width !== 1024 ||
    s.height !== 576 ||
    s.avg_frame_rate !== "24/1" ||
    +s.nb_read_frames !== 124
  )
    throw Error("Unexpected video or audio stream in " + file);
  approved[id] ??= {};
  approved[id][act] = { secs: 124 / 24, know: 0, y: 50 };
}
for (const { key } of jobs) {
  const file = key + ".mp4";
  copyFileSync(join(source, file), join("web/public/films", file));
}
writeFileSync(manifestPath, JSON.stringify(approved, null, 2) + "\n");
console.log("Imported", unique.size, "π-H3 clips");
