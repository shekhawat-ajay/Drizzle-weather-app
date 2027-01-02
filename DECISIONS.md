# Decisions and Feature Status

Running log of product and technical decisions for Drizzle, plus the single source of truth for what is built, proposed, and not built. Format follows the same idea as Stardroid's decision log: each entry has an ID, a status, and the reasoning, so future work does not relitigate settled choices.

Rules:
- Add a new entry instead of rewriting history. If a decision changes, add a new one that supersedes the old.
- Move a feature between Built / Proposed / Not Built in the same change that lands or drops it.
- Phase 0 audit evidence lives in `docs/PHASE0-AUDIT.md`; Phase 1 implementation evidence lives in `docs/PHASE1-REPORT.md`; Phase 2 implementation evidence lives in `docs/PHASE2-REPORT.md`; provenance rules live in `docs/LICENSE-CHECKLIST.md`.

---

## Status snapshot

Updated: 2027-01-02 (Phase 2 complete).

### Built and shipped (in repo)

Weather:
- City search, recent searches, favorites, compare page
- Current conditions, hourly chart, 14-day forecast, today's highlights
- Air quality (India NAQI, EU/US AQI, pollutants, 24h trend)
- Severe weather advisories band, optional push alerts
- Location map with Street/Satellite/Terrain/Dark layers
- °C/°F and metric/imperial toggles

Astronomy:
- Celestial overview (Sun, Moon, 7 planets: altitude, azimuth, magnitude, visibility)
- Sun, Moon, and planet pages with arcs, rise/set, twilight, calendar
- Planetary events timeline (12 months), meteor showers page data
- Night-sky quality / stargazing index with cloud chart and best window
- ISS live map, telemetry, 7-day overhead passes (SGP4)
- Sky map: top-down planisphere and WebGL2 immersive view, 10 layers (stars, constellations, deep sky, solar system, grid, horizon, ecliptic, meteors, gradient, Milky Way), time travel ±7 days, search, info card with rise/set, renderer-level red night mode
- Catalog: 6,014 HYG stars (523 bright tier), 512 OpenNGC DSOs, 89 constellation figures, 36 registry objects (Sun, Moon, 16 planetary moons, 7 planets, Pluto, 10 meteor showers), 42 NASA media entries (31 photos)
- Phase 1 accuracy and trust: date-specific precession across map, ecliptic, labels, and info cards; refraction and observer-elevation horizon dip through one shared model; location-timezone time/rise-set labels; true angular sizes with legibility floor; golden ephemeris tests including polar cases; browser performance harness; license provenance guardrail
- Phase 2 sky map core UX: time-travel redesign with date/time picker, presets, 1×/4×/16× speed ladder (±7-day anchors); RA/Dec sexagesimal and decimal search with bearing arrow, crosshair, and auto-enable of hidden layers; richer info card with NASA photo, credit link, fun fact, see-also links, share, and find-in-sky; renderer-level red night mode with 3 dim levels; moons and Pluto surfaced in map, search, and cards; top-down zoom/FOV, inertial pan, zoom-scaled labels; optional sky gradient and Milky Way band; time-play and top-down drag hot spots fixed with current-position helpers and cached parent vectors

Platform and quality:
- React 19 + Vite 6 + TypeScript, route splitting, astronomy worker
- DESIGN.md contract, PRODUCT.md positioning, CREDITS.md attribution, LICENSE-CHECKLIST.md provenance rules
- CI: lint, typecheck, 149 unit tests, license/provenance check, production build
- Phase 0 audit of accuracy, performance, and licensing; Phase 1 evidence in `docs/PHASE1-REPORT.md`; Phase 2 evidence in `docs/PHASE2-REPORT.md`

### Proposed (not built)

Phase 3: weather-aware observing planner
- Per-object observability graph: altitude vs time, twilight, Moon, clouds
- Weather/cloud timeline synced to sky-map time travel
- Custom horizon/obstruction profile per saved location
- Tonight digest and 7-day observing outlook, `.ics` export
- Stargazing score context on the sky map without duplicate readouts

