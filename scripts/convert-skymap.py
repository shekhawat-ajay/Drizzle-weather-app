"""
Regenerate public/data/skymap/*.json from license-compatible primary sources.

Sources (download into --src, default out/catalog-src):
  hygdata_v41.csv           HYG Database v4.1 (CC BY-SA 4.0, Astronexus / David Nash)
  NGC.csv                   OpenNGC (CC BY-SA 4.0, Mattia Verga)
  d3-constellations.json    d3-celestial constellations (BSD-3-Clause, Olaf Frohn)
  constellations.lines.json d3-celestial constellation lines (BSD-3-Clause, Olaf Frohn)
  jpl-sat-elem.html         JPL SSD Planetary Satellite Mean Elements (NASA, public domain)

Star proper names come from HYG's proper-name column (which follows the IAU WGSN
catalog); Bayer/Flamsteed designations and constellation genitives are expanded
from HYG + d3-celestial. The generated JSON contains factual rows only - no prose
or code from Stellarium or Stardroid.

Usage (from project root):
  python scripts/convert-skymap.py --src out/catalog-src
"""
import argparse
import csv
import html
import json
import math
import pathlib
import re
import sys
import unicodedata

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "skymap"

STAR_MAG_LIMIT = 6.16
BRIGHT_MAG_LIMIT = 4.0
DSO_MAG_LIMIT = 9.5
DSO_NAMED_MAG_LIMIT = 12.0

GREEK_ABBREV = {
    "Alp": ("alpha", "α"),
    "Bet": ("beta", "β"),
    "Gam": ("gamma", "γ"),
    "Del": ("delta", "δ"),
    "Eps": ("epsilon", "ε"),
    "Zet": ("zeta", "ζ"),
    "Eta": ("eta", "η"),
    "The": ("theta", "θ"),
    "Iot": ("iota", "ι"),
    "Kap": ("kappa", "κ"),
    "Lam": ("lambda", "λ"),
    "Mu": ("mu", "μ"),
    "Nu": ("nu", "ν"),
    "Xi": ("xi", "ξ"),
    "Omi": ("omicron", "ο"),
    "Pi": ("pi", "π"),
    "Rho": ("rho", "ρ"),
    "Sig": ("sigma", "σ"),
    "Tau": ("tau", "τ"),
    "Ups": ("upsilon", "υ"),
    "Phi": ("phi", "φ"),
    "Chi": ("chi", "χ"),
    "Psi": ("psi", "ψ"),
    "Ome": ("omega", "ω"),
}

TYPES = [
    {"code": "star", "parent": None, "name": "Star"},
    {"code": "star.double", "parent": "star", "name": "Double star"},
    {"code": "star.nova", "parent": "star", "name": "Recurrent nova"},
    {"code": "planet", "parent": None, "name": "Planet"},
    {"code": "dwarf_planet", "parent": None, "name": "Dwarf planet"},
    {"code": "moon", "parent": None, "name": "Moon"},
    {"code": "constellation", "parent": None, "name": "Constellation"},
    {"code": "galaxy", "parent": None, "name": "Galaxy"},
    {"code": "galaxy.spiral", "parent": "galaxy", "name": "Spiral galaxy"},
    {"code": "galaxy.elliptical", "parent": "galaxy", "name": "Elliptical galaxy"},
    {"code": "galaxy.irregular", "parent": "galaxy", "name": "Irregular galaxy"},
    {"code": "galaxy.lenticular", "parent": "galaxy", "name": "Lenticular galaxy"},
    {"code": "galaxy.dwarf", "parent": "galaxy", "name": "Dwarf galaxy"},
    {"code": "galaxy.radio", "parent": "galaxy", "name": "Radio galaxy"},
    {"code": "cluster", "parent": None, "name": "Star cluster"},
    {"code": "cluster.open", "parent": "cluster", "name": "Open cluster"},
    {"code": "cluster.globular", "parent": "cluster", "name": "Globular cluster"},
    {"code": "nebula", "parent": None, "name": "Nebula"},
    {"code": "nebula.diffuse", "parent": "nebula", "name": "Diffuse nebula"},
    {"code": "nebula.emission", "parent": "nebula", "name": "Emission nebula"},
    {"code": "nebula.planetary", "parent": "nebula", "name": "Planetary nebula"},
    {"code": "nebula.supernova_remnant", "parent": "nebula", "name": "Supernova remnant"},
    {"code": "star_cloud", "parent": None, "name": "Star cloud"},
    {"code": "asterism", "parent": None, "name": "Asterism"},
    {"code": "black_hole", "parent": None, "name": "Black hole"},
    {"code": "meteor_shower", "parent": None, "name": "Meteor shower"},
    {"code": "other", "parent": None, "name": "Deep-sky object"},
]

