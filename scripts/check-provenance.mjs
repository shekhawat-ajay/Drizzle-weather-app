// Lightweight provenance guard for CI.
// Checks direct dependency licenses against the accepted allowlist and makes
// sure required credit markers remain in CREDITS.md. No network access.

import { readFileSync } from "node:fs";

const ALLOWED_LICENSES = new Set([
  "MIT",
  "ISC",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "Apache-2.0",
  "0BSD",
]);

// Licenses accepted with a documented decision in DECISIONS.md.
const ACCEPTED_FLAGGED = {
  "Hippocratic-2.1": "D8 (react-leaflet; revisit before monetization/license change)",
};

const REQUIRED_CREDIT_MARKERS = [
  "Open-Meteo",
  "wheretheiss.at",
  "CelesTrak",
  "Meteocons",
  "Lucide",
  "International_Space_Station.svg",
  "public/moon-*.webp",
  "Moon Phase and Libration, 2026",
  "NASA Image and Video Library",
  "HYG Database v4.1",
  "OpenNGC",
  "d3-celestial",
  "JPL SSD Planetary Satellite Mean Elements",
  "International Meteor Organization",
  "astronomy-engine",
  "react-leaflet",
  "docs/LICENSE-CHECKLIST.md",
];

function normalizeLicense(pkg) {
  const raw = pkg.license ?? pkg.licenses;
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    return raw.map((entry) => (typeof entry === "string" ? entry : entry.type)).join(" OR ");
  }
  if (raw && typeof raw === "object" && "type" in raw) return String(raw.type);
  return "UNKNOWN";
}

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const names = [
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
].sort();

const failures = [];
const flagged = [];

for (const name of names) {
  let meta;
  try {
    meta = JSON.parse(readFileSync(`node_modules/${name}/package.json`, "utf8"));
  } catch {
    failures.push(`Cannot read license for ${name} (run npm ci first)`);
    continue;
  }
  const license = normalizeLicense(meta);
  if (ALLOWED_LICENSES.has(license)) continue;
  if (Object.prototype.hasOwnProperty.call(ACCEPTED_FLAGGED, license)) {
    flagged.push({ name, license, reason: ACCEPTED_FLAGGED[license] });
    continue;
  }
  failures.push(`${name}: unapproved license "${license}"`);
}

const credits = readFileSync("CREDITS.md", "utf8");
for (const marker of REQUIRED_CREDIT_MARKERS) {
  if (!credits.includes(marker)) {
    failures.push(`CREDITS.md is missing the required entry "${marker}"`);
  }
}

if (flagged.length > 0) {
  console.log("Accepted flagged licenses:");
  for (const item of flagged) console.log(`- ${item.name} (${item.license}): ${item.reason}`);
}

if (failures.length > 0) {
  console.error("Provenance check failed:");
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log(`Provenance check passed: ${names.length} direct dependencies, ${REQUIRED_CREDIT_MARKERS.length} credit markers.`);