Phase 4: observing tools
- Oculars/FOV simulator (telescope, eyepiece, binocular, camera sensor)
- Observing lists and session log
- Angle measure and compass tools
- Satellite layer and visible-pass prediction (ISS, Tiangong, bright fleet)
- Meteor shower activity curve, radiant altitude, Moon interference
- Sky quality (Bortle estimate, lunar sky brightness)

Phase 5: AR, share, reach
- Camera AR overlay with drag-to-align, permission flow, fallback
- Share cards and Web Share API
- Sensor hardening: declination correction, calibration nudge, diagnostics
- PWA manifest, offline catalog and last weather snapshot, deep links
- Localization foundation and locale-aware object names

Phase 6: extensibility and advanced data (optional)
- Versioned data packs and build-time catalog generator
- License-clean deep-sky imagery and textures
- Renderer backend seam
- Sky cultures (license-clean only)
- Telescope control bridge (only on clear demand)

### Explicitly not built

- Account system, cloud sync, or server backend
- Web push notifications without a backend (use in-app digest and `.ics` until then)
- Copying GPL code, prose, or assets from Stellarium or Stardroid
- Desktop-planetarium breadth (pulsars, quasars, novae, 3D scenery) before the observing planner is excellent

---

## Decision log

### D1: Reference projects are read-only inspiration (2026-12-31)
Status: Accepted.
Stellarium is GPL-2.0-or-later; Stardroid v2 is GPL-3.0. Drizzle is MIT. We borrow ideas, product patterns, public standards, and algorithms from papers, never source code, info-card prose, translations, or artwork. New data must come from license-compatible sources with attribution in `CREDITS.md`.

### D2: Catalog provenance claim stays documented, migrate to primary sources in Phase 2 (2026-12-31, resolved 2027-01-02)
Status: Resolved; migrated to primary sources.
Initial catalogs were generated by `scripts/convert-skymap.py` from factual catalog rows documented as public-domain/CC BY 4.0 in the source README and `CREDITS.md`, with no info-card prose; the risk of reading CSV rows from a GPL repository was recorded in `docs/PHASE0-AUDIT.md`. Phase 2 regenerated all `public/data/skymap/*.json` from license-compatible primary sources: HYG Database v4.1 (stars, CC BY-SA 4.0), OpenNGC (DSOs, CC BY-SA 4.0), d3-celestial constellation figures (BSD-3-Clause), JPL SSD planetary satellite mean elements, and factual IMO meteor-shower data. No Stellarium- or Stardroid-derived rows remain. Attribution is in `CREDITS.md`, the asset register is in `docs/LICENSE-CHECKLIST.md`, and `npm run check:licenses` passes with 17 required credit markers.

### D3: Accuracy budget and precession policy (2026-12-31)
Status: Accepted; implementation is Phase 1.
Map objects must be projected from J2000 catalog coordinates after precession to the date of observation. Sidereal-time approximation error under 0.01 deg is acceptable. Target: star alt/az within 0.05 deg of an independent precessed reference; cross-check against astronomy-engine and published almanac values.

### D4: One horizon physics policy (2026-12-31, resolved 2027-01-01)
Status: Accepted.
All objects — Sun, Moon, planets, stars, DSOs, radiants — use apparent altitude: geometric topocentric altitude plus a refraction lift scaled by atmospheric density at the observer's elevation. Observer elevation also dips the visible horizon (`k = 0.175 * (1 - (6.5e-3/283.15) * (h/3))^3.256`), and one threshold defines above/below-horizon display, dimming, labels, and rise/set. Implementation is shared in `src/utils/atmosphere.ts`; `createHorizonFrame` applies the same frame to the top-down and immersive renderers and info cards. Rise/set uses an apparent-altitude inversion plus astronomy-engine `SearchAltitude`, cross-checked against `SearchRiseSet` (within one minute at sea level, two minutes at 4,000 m for the refraction/dip model difference).

### D5: Time display follows the selected location (2026-12-31)
Status: Accepted; implementation is Phase 1.
Sky map controls, info-card rise/set, and time-travel labels must use the selected location's timezone, not the device timezone. Location time is the observing session's time.