PLANETS = [
    ("planet/sun", "star", "Sun"),
    ("planet/moon", "moon", "Moon"),
    ("planet/mercury", "planet", "Mercury"),
    ("planet/venus", "planet", "Venus"),
    ("planet/mars", "planet", "Mars"),
    ("planet/jupiter", "planet", "Jupiter"),
    ("planet/saturn", "planet", "Saturn"),
    ("planet/uranus", "planet", "Uranus"),
    ("planet/neptune", "planet", "Neptune"),
    ("planet/pluto", "dwarf_planet", "Pluto"),
]

PARENT_POLES = {
    "mars": (317.681, 52.887),
    "jupiter": (268.057, 64.495),
    "saturn": (40.589, 83.537),
    "uranus": (257.311, -15.175),
    "neptune": (299.36, 43.46),
    "pluto": (132.993, -6.163),
}

MOON_PARENTS = {
    "phobos": "mars",
    "deimos": "mars",
    "io": "jupiter",
    "europa": "jupiter",
    "ganymede": "jupiter",
    "callisto": "jupiter",
    "titan": "saturn",
    "rhea": "saturn",
    "tethys": "saturn",
    "dione": "saturn",
    "iapetus": "saturn",
    "ariel": "uranus",
    "umbriel": "uranus",
    "titania": "uranus",
    "oberon": "uranus",
    "triton": "neptune",
}

# Meteor-shower radiant/activity data: factual values from the IMO working list.
SHOWERS = {
    "shower/aquariids": {
        "name": "Eta Aquariids", "ra": 338.0, "dec": -1.0,
        "activity": {"from": "04-19", "peak": "05-06", "to": "05-28", "peakZhr": 70},
        "seeAlso": ["constellation/aquarius"],
    },
    "shower/deltaaquariids": {
        "name": "Delta Aquariids", "ra": 340.0, "dec": -16.0,
        "activity": {"from": "07-12", "peak": "07-30", "to": "08-23", "peakZhr": 16},
        "seeAlso": ["constellation/aquarius"],
    },
    "shower/geminids": {
        "name": "Geminids", "ra": 112.0, "dec": 33.0,
        "activity": {"from": "12-06", "peak": "12-14", "to": "12-17", "peakZhr": 120},
        "seeAlso": ["constellation/gemini"],
    },
    "shower/leonids": {
        "name": "Leonids", "ra": 152.0, "dec": 22.0,
        "activity": {"from": "11-06", "peak": "11-18", "to": "11-30", "peakZhr": 20},
        "seeAlso": ["constellation/leo"],
    },
    "shower/lyrids": {
        "name": "Lyrids", "ra": 271.0, "dec": 34.0,
        "activity": {"from": "04-16", "peak": "04-22", "to": "04-25", "peakZhr": 18},
        "seeAlso": ["constellation/lyra"],
    },
    "shower/orionids": {
        "name": "Orionids", "ra": 95.0, "dec": 16.0,
        "activity": {"from": "10-02", "peak": "10-21", "to": "11-07", "peakZhr": 25},
        "seeAlso": ["constellation/orion"],
    },
    "shower/perseids": {
        "name": "Perseids", "ra": 48.0, "dec": 58.0,
        "activity": {"from": "07-17", "peak": "08-13", "to": "08-24", "peakZhr": 100},
        "seeAlso": ["constellation/perseus"],
    },
    "shower/puppidvelids": {
        "name": "Puppid-Velids", "ra": 123.0, "dec": -45.0,
        "activity": {"from": "12-01", "peak": "12-07", "to": "12-15", "peakZhr": 10},
        "seeAlso": ["constellation/puppis", "constellation/vela"],
    },
    "shower/quadrantids": {
        "name": "Quadrantids", "ra": 230.0, "dec": 49.0,
        "activity": {"from": "01-01", "peak": "01-04", "to": "01-12", "peakZhr": 120},
        "seeAlso": ["constellation/bootes"],
    },
    "shower/ursids": {
        "name": "Ursids", "ra": 217.0, "dec": 76.0,
        "activity": {"from": "12-16", "peak": "12-23", "to": "12-26", "peakZhr": 10},
        "seeAlso": ["constellation/ursa_minor"],
    },
}


