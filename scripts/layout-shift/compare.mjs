import { mkdirSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

/**
 * Side-by-side before/after for the layout-shift report.
 * Before on the left, after on the right, one white gutter between them.
 *
 *   node scripts/layout-shift/compare.mjs
 *
 * Needs a full ffmpeg (hstack + libx264). Playwright's bundled build is a stub
 * with png/vp9 only, so it cannot compose the pair.
 */

const OUT = join("out", "layout-shift");
const BEFORE = join(OUT, "before", "raw");
const AFTER = join(OUT, "after", "raw");
const DEST = join(OUT, "compare");
mkdirSync(DEST, { recursive: true });

const probe = spawnSync("ffmpeg", ["-hide_banner", "-filters"], {
  encoding: "utf8",
});
if (probe.status !== 0 || !/\bhstack\b/.test(probe.stdout)) {
  throw new Error(
    "ffmpeg with the hstack filter is required (Playwright's bundled ffmpeg is not enough).",
  );
}

const files = readdirSync(BEFORE)
  .filter((f) => f.endsWith(".webm") && !f.startsWith("page@"))
  .sort();

for (const file of files) {
  const after = join(AFTER, file);
  if (!existsSync(after)) {
    console.log(`skip ${file} (no after recording)`);
    continue;
  }
  const target = join(DEST, file.replace(/\.webm$/, ".mp4"));
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      join(BEFORE, file),
      "-i",
      after,
      "-filter_complex",
      "[0:v]setpts=PTS-STARTPTS[l];[1:v]setpts=PTS-STARTPTS[r];" +
        "[l]pad=iw+24:ih:0:0:white[padded];" +
        "[padded][r]hstack=inputs=2,pad=ceil(iw/2)*2:ceil(ih/2)*2",
      "-c:v",
      "libx264",
      "-crf",
      "20",
      "-preset",
      "veryfast",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      target,
    ],
    { encoding: "utf8" },
  );
  console.log(
    result.status === 0
      ? `ok   ${file}`
      : `fail ${file}: ${result.stderr.split("\n")[0]}`,
  );
}