### D6: Weather plus sky is the product moat (2026-12-31)
Status: Accepted.
Neither reference app combines real-time cloud/air-quality forecasts with the sky map. Phase 3 (observability graph, cloud timeline on the sky map, custom horizon) takes priority over desktop-planetarium breadth in Phase 6.

### D7: Quiet notifications, no backend (2026-12-31)
Status: Accepted.
Use in-app tonight digest and `.ics` export. Do not promise push notifications until a backend or a reliable web push mechanism exists and is tested.

### D8: `react-leaflet` license (2026-12-31, resolved 2027-01-01)
Status: Accepted; keep for now.
`react-leaflet` 5.0.0 declares Hippocratic-2.1 (not OSI-approved). It is used as a runtime dependency, not vendored source. Keep for now; revisit before licensing or monetization changes; replacement path is direct Leaflet bindings. `npm run check:licenses` accepts it only through the explicit tagged allowlist and `CREDITS.md` carries the license note.

### D9: Moon phase photo assets need provenance (2026-12-31, resolved 2027-01-01)
Status: Accepted; resolved.
Replaced the 8 undocumented `public/moon-*.webp` files (1.83 MiB total) with 640×640 WebP extracts from NASA's Scientific Visualization Studio "Moon Phase and Libration, 2026" (SVS5587, public domain; credit NASA SVS / Ernie Wright, via Wikimedia Commons). Total asset weight dropped from 1.83 MiB to 211 KiB (216,104 bytes). Source, author, and license are recorded in `CREDITS.md`; all remaining assets are traced in `docs/LICENSE-CHECKLIST.md`. The ISS marker SVG is confirmed public domain (NASA, via Wikimedia Commons).

### D10: Phase ordering for subsequent work (2026-12-31)
Status: Accepted.
Proceed Phase 1 (accuracy and trust) -> Phase 2 (sky map core UX) -> Phase 3 (weather-aware planner) -> Phase 4 (observing tools) -> Phase 5 (AR/share/PWA) -> Phase 6 (optional extensibility). Each phase ships independently against its exit criteria.

### D11: Planetary moon and dwarf-planet positions are visibility-grade, not ephemeris-grade (2027-01-02)
Status: Accepted.
Planetary moons use JPL SSD planetary satellite mean elements with a Kepler solve for the planetocentric offset, added to astronomy-engine's geocentric parent vector (`src/features/skymap/skyBodies.ts`). Pluto is computed through astronomy-engine `Body.Pluto` with a physical radius of 1,188.3 km. Moon magnitudes/phase inherit the parent planet's phase where applicable. These positions are accurate enough to show moons in the sky map, label separation, and surface them in search/cards (target: arcminute-to-few-arcminute separation for regular moons near opposition; not intended for occultation, transit, or eclipse prediction). If Phase 4 adds event prediction, it must use a proper satellite ephemeris or validated model, and any displayed precision must match the source.

### D12: Red night mode is renderer-level, not a CSS filter (2027-01-02)
Status: Accepted.
Night mode is applied inside both renderers: `skyRenderPalette(nightMode, dim)` supplies a red-tinted palette to the top-down 2D canvas, and the immersive WebGL2 pipeline receives `uNight`/`uTint` plus a `uDim` intensity uniform, with overlay text/UI using the palette. Dim is High=1, Med=0.65, Low=0.4 and controls are disabled unless night mode is on; effective dim is 1 when off. No CSS `filter` is used on the map stage. Top-down uses the same palette directly and immersive overlays use the matching palette, so red mode stays consistent and testable (verified no stage filter, canvas present).

### D13: NASA image media is hotlinked with responsive variants and per-entry credit (2027-01-02)
Status: Accepted.
Info-card photos come from the NASA Image and Video Library and are hotlinked from `images-assets.nasa.gov` (no vendored full-size imagery), using `~thumb.jpg`/`~small.jpg` in `srcset` with explicit `sizes`. Each entry carries alt text, credit, and a source `href` opened from the card. Generated media lives in `public/data/skymap/objects.json` via `scripts/convert-skymap.py`; `CREDITS.md` and `docs/LICENSE-CHECKLIST.md` record the source and usage. Images fail closed: if a photo does not load, the figure is removed rather than showing a broken frame. M45 was excluded from media because it is not an OpenNGC entry.