def ascii_fold(value: str) -> str:
    return (
        unicodedata.normalize("NFKD", value or "")
        .encode("ascii", "ignore")
        .decode("ascii")
    )


def slugify(value: str) -> str:
    text = re.sub(r"[^a-z0-9]+", "_", ascii_fold(value).lower()).strip("_")
    return text or "object"


def uniq(values):
    out = []
    seen = set()
    for value in values:
        text = (value or "").strip()
        key = text.lower()
        if text and key not in seen:
            seen.add(key)
            out.append(text)
    return out


def write_json(name, payload):
    path = OUT / name
    path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return path


NASA_IMAGE_BASE = "https://images-assets.nasa.gov/image"
NASA_DETAILS_BASE = "https://images.nasa.gov/details"

# NASA Image and Video Library photos (public domain unless noted; credit kept
# per image). Only image IDs, credit lines, and short original descriptions
# are stored; no remote prose is vendored. Each entry maps to responsive
# ~thumb / ~small derivatives exposed by images-assets.nasa.gov.
PHOTO_SOURCES = {
    "planet/sun": ("GSFC_20171208_Archive_e002035", "NASA/GSFC/SDO", "The Sun in extreme ultraviolet light"),
    "planet/moon": ("GSFC_20171208_Archive_e001861", "NASA/GSFC", "Full Moon seen from Earth"),
    "planet/mercury": ("PIA12051", "NASA/Johns Hopkins APL/Smithsonian/Carnegie", "Global view of Mercury from MESSENGER"),
    "planet/venus": ("S91-50688", "NASA/JPL", "Global radar view of Venus from Magellan data"),
    "planet/mars": ("PIA01253", "NASA/ESA/STScI", "Mars in a Hubble Space Telescope view"),
    "planet/jupiter": ("GSFC_20171208_Archive_e000537", "NASA/ESA/STScI", "Jupiter and its Great Red Spot from Hubble"),
    "planet/saturn": ("PIA06077", "NASA/JPL/Space Science Institute", "Saturn in natural color from Cassini"),
    "planet/uranus": ("PIA18182", "NASA/JPL-Caltech", "Uranus as seen by Voyager 2"),
    "planet/neptune": ("PIA01492", "NASA/JPL", "Neptune photographed by Voyager 2"),
    "planet/pluto": ("PIA09113", "NASA/Johns Hopkins APL/SwRI", "Pluto in enhanced color from New Horizons"),
    "moon/phobos": ("PIA10368", "NASA/JPL-Caltech/University of Arizona", "Phobos in color from Mars Reconnaissance Orbiter"),
    "moon/deimos": ("PIA11826", "NASA/JPL-Caltech/University of Arizona", "Deimos in high resolution from Mars Reconnaissance Orbiter"),
    "moon/io": ("PIA01063", "NASA/JPL/University of Arizona", "Io in a Galileo and Voyager comparison view"),
    "moon/europa": ("PIA16827", "NASA/JPL-Caltech/University of Arizona", "Europa in a pole-to-pole view from Galileo"),
    "moon/ganymede": ("PIA00722", "NASA/JPL", "Ganymede from Galileo"),
    "moon/callisto": ("PIA03456", "NASA/JPL/DLR", "Global color view of Callisto"),
    "moon/titan": ("PIA06227", "NASA/JPL/Space Science Institute", "Three views of Titan from Cassini"),
    "moon/rhea": ("PIA12546", "NASA/JPL/Space Science Institute", "Rhea's cratered crescent from Cassini"),
    "moon/tethys": ("PIA07733", "NASA/JPL/Space Science Institute", "Close view of Tethys from Cassini"),
    "moon/dione": ("PIA07743", "NASA/JPL/Space Science Institute", "Dione from Cassini"),
    "moon/iapetus": ("PIA12521", "NASA/JPL/Space Science Institute", "Iapetus's two-toned surface from Cassini"),
    "moon/ariel": ("PIA00037", "NASA/JPL", "Ariel at Voyager 2 closest approach"),
    "moon/umbriel": ("PIA00040", "NASA/JPL", "Umbriel at Voyager 2 closest approach"),
    "moon/titania": ("PIA00039", "NASA/JPL", "Titania in Voyager 2's highest-resolution view"),
    "moon/oberon": ("PIA00034", "NASA/JPL", "Oberon at Voyager 2 closest approach"),
    "moon/triton": ("PIA01994", "NASA/JPL", "Triton, Neptune's largest moon, from Voyager 2"),
    "dso/m31": ("GSFC_20171208_Archive_e000833", "NASA/ESA/STScI", "The Andromeda Galaxy in a Hubble panoramic view"),
    "dso/m42": ("PIA04227", "NASA/Hubble Heritage Team STScI/AURA", "The Orion Nebula and its bow shock from Hubble"),
    "dso/m57": ("GSFC_20171208_Archive_e001464", "NASA/ESA/STScI", "The Ring Nebula from Hubble"),
    "dso/m51": ("PIA04230", "NASA/Hubble Heritage Team STScI/AURA", "The Whirlpool Galaxy from Hubble"),
    "dso/m104": ("GSFC_20171208_Archive_e000794", "NASA/ESA/STScI", "The Sombrero Galaxy from Hubble"),
}

