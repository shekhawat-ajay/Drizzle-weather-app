# Phase 0 Audit: Accuracy, Performance, Licensing

Date: 2026-12-31
Commit audited: `307f969`
Scope: findings only. No application code was changed in Phase 0.
Companion docs: `PRODUCT.md`, `DESIGN.md`, `CREDITS.md`, `DECISIONS.md`.

---

## 1. Baseline gate

| Check | Command | Result |
|---|---|---|
| Type-check | `npm run typecheck` | Pass |
| Unit tests | `npm test` | Pass: 9 files, 70 tests |
| Lint | `npm run lint` | 0 errors, 3 warnings (`react-refresh/only-export-components` in FavoritesContext, ThemeContext, UnitsContext) |
| Production build | `npm run build` | Pass with 2 warnings: chunk over 500 kB (`recharts`), circular chunk `leaflet -> react-vendor -> leaflet` |

CI (`.github/workflows/ci.yml`) runs lint, typecheck, test, and build on push and PR. No license or asset-provenance check exists yet.

---

## 2. Accuracy audit

Reference frame: catalog star/DSO/constellation coordinates are J2000 (confirmed by `stardroid-v2/source-data/README.md` and the Polaris fixture in `skyMath.test.ts`).

### Findings, ordered by user impact

| # | Finding | Evidence | Impact | Phase 1 action |
|---|---|---|---|---|
| A1 | **No precession on map positions.** Stars, DSOs, constellation figures, labels, ecliptic, and info-card alt/az are projected from raw J2000 coordinates. `precessRaDec` exists and is only used by `riseSetForRaDec`. | `SkyMapView.tsx:748-794`, `immersive/SkyImmersiveView.tsx:450-598`, `objectDetails.ts:249`, `skyMath.ts:70,170` | At 2026-12-01 the offset versus precessed positions is **mean 0.29 deg, max 0.38 deg** across all 5,998 stars (about 0.7 Moon diameters). Objects near the horizon can cross the horizon at the wrong time. Rise/set already precesses, so the card internally disagrees with the map. | Precess catalog positions once per time/location update with one shared `Rotation_EQJ_EQD` matrix, including ecliptic sample and labels. Update info-card alt/az to the same path. |
| A2 | **Time labels use the device timezone, not the selected location's timezone.** | `SkyControls.tsx:49-56`, `objectDetails.ts:104-116` | Viewing Tokyo from India shows the device's clock and rise/set times while the sky is computed for Tokyo. Wrong observing times and date rollover. | Pass the location timezone into the sky map controls, info-card rise/set, and time-travel labels. Add tests for cross-timezone, half-hour offset, and DST boundary. |
| A3 | **Refraction is inconsistent between solar-system bodies and stars/DSOs.** `Equator` + `Horizon(..., "normal")` applies refraction to Sun/Moon/planets; stars use geometric altitude. | `utils/astronomy.ts:165-166,310-311,443-444`; `skyMath.ts:35-58` | Up to ~0.57 deg mismatch at the horizon between a planet and a star at the same geometric altitude. A body can read above the horizon while map stars at the same altitude are below it. | Pick one policy (refraction for all near-horizon objects, or none and label geometric altitude), use the same horizon threshold for dimming and "above horizon". |
| A4 | **Elevation does not lower the horizon.** `elevationM` feeds topocentric parallax only; the horizon ring is at geometric 0 deg. | `SkyMapPage.tsx:94-131`, `astronomy.ts` `Observer(lat, lon, elevM)` | At 1,000 m the true horizon dip is ~1.0 deg; objects in that band are drawn dimmed as below-horizon although visible. | Apply horizon dip from observer elevation to the horizon layer, below-horizon dimming, and rise/set thresholds, or state sea-level horizon in the help copy. |
| A5 | **Ecliptic uses fixed J2000 obliquity and un-precessed points.** | `SkyMapView.tsx:785-797`, `SkyImmersiveView.tsx:515` | Same ~0.3 deg drift as A1; the ecliptic stops matching planet tracks over time. | Derive from astronomy-engine of-date coordinates or precess the sampled points with the shared matrix. |
| A6 | **Sidereal time is mean, linear.** No nutation/equation of equinoxes; UT1 approximated by UTC. | `skyMath.ts:25-28` | Under 0.01 deg. Acceptable; document as inside accuracy budget. | No change; record budget in `DECISIONS.md`. |
| A7 | **Solar-system positions are sound.** Topocentric `Equator(..., observer, true, true)` with aberration, then `Horizon` refraction. Moon phase terminator is procedural. | `astronomy.ts:156-168,303-313,420-461`; `phase.ts` | Good baseline. No known large error. | Keep; add golden tests against published almanac values. |
| A8 | **Fixed pixel radii, no true angular size.** Sun/Moon/planets use constant radii. | `SkyMapView.tsx:412-455,484-496`, `SkyImmersiveView.tsx` | Eclipses/occultations are qualitative only. | Phase 1: angular diameter with legibility floor; Phase 2: Saturn rings / Jupiter moons. |
| A9 | **Two rise/set paths.** Info card uses `DefineStar` + `SearchRiseSet`; `riseSetForRaDec` is a separate hand-rolled solver. | `objectDetails.ts:288-300`; `skyMath.ts:162-203` | Risk of drift between card values and map behavior; 70 tests include only basic solver cases. | Consolidate or cross-check both against each other in tests; cover polar cases and high declinations. |
| A10 | **Polar behavior untested.** Fallbacks exist for missing rise/set, but no unit tests cover polar day/night, poles, or ±90 deg latitude. | `astronomy.ts:331-333`, `skyMath.test.ts` | Regressions possible at high latitudes. | Add polar tests for Sun, Moon, and fixed stars. |
| A11 | **Occultation draw order is distance-consistent today** (stars, DSO, planets, Sun, Moon, showers). | `SkyMapView.tsx:321-552` | Fine for current bodies. Will need distance sorting when moons and dwarf planets are added. | Revisit when expanding bodies. |
| A12 | **Catalog already holds richer bodies than the map uses.** `objects.json` has 36 entries: moons (e.g. `moon/ariel`, `moon/titania`) and a dwarf planet, plus `seeAlso` links, but the map only uses Sun, Moon, 7 planets, and showers. | `public/data/skymap/objects.json`, `SkyMapPage.tsx:160-181`, `useSkyCatalog.ts:42-66` | Free Phase 2 content waiting; also a licensing note (see §4). | Phase 2: add moons/dwarf planet to registry, cards, and search. |

