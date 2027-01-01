# Decisions and Feature Status

Running log of product and technical decisions for Drizzle, plus the single source of truth for what is built, proposed, and not built. Format follows the same idea as Stardroid's decision log: each entry has an ID, a status, and the reasoning, so future work does not relitigate settled choices.

Rules:
- Add a new entry instead of rewriting history. If a decision changes, add a new one that supersedes the old.
- Move a feature between Built / Proposed / Not Built in the same change that lands or drops it.
- Phase 0 audit evidence lives in `docs/PHASE0-AUDIT.md`; Phase 1 implementation evidence lives in `docs/PHASE1-REPORT.md`; provenance rules live in `docs/LICENSE-CHECKLIST.md`.

---

## Status snapshot

Updated: 2027-01-01 (Phase 1 complete).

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
- Sky map: top-down planisphere and WebGL2 immersive view, 8 layers, time travel ±7 days, search, info card with rise/set, night-mode filter
- Catalog: 5,998 stars (519 bright tier), 137 DSOs, 89 constellation figures, 36 registry objects (showers + bodies)
- Phase 1 accuracy and trust: date-specific precession across map, ecliptic, labels, and info cards; refraction and observer-elevation horizon dip through one shared model; location-timezone time/rise-set labels; true angular sizes with legibility floor; golden ephemeris tests including polar cases; browser performance harness; license provenance guardrail

Platform and quality:
- React 19 + Vite 6 + TypeScript, route splitting, astronomy worker
- DESIGN.md contract, PRODUCT.md positioning, CREDITS.md attribution, LICENSE-CHECKLIST.md provenance rules
- CI: lint, typecheck, 121 unit tests, license/provenance check, production build
- Phase 0 audit of accuracy, performance, and licensing; Phase 1 evidence in `docs/PHASE1-REPORT.md`

### Proposed (not built)

Phase 2: sky map core UX
- Time travel redesign: date/time picker, presets, speed ladder, anchors, trails
- Search: RA/Dec entry, bearing arrow, crosshair, auto-enable hidden layer
- Rich info card: photo, credit, fun fact, see-also, share, find in sky
- Renderer-level red night mode with 3 dim levels
- Moons/dwarf planets already in catalog surfaced in map and search
- Top-down zoom/FOV or unified projection, inertial pan, zoom-scaled labels
- Optional sky gradient, Milky Way band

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

### D2: Catalog provenance claim stays documented, migrate to primary sources in Phase 2 (2026-12-31)
Status: Accepted.
Current `public/data/skymap/*.json` are generated by `scripts/convert-skymap.py` from factual catalog rows documented as public-domain/CC BY 4.0 in the source README and `CREDITS.md`, with no info-card prose. The risk of reading CSV rows from a GPL repository is recorded in `docs/PHASE0-AUDIT.md`; Phase 2 should regenerate from primary sources (Hipparcos/HYG/VizieR, IAU WGSN, Yale BSC) before expanding the catalog.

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