FUN_FACTS = {
    "planet/sun": "The Sun holds about 99.8% of the Solar System's mass and converts roughly 600 million tonnes of hydrogen to helium every second.",
    "planet/moon": "The Moon is tidally locked, so the same hemisphere always faces Earth.",
    "planet/mercury": "One sunrise-to-sunrise day on Mercury lasts about 176 Earth days, twice as long as its year.",
    "planet/venus": "Venus spins backwards and so slowly that a single Venusian day lasts longer than its year.",
    "planet/mars": "Olympus Mons rises about 22 km above the Martian plains, nearly two and a half times the height of Everest.",
    "planet/jupiter": "Jupiter is more massive than all the other planets combined and spins once in under 10 hours.",
    "planet/saturn": "Saturn's average density is lower than water's, even though it is the second-largest planet.",
    "planet/uranus": "Uranus rotates on its side, with an axial tilt of about 98 degrees.",
    "planet/neptune": "Neptune's winds are the fastest measured on any planet, reaching more than 2,000 km/h.",
    "planet/pluto": "Pluto and Charon are locked in a mutual dance: each keeps the same face toward the other as they orbit.",
    "moon/phobos": "Phobos orbits Mars faster than Mars rotates, so from the Martian surface it rises in the west and sets in the east.",
    "moon/deimos": "Deimos is only about 12 km across and would look like a bright star from the Martian surface.",
    "moon/io": "Io is the most volcanically active body in the Solar System, with hundreds of active volcanoes.",
    "moon/europa": "Europa's icy shell likely hides a global salt-water ocean beneath it.",
    "moon/ganymede": "Ganymede is the largest moon in the Solar System and is bigger than the planet Mercury.",
    "moon/callisto": "Callisto is one of the most heavily cratered objects known, with little sign of resurfacing.",
    "moon/titan": "Titan is the only moon known to have a thick atmosphere, and liquid methane rains onto its surface.",
    "moon/rhea": "Rhea is Saturn's second-largest moon and may have a tenuous oxygen exosphere.",
    "moon/tethys": "Tethys is mostly water ice and is marked by Ithaca Chasma, a canyon system over 2,000 km long.",
    "moon/dione": "Dione has bright ice cliffs on its trailing side and wispy terrain first seen by Cassini.",
    "moon/iapetus": "Iapetus has a bright hemisphere and a dark hemisphere, giving it a striking two-toned appearance.",
    "moon/ariel": "Ariel has the brightest surface of Uranus's major moons and deep rift valleys.",
    "moon/umbriel": "Umbriel is the darkest of Uranus's large moons and has a mysterious bright ring at Wunda crater.",
    "moon/titania": "Titania is Uranus's largest moon and has a vast canyon system, Messina Chasmata.",
    "moon/oberon": "Oberon is the outermost large moon of Uranus and is pocked with ancient craters.",
    "moon/triton": "Triton orbits Neptune backwards and has nitrogen geysers shooting from its icy surface.",
    "shower/aquariids": "The Eta Aquariids come from dust shed by Halley's Comet, which also produces the Orionids in October.",
    "shower/deltaaquariids": "The Delta Aquariids are best seen from the Southern Hemisphere, though they add meteors to northern skies too.",
    "shower/geminids": "The Geminids come from the rocky asteroid-like object 3200 Phaethon rather than a comet.",
    "shower/leonids": "The Leonids produced spectacular meteor storms, including one in 1833 with thousands of meteors per hour.",
    "shower/lyrids": "The Lyrids have been observed for more than 2,600 years and occasionally produce bright fireballs.",
    "shower/orionids": "Like the Eta Aquariids, the Orionids are a gift from Halley's Comet's dust trail.",
    "shower/perseids": "The Perseids come from Comet Swift-Tuttle, which takes about 133 years to orbit the Sun.",
    "shower/puppidvelids": "The Puppid-Velids are a modest southern shower with activity from December into January.",
    "shower/quadrantids": "The Quadrantids are named after a now-obsolete constellation, Quadrans Muralis.",
    "shower/ursids": "The Ursids radiate near Kochab in Ursa Minor and produce occasional bursts of meteors.",
    "dso/m31": "The Andromeda Galaxy is the nearest large spiral galaxy to the Milky Way and is approaching us at about 110 km/s.",
    "dso/m42": "The Orion Nebula is a stellar nursery about 1,350 light-years away and is visible to the naked eye as a fuzzy patch.",
    "dso/m57": "The Ring Nebula is a shell of gas cast off by a dying Sun-like star, with a tiny white dwarf at its center.",
    "dso/m51": "The Whirlpool Galaxy is interacting with a smaller companion galaxy, NGC 5195, which helps draw out its spiral arms.",
    "dso/m104": "The Sombrero Galaxy has a bright, boxy bulge and a dust lane that gives it its hat-like silhouette.",
    "dso/m13": "The Hercules Cluster packs several hundred thousand stars into a sphere about 145 light-years across.",
}