### What is already correct

- Moon and Sun topocentric positions, aberration, and standard refraction come from `astronomy-engine`.
- Moon terminator math (`phase.ts`) is procedural, with lit limb oriented toward the Sun by screen-space angle.
- Rise/set evaluation for fixed objects goes through astronomy-engine with J2000 coordinates, so it precesses.
- Time travel is absolute-time based (UTC internally); device clock ticks do not drift the simulated instant.
- Catalog load is tiered: bright stars first, full catalog streamed after.

---

## 3. Performance baseline

Measured locally on 2026-12-31 with Node 26 / Vite 6.4.6. Real-device frame timings still need a browser harness (Phase 1 deliverable).

### Bundle (production build, raw / gzip)

| Asset | Raw | Gzip |
|---|---|---|
| All `dist/assets` (all routes, all chunks) | 1,767.7 kB | 544.0 kB |
| `react-vendor` | 237.5 kB | 76.8 kB |
| `index` (app shell) | 165.2 kB | 51.3 kB |
| `recharts` (lazy chart chunk) | 516.8 kB | 143.7 kB |
| `leaflet` | 155.8 kB | 48.7 kB |
| `SkyMapPage` | 71.3 kB | 23.7 kB |
| `astronomy` (shared astronomy-engine chunk) | 68.0 kB | 28.9 kB |
| `utils` (SWR + axios) | 70.1 kB | 27.1 kB |
| `astronomy.worker` | 81.8 kB | not reported |
| CSS (`index`) | 174.1 kB | 32.4 kB |

