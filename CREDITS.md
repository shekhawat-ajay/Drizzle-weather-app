# Drizzle Credits

## Data APIs

- [Open-Meteo Forecast](https://open-meteo.com/en/docs) — current, minutely-15, hourly, and 14-day daily weather data
- [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) — hourly pollutants (PM10, PM2.5, NO₂, SO₂, NH₃, CO, O₃) and EU/US AQI
- [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) — city search and coordinates
- [wheretheiss.at](https://wheretheiss.at/) — live ISS position, velocity, and orbital trajectory
- [CelesTrak](https://celestrak.org/) — ISS two-line elements (TLE) used for local 7-day pass predictions

## Icons & Imagery

- [Meteocons by Bas](https://bas.dev/work/meteocons) — weather condition icons and moon-phase fallback SVGs (`public/moon-*.svg`)
- [Lucide](https://lucide.dev/) — UI icons
- [Wikimedia Commons: International_Space_Station.svg](https://commons.wikimedia.org/wiki/File:International_Space_Station.svg) — ISS marker icon on the tracking map (public domain, NASA)
- [NASA Scientific Visualization Studio: Moon Phase and Libration, 2026 (SVS5587)](https://svs.gsfc.nasa.gov/5587) — moon phase images (`public/moon-*.webp`), public domain. 640×640 WebP extracts from the plain 2026 phase animation, via [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Moon_Phase_and_Libration,_2026_(SVS5587_-_phases_2026_plain_v_1920p30).webm). Credit: NASA's Scientific Visualization Studio / Ernie Wright.
- [lightpollutionmap.info](https://www.lightpollutionmap.info/) — linked light-pollution reference map

Asset and dependency provenance rules live in [docs/LICENSE-CHECKLIST.md](docs/LICENSE-CHECKLIST.md).

## Map Tiles

- [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors — Street layer
- [Esri World Imagery](https://www.esri.com/) — Satellite layer
- [OpenTopoMap](https://opentopomap.org/) — Terrain layer ([CC-BY-SA](https://creativecommons.org/licenses/by-sa/3.0/))
- [CARTO basemaps](https://carto.com/) — Dark layer

## Sky Catalog (Sky Map slice)

- [Sky Map / Stardroid](https://github.com/sky-map-team/stardroid) `stardroid-v2/source-data` — `stars.csv`, `dso.csv`, `constellations/iau.json`, `names/en.csv`, `names/universal.csv`, `types.json`, and `objects.json` vendored as `public/data/skymap/*.json` via `scripts/convert-skymap.py`. Positions/figures are factual catalog data (public domain, via Hipparcos/Yale BSC lineage).
- Star proper names: [IAU Working Group on Star Names (WGSN) Catalog of Star Names](https://www.iau.org/public/themes/naming_stars/) (CC BY 4.0).
- Bayer/Flamsteed designations: Yale Bright Star Catalogue, 5th ed. (public-domain catalog data).
- Meteor-shower radiants and activity windows: factual public-domain catalog data.
- Info-card text/translations from Sky Map are GPLv3 and are NOT vendored here. No Sky Map source code is copied; the web map is an independent implementation.

## Libraries & Standards

- [astronomy-engine](https://github.com/cosinekitty/astronomy) (Don Cross) — rise/set, eclipses, moon phases, elongations
- [satellite.js](https://github.com/shoptargv/satellite.js) — SGP4 orbit propagation
- [Leaflet](https://leafletjs.org/) (BSD-2-Clause) + [react-leaflet](https://react-leaflet.js.org/) (Hippocratic-2.1; kept per `DECISIONS.md` D8) — interactive maps
- [Recharts](https://recharts.github.io/) — charts
- India NAQI computed per the [CPCB National Air Quality Index](https://cpcb.nic.in/displaypdf.php?id=bmF0aW9uYWwtYWlyLXF1YWxpdHktaW5kZXgvRmluYWwtTkFRUUktQm9va2xldC5wZGY=) breakpoint tables
- Fonts: [Outfit](https://fonts.google.com/specimen/Outfit), [DM Sans](https://fonts.google.com/specimen/DM+Sans), [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) (Google Fonts, OFL)
- [Tailwind CSS](https://tailwindcss.com/) + [DaisyUI](https://daisyui.com/) — styling system

## License

This project is open source and available under the MIT License.

## Acknowledgments

- Thanks to Open-Meteo for free, keyless weather/air-quality/geocoding APIs
- Thanks to CelesTrak and wheretheiss.at for open orbital data
- Thanks to Bas Milius for the Meteocons icon set

---