DSO_SEE_ALSO = {
    "dso/m31": ["constellation/andromeda"],
    "dso/m42": ["constellation/orion"],
    "dso/m57": ["constellation/lyra"],
    "dso/m51": ["constellation/canes_venatici"],
    "dso/m104": ["constellation/virgo"],
    "dso/m13": ["constellation/hercules"],
}

def build_media():
    media = {}
    for oid, (nasa_id, credit, alt) in PHOTO_SOURCES.items():
        photo = {
            "src": f"{NASA_IMAGE_BASE}/{nasa_id}/{nasa_id}~small.jpg",
            "credit": credit,
            "alt": alt,
            "href": f"{NASA_DETAILS_BASE}/{nasa_id}",
        }
        thumb = f"{NASA_IMAGE_BASE}/{nasa_id}/{nasa_id}~thumb.jpg"
        if oid not in {"moon/ganymede", "moon/umbriel", "moon/oberon", "dso/m104"}:
            photo["srcSet"] = f"{thumb} 320w, {photo['src']} 640w"
        else:
            photo["src"] = thumb
        media[oid] = {"photo": photo}
    for oid, fact in FUN_FACTS.items():
        media.setdefault(oid, {})["funFact"] = fact
    for oid, ids in DSO_SEE_ALSO.items():
        media.setdefault(oid, {})["seeAlso"] = ids
    return media


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument(
        "--src",
        type=pathlib.Path,
        default=ROOT / "out" / "catalog-src",
        help="Directory holding downloaded source files (default out/catalog-src)",
    )
    return p.parse_args()


def read_d3(src):
    const_path = src / "d3-constellations.json"
    lines_path = src / "constellations.lines.json"
    constellations = json.loads(const_path.read_text(encoding="utf-8"))["features"]
    lines = json.loads(lines_path.read_text(encoding="utf-8"))["features"]
    if len(constellations) != len(lines):
        print("warning: constellation feature counts differ", file=sys.stderr)
    genitives = {}
    for feature in constellations:
        props = feature["properties"]
        genitives[props["desig"]] = ascii_fold(props["gen"])
    return constellations, lines, genitives