Notes:
- `recharts` exceeds the 500 kB warning limit. It is route-split but still the single largest chunk.
- Build reports a circular chunk: `leaflet -> react-vendor -> leaflet`. Worth cleaning in the Vite manualChunks config later.
- Routes are code-split through `PAGE_LOADERS` in `src/App.tsx`.

### Sky catalog payload (`public/data/skymap`)

| File | Records | Raw | Gzip |
|---|---|---|---|
| `stars.bright.json` (mag ≤ 4.0) | 519 | 73.6 kB | 18.4 kB |
| `stars.full.json` | 5,998 | 613.2 kB | 133.4 kB |
| `dso.json` | 137 | 25.0 kB | 5.3 kB |
| `constellations.json` | 89 figures | 29.3 kB | 9.3 kB |
| `objects.json` (showers + bodies) | 36 | 4.6 kB | 1.0 kB |
| `types.json` | 1 file | 1.6 kB | 0.4 kB |

Load sequence: first paint request fetches bright + DSO + constellations + objects = 132.5 kB raw / 34.1 kB gzip; `stars.full.json` streams afterward (613.2 kB raw / 133.4 kB gzip). Total full catalog is 746.7 kB raw / 167.5 kB gzip.

### Compute (Node desktop microbenchmark, indicative only)

- Current projection for 5,998 stars (`raDecToAltAz` math, no precession): **2.08 ms**
- Precession via `astronomy-engine` `Vector`/`RotateVector` per star: **4.61 ms** (+2.5 ms)
- Precession with one shared rotation matrix applied directly: **3.08 ms** (+1.0 ms)

Recommendation: compute the `Rotation_EQJ_EQD` matrix once per time/location update and apply it in the `useMemo` that already converts catalog points. Drag rendering reuses precomputed alt/az, so it does not pay this cost per pointer move. Budget: keep full-catalog time-update under 5 ms on desktop and under 20 ms on mid-range mobile.

### Assets and offline

- Moon phase photos in `public/moon-*.webp`: 7 files, **1.83 MB total** (largest `moon-waning-gibbous.webp` at 326 kB). These are full-resolution files with no responsive variants.
- Self-hosted fonts: DM Sans 62.7 kB, Outfit 32.3 kB, JetBrains Mono 40.4 kB; OFL texts bundled.
- Weather/Meteocons SVGs are small (sub-1 kB to ~8 kB each).
- **No PWA manifest and no service worker** exist. Catalog and last weather data are not available offline; SWR caches are memory-only. This matches the Phase 5 roadmap item.

### Performance follow-ups for later phases

1. Add a Playwright mobile perf script (390 px, CPU throttle, 4x) that records frame p95 during drag and time-play, route load time, and catalog transfer.
2. Re-run after Phase 1 precession work and after Phase 2 map changes.
3. Consider AVIF/WebP responsive sizes for the moon photos and other large imagery when rich info-card imagery lands.
4. Fix `manualChunks` circularity and consider splitting `recharts` internals.

---

## 4. Licensing and provenance audit

Project license: MIT (`LICENSE`). Dates: 2025, Ajay Shekhawat.

### Reference projects (read-only inspiration)

| Project | License | Rule |
|---|---|---|
| Stellarium | GPL-2.0-or-later | Do not copy source, data assets, sky-culture art, scripts, or text into this repo. Ideas, algorithms from papers, and public standards are fine. |
| Stardroid v1 | Apache-2.0 | Attribution required if any code is reused; none is currently reused. |
| Stardroid v2 (`stardroid-v2/`) | GPL-3.0 | Do not copy code, info-card prose, translations, or artwork. Ideas and interfaces only. |

Our source tree only mentions "Sky Map" in comments (`skyMath.ts:1-4`, `immersive/geometry.ts:3`) to state independent implementation; no Stellarium code or references exist in `src/`.

### Our sky catalog data

`CREDITS.md` and `scripts/convert-skymap.py` document the current provenance:

- Star positions/magnitudes, DSO catalog, constellation figures: factual catalog data (Hipparcos/Yale BSC lineage), stated as public domain.
- Star proper names: IAU WGSN Catalog of Star Names, CC BY 4.0 (attribution required; credited in `CREDITS.md`).
- Bayer/Flamsteed designations: Yale Bright Star Catalogue, 5th ed., public domain.
- Info-card text and translations from Sky Map: GPLv3, not vendored. Verified: generated JSON contains names, designations, positions, sizes, types, and relationship IDs only, no prose descriptions.
- **Risk to track:** source CSVs are read from the GPLv3 `stardroid-v2/source-data/` tree. That repo's own README states the scientific data is factual/public-domain, but the safest long-term path is to regenerate the catalog for Phases 2/4 from primary sources (Hipparcos/HYG/VizieR, IAU WGSN, Yale BSC) rather than from a GPL repository. `objects.json` entries include `seeAlso` link IDs (e.g. `moon/ariel -> planet/uranus`); this is factual relationship metadata, but it should be re-derived if the catalog pipeline moves to primary sources.
- **Gap found:** the 7 `public/moon-*.webp` phase photos (1.83 MB) are **not credited in `CREDITS.md`** and their source/license is undocumented. Action: document source and license in `CREDITS.md` or replace them with NASA public-domain imagery / procedural rendering.

### Runtime APIs and tiles

| Source | Terms to honour | Notes |
|---|---|---|
| Open-Meteo (forecast, air quality, geocoding) | Attribution required; free API is for non-commercial use, confirm commercial terms before monetizing | Credited in `CREDITS.md` |
| wheretheiss.at | Open API; check terms for rate limits/attribution | Credited |
| CelesTrak | Public orbital data; follow usage policy, do not overload | Credited |
| OpenStreetMap | ODbL attribution, tile usage policy | Street layer |
| Esri World Imagery | Esri terms, attribution, no caching/reuse outside terms | Satellite layer |
| OpenTopoMap | CC BY-SA 3.0 attribution | Terrain layer |
| CARTO | Attribution, usage limits | Dark layer |
| lightpollutionmap.info | Outbound link only | Verify before embedding tiles |

Map attribution must remain visible in every Leaflet layer. Any new layer needs its attribution string in the map component and `CREDITS.md`.

### Assets

| Asset | License status |
|---|---|
| Meteocons weather icons (`public/*.svg`) | MIT, credited |
| Lucide UI icons | ISC, credited |
| Fonts: DM Sans, Outfit, JetBrains Mono + OFL texts | SIL OFL 1.1, self-hosted, texts in `public/fonts/` |
| Wikimedia ISS SVG marker | License not stated per-file in `CREDITS.md`; verify the Commons file page and record license/author |
| Moon phase photos | **Undocumented**, see above |

### Direct npm dependencies

| Package | Version | License |
|---|---|---|
| astronomy-engine | 2.1.19 | MIT |
| satellite.js | 4.1.4 | MIT |
| leaflet | 1.9.4 | BSD-2-Clause |
| react-leaflet | 5.0.0 | **Hippocratic-2.1** (not OSI-approved; ethical-use conditions) |
| recharts | 3.7.0 | MIT |
| swr | 2.3.2 | MIT |
| axios | 1.21.1 | MIT |
| zod | 4.6.7 | MIT |
| lucide-react | 0.477.0 | ISC |
| tailwindcss | 4.1.8 | MIT |
| daisyui | 5.0.0-beta.8 | MIT |
| react / react-dom | 19.0.0 | MIT |
| react-router | 7.x | MIT |
| clsx, tailwind-merge | pinned in package.json | MIT |

Flag: `react-leaflet` carries the Hippocratic License 2.1. It is used as a runtime dependency, not vendored source, but it is not OSI-approved and has ethical-use conditions. Record the decision (keep vs replace with direct Leaflet bindings) in `DECISIONS.md` before any commercial licensing change.

### License guardrails recommended (Phase 0 outputs)