def build_stars(src, genitives):
    rows = list(csv.DictReader((src / "hygdata_v41.csv").open(encoding="utf-8", newline="")))
    used_ids = set()
    full = []
    for row in rows:
        if row["id"].strip() == "0":
            continue
        try:
            mag = float(row["mag"])
            ra_hours = float(row["ra"])
            dec = float(row["dec"])
        except (TypeError, ValueError):
            continue
        if not math.isfinite(mag) or mag > STAR_MAG_LIMIT or mag >= 90:
            continue
        ra = ra_hours * 15.0
        proper = (row.get("proper") or "").strip()
        con = (row.get("con") or "").strip()
        designations = []

        bayer = (row.get("bayer") or "").strip()
        if bayer and con in genitives:
            match = re.match(r"^([A-Za-z]+)(?:-(\d+))?$", bayer)
            if match:
                abbrev, suffix = match.group(1), match.group(2)
                greek = GREEK_ABBREV.get(abbrev)
                if greek:
                    name, symbol = greek
                    suffix_text = suffix or ""
                    designations.append(f"{name.capitalize()} {genitives[con]}{suffix_text}")
                    designations.append(f"{symbol} {con}{suffix_text}")
        flam = (row.get("flam") or "").strip()
        if flam and con:
            try:
                flam_num = float(flam)
                if flam_num.is_integer():
                    designations.append(f"{int(flam_num)} {con}")
            except ValueError:
                pass
        hip = (row.get("hip") or "").strip()
        hd = (row.get("hd") or "").strip()
        hr = (row.get("hr") or "").strip()
        if hip:
            designations.append(f"HIP {hip}")
        if hd:
            designations.append(f"HD {hd}")
        if hr:
            designations.append(f"HR {hr}")
        designations = uniq(designations)

        if proper:
            base_id = f"star/{slugify(proper)}"
        elif hip:
            base_id = f"star/hip{hip}"
        else:
            base_id = f"star/hyg{row['id'].strip()}"
        oid = base_id
        if oid in used_ids:
            suffix = hip or row["id"].strip()
            oid = f"{base_id}_{suffix}"
            counter = 2
            while oid in used_ids:
                oid = f"{base_id}_{suffix}_{counter}"
                counter += 1
        used_ids.add(oid)

        star = {
            "id": oid,
            "ra": round(ra, 6),
            "dec": round(dec, 6),
            "mag": mag,
            "name": proper,
        }
        try:
            dist_pc = float(row.get("dist") or "")
            if math.isfinite(dist_pc) and 0 < dist_pc < 100000:
                star["distLy"] = round(dist_pc * 3.26156, 1)
        except ValueError:
            pass
        if proper:
            star["names"] = [proper]
        if designations:
            star["designations"] = designations
        full.append(star)

    full.sort(key=lambda s: (s["mag"], s["id"]))
    bright = [s for s in full if s["mag"] <= BRIGHT_MAG_LIMIT]
    return full, bright


def parse_ra(value):
    parts = value.strip().split(":")
    if len(parts) != 3:
        return None
    try:
        h, m, s = (float(p) for p in parts)
    except ValueError:
        return None
    return (h + m / 60.0 + s / 3600.0) * 15.0


def parse_dec(value):
    text = value.strip()
    if not text:
        return None
    sign = -1.0 if text.startswith("-") else 1.0
    body = text.lstrip("+-")
    parts = body.split(":")
    if len(parts) != 3:
        return None
    try:
        d, m, s = (float(p) for p in parts)
    except ValueError:
        return None
    return sign * (d + m / 60.0 + s / 3600.0)


def dso_type(row):
    code = (row.get("Type") or "").strip()
    if code == "G":
        hubble = ascii_fold(row.get("Hubble") or "").strip().upper()
        if hubble.startswith("S0") or "LENTICULAR" in hubble:
            return "galaxy.lenticular"
        if hubble.startswith("E") or hubble.startswith("C") and "E" in hubble[:3]:
            return "galaxy.elliptical"
        if hubble.startswith("I") or hubble.startswith("D"):
            return "galaxy.irregular"
        if hubble.startswith("S") or hubble.startswith("SB"):
            return "galaxy.spiral"
        return "galaxy"
    return {
        "OCl": "cluster.open",
        "GCl": "cluster.globular",
        "PN": "nebula.planetary",
        "HII": "nebula.emission",
        "RfN": "nebula.diffuse",
        "Neb": "nebula.diffuse",
        "Cl+N": "nebula.diffuse",
        "SNR": "nebula.supernova_remnant",
        "*Ass": "asterism",
        "**": "star.double",
        "*": "star",
        "GPair": "galaxy",
        "GTrpl": "galaxy",
        "GGroup": "galaxy",
    }.get(code, "other")


def format_openngc_name(name):
    match = re.match(r"^(NGC|IC)0*(\d+)$", name)
    if not match:
        return name
    return f"{match.group(1)} {int(match.group(2))}"


def build_dso(src):
    rows = list(
        csv.DictReader((src / "NGC.csv").open(encoding="utf-8", newline=""), delimiter=";")
    )
    dso = []
    used = set()
    for row in rows:
        kind = (row.get("Type") or "").strip()
        if kind in {"Dup", "NonEx", "Nonex", None}:
            continue
        if not row.get("RA") or not row.get("Dec"):
            continue
        ra = parse_ra(row["RA"])
        dec = parse_dec(row["Dec"])
        if ra is None or dec is None:
            continue
        mags = []
        for key in ("V-Mag", "B-Mag"):
            try:
                if row.get(key):
                    mags.append(float(row[key]))
            except ValueError:
                pass
        mag = mags[0] if mags else None
        messier_raw = (row.get("M") or "").strip()
        messier = None
        if messier_raw:
            try:
                messier = int(messier_raw)
            except ValueError:
                messier = None
        common = [part.strip() for part in (row.get("Common names") or "").split(",") if part.strip()]
        selected = bool(
            messier is not None
            or (common and (mag is None or mag <= DSO_NAMED_MAG_LIMIT))
            or (mag is not None and mag <= DSO_MAG_LIMIT)
        )
        if not selected:
            continue
        catalog_name = format_openngc_name((row.get("Name") or "").strip())
        if messier is not None:
            oid = f"dso/m{messier}"
            desig = f"M{messier}"
        else:
            oid = "dso/" + slugify(catalog_name)
            desig = catalog_name
        if oid in used:
            continue
        used.add(oid)

        designations = [desig]
        if messier is not None:
            designations.append(f"M{messier}")
            if catalog_name:
                designations.append(catalog_name)
        else:
            designations.append(catalog_name)
        if row.get("NGC"):
            designations.append(format_openngc_name(f"NGC{row['NGC']}"))
        if row.get("IC"):
            designations.append(format_openngc_name(f"IC{row['IC']}"))
        designations = uniq(designations)

        primary = min(common, key=len) if common else ""
        names = uniq(common + ([catalog_name] if catalog_name else []))

        obj = {
            "id": oid,
            "ra": round(ra, 6),
            "dec": round(dec, 6),
            "mag": mag,
            "type": dso_type(row),
            "desig": desig,
            "name": primary,
        }
        if names:
            obj["names"] = names
        if designations:
            obj["designations"] = designations
        try:
            if row.get("MajAx"):
                obj["sizeArcmin"] = float(row["MajAx"])
        except ValueError:
            pass
        dso.append(obj)

    dso.sort(key=lambda o: (o["mag"] is None, o["mag"] or 99, o["id"]))
    return dso


def build_constellations(constellations, lines):
    by_id = {}
    for feature in lines:
        by_id.setdefault(feature["id"], []).append(feature)

    result = []
    for index, feature in enumerate(constellations):
        props = feature["properties"]
        name = ascii_fold(props["name"]).replace("Bootes", "Bootes")
        tail = slugify(props["name"])
        # d3-celestial repeats the Ser feature id; index lines by matching id order.
        line_feature = lines[index] if index < len(lines) else by_id.get(feature["id"], [None])[0]
        if line_feature is None:
            continue
        geometry = line_feature.get("geometry") or {}
        coords = geometry.get("coordinates") or []
        if geometry.get("type") == "LineString":
            coords = [coords]
        strokes = []
        vertices = []
        for line in coords:
            stroke = []
            for point in line:
                if len(point) < 2:
                    continue
                ra, dec = float(point[0]), float(point[1])
                stroke.append([ra, dec])
                vertices.append((ra, dec))
            if stroke:
                strokes.append(stroke)

        if vertices:
            x = y = z = 0.0
            for ra, dec in vertices:
                r = math.radians(ra)
                d = math.radians(dec)
                x += math.cos(d) * math.cos(r)
                y += math.cos(d) * math.sin(r)
                z += math.sin(d)
            center_ra = math.degrees(math.atan2(y, x)) % 360.0
            center_dec = math.degrees(math.atan2(z, math.hypot(x, y)))
        else:
            point = (feature.get("geometry") or {}).get("coordinates") or [0, 0]
            center_ra = float(point[0]) % 360.0
            center_dec = float(point[1])

        result.append(
            {
                "id": f"constellation/{tail}",
                "name": name,
                "ra": round(center_ra, 4),
                "dec": round(center_dec, 4),
                "label_ra": round(center_ra, 4),
                "label_dec": round(center_dec, 4),
                "strokes": strokes,
            }
        )
    result.sort(key=lambda c: c["id"])
    return result