1. Keep `CREDITS.md` as the single attribution registry; add moon photos and ISS SVG entries with source URLs and licenses.
2. Add a PR checklist item: new dependency, data file, image, or font must have a license entry and compatible terms.
3. Do not copy from GPL reference repos; when borrowing an algorithm, write it from the cited paper/standard and note the source in a comment.
4. Make catalog provenance explicit: either keep the documented factual-data claim with attribution or move generation to primary sources in Phase 2.
5. Verify attribution and usage limits for map tiles and weather/AQI APIs before any monetization.

---

## 5. Phase 1 entry backlog

Ordered by priority. Each item should land with tests and a before/after note.

1. **Precession for map and ecliptic** (A1, A5): shared matrix, labels included, info-card alt/az aligned; golden tests against an independent source. Acceptance: star alt/az matches precessed reference within 0.05 deg; full-catalog projection still under 5 ms desktop in the microbenchmark.
2. **Location-timezone formatting** (A2): controls, rise/set, time-travel labels; tests for cross-timezone, half-hour offsets, DST.
3. **Horizon physics policy** (A3, A4): consistent refraction and elevation dip or documented geometric horizon; test at horizon and at elevation.
4. **Golden ephemeris tests** (A7, A9, A10): Sun/Moon/planet positions, rise/set, twilight, phase, eclipses, polar cases; cross-check `riseSetForRaDec` against astronomy-engine.
5. **True angular size with legibility floor** (A8): Sun, Moon, planets; keep tap targets; include scaling test at minimum zoom.
6. **Browser perf harness**: Playwright script recording frame p95, load timings, transfer sizes at 390 px; record baseline in `docs/PHASE0-AUDIT.md` addendum.
7. **License guardrails**: update `CREDITS.md` for moon photos and ISS SVG; add dependency/asset checklist; confirm tile/API terms.

---

## 6. Open questions for Phase 1 kickoff

- Should the map show apparent (refracted) or geometric altitude? Recommendation: apparent for both stars and bodies, consistent horizon threshold.
- Should the horizon reflect observer elevation dip by default, or be a user setting? Recommendation: apply dip from the location's elevation and show it in the help copy.
- Do we regenerate the catalog from primary sources now or keep the current documented source and migrate in Phase 2? Recommendation: keep now, migrate in Phase 2 before adding new catalogs.
- Keep `react-leaflet` with its license, or replace with direct Leaflet bindings? Recommendation: keep for now, record decision, revisit before licensing changes.

---

## 7. Phase 1 resolution addendum (2027-01-01)

All Phase 1 backlog items landed; implementation evidence is in `docs/PHASE1-REPORT.md`. Resolutions:

- **A1/A5 precession**: after the shared `Rotation_EQJ_EQD` frame, full-catalog error versus astronomy-engine over 5,998 stars at 2026-12-01 is mean 0.0048°, max 0.0077° (baseline 0.29° / 0.38°).
- **A2 timezone**: sky controls, time travel, and info-card rise/set use the selected location's IANA timezone; tests cover half-hour/45-minute zones and DST.
- **A3/A4 horizon**: D4 accepted; all objects use apparent altitude and the elevation-dipped horizon.
- **A7/A9/A10 tests**: 12 test files / 121 tests, including golden ephemeris, polar, and rise/set cross-checks.
- **A8 angular size**: true angular diameter with a pixel legibility floor; shown in map and info cards.
- **Perf harness**: `npm run perf:skymap`; Phase 1 baseline and hot spots recorded in the report.
- **Assets/licensing**: 8 moon images replaced with 640×640 NASA SVS public-domain frames (1.83 MiB -> 211 KiB); ISS SVG confirmed public domain; `docs/LICENSE-CHECKLIST.md` and `npm run check:licenses` added to CI; D8 accepted for `react-leaflet`.
- **Audit correction**: `public/moon-*.webp` was 8 files totaling 1.83 MiB, not 7 files; the original audit's "7" was a counting error. The moon fallback SVGs are Meteocons icons, not project-authored.