def parse_jpl_elements(src):
    path = src / "jpl-sat-elem.html"
    if not path.exists():
        return {}
    text = path.read_text(encoding="utf-8", errors="ignore")
    tables = re.findall(r"<table.*?</table>", text, re.S)
    if not tables:
        return {}
    elements = {}
    for tr in re.findall(r"<tr.*?</tr>", tables[0], re.S):
        cells = [
            html.unescape(re.sub(r"<[^>]+>", "", cell)).strip()
            for cell in re.findall(r"<t[hd].*?</t[hd]>", tr, re.S)
        ]
        if len(cells) < 20 or not cells[0].isdigit():
            continue
        satellite = cells[2].strip().lower()
        if satellite not in MOON_PARENTS:
            continue

        def num(idx, default=0.0):
            match = re.search(r"[-+]?\d+(?:\.\d+)?", cells[idx].replace(",", ""))
            return float(match.group(0)) if match else default

        parent = cells[1].strip().lower()
        pole_ra = cells[16].strip()
        pole_dec = cells[17].strip()
        if pole_ra and pole_dec:
            pole_ra_val, pole_dec_val = num(16), num(17)
        else:
            pole_ra_val, pole_dec_val = PARENT_POLES.get(parent, (0.0, 90.0))
        elements[satellite] = {
            "a": num(7),
            "e": num(8),
            "omega": num(9),
            "m": num(10),
            "i": num(11),
            "node": num(12),
            "P": num(13),
            "poleRa": pole_ra_val,
            "poleDec": pole_dec_val,
            "epochJd": 2451545.0,
        }
    return elements


def build_registry(src):
    elements = parse_jpl_elements(src)
    registry = {}
    for oid, kind, name in PLANETS:
        entry = {"type": kind, "name": name}
        if oid == "planet/jupiter":
            entry["seeAlso"] = ["moon/io", "moon/europa", "moon/ganymede", "moon/callisto"]
        elif oid == "planet/mars":
            entry["seeAlso"] = ["moon/phobos", "moon/deimos"]
        elif oid == "planet/saturn":
            entry["seeAlso"] = ["moon/titan", "moon/rhea", "moon/tethys", "moon/dione", "moon/iapetus"]
        elif oid == "planet/uranus":
            entry["seeAlso"] = ["moon/titania", "moon/oberon", "moon/ariel", "moon/umbriel"]
        elif oid == "planet/neptune":
            entry["seeAlso"] = ["moon/triton"]
        elif oid == "planet/pluto":
            entry["seeAlso"] = []
        registry[oid] = entry

    siblings = {}
    for moon, parent in MOON_PARENTS.items():
        siblings.setdefault(parent, []).append(moon)
    for moon, parent in MOON_PARENTS.items():
        name = moon.capitalize()
        see_also = [f"planet/{parent}"] + [
            f"moon/{other}" for other in siblings[parent] if other != moon
        ]
        entry = {"type": "moon", "name": name, "parent": parent, "seeAlso": see_also}
        if moon in elements:
            entry["elements"] = elements[moon]
        registry[f"moon/{moon}"] = entry

    for oid, meta in SHOWERS.items():
        entry = {
            "type": "meteor_shower",
            "name": meta["name"],
            "ra": meta["ra"],
            "dec": meta["dec"],
            "searchFov": 45.0,
            "activity": meta["activity"],
            "seeAlso": meta["seeAlso"],
        }
        registry[oid] = entry
    return registry


def main():
    args = parse_args()
    src = args.src
    OUT.mkdir(parents=True, exist_ok=True)

    constellations_raw, lines, genitives = read_d3(src)
    full, bright = build_stars(src, genitives)
    dso = build_dso(src)
    constellations = build_constellations(constellations_raw, lines)
    registry = build_registry(src)

    write_json("stars.full.json", full)
    write_json("stars.bright.json", bright)
    write_json("dso.json", dso)
    write_json(
        "constellations.json",
        {"culture": "iau", "constellations": constellations},
    )
    write_json("types.json", {"types": TYPES})
    write_json("objects.json", {"objects": registry, "media": build_media()})

    print(
        "wrote "
        f"full={len(full)} bright={len(bright)} dso={len(dso)} "
        f"constellations={len(constellations)} types={len(TYPES)} "
        f"objects={len(registry)} to {OUT}"
    )


if __name__ == "__main__":
    main()
