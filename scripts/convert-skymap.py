"""
Regenerate weather-app/public/data/skymap/*.json from Sky Map source-data.

Source: https://github.com/sky-map-team/stardroid (stardroid-v2/source-data/)
Positions/figures are factual catalog data (public domain, via Hipparcos/Yale BSC).
Star proper names: IAU WGSN Catalog of Star Names (CC BY 4.0, credited in CREDITS.md).
Designations come from the same public-domain catalogs.

This script only copies data, never Sky Map code or prose. Sky Map's app code and
info-card text are GPLv3 and are deliberately not imported here.

Usage (from weather-app root):
  python scripts/convert-skymap.py --src <path-to-stardroid>/stardroid-v2/source-data
"""
import argparse
import csv
import json
import pathlib
import shutil

OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "data" / "skymap"

# Objects whose ids we keep in the registry (everything else is positional data
# already covered by stars.csv / dso.csv / constellations/iau.json).
REGISTRY_KINDS = {"planet", "moon", "shower"}


def parse_args():
    p = argparse.ArgumentParser()
    p.add_argument(
        "--src",
        type=pathlib.Path,
        required=True,
        help="Path to stardroid-v2/source-data directory",
    )
    return p.parse_args()


def uniq(values):
    """Case-insensitive de-dupe that keeps the first spelling."""
    out = []
    seen = set()
    for value in values:
        text = (value or "").strip()
        key = text.lower()
        if text and key not in seen:
            seen.add(key)
            out.append(text)
    return out


def read_names(base):
    """Return (english, universal) name tables keyed by object id.

    english[id]   = {"primary": str|None, "all": [str]}  (names/en.csv)
    universal[id] = [str]                                (names/universal.csv)
    """
    english = {}
    universal = {}

    en_path = base / "names" / "en.csv"
    if en_path.exists():
        with en_path.open(encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                oid = (row.get("object_id") or "").strip()
                name = (row.get("name") or "").strip()
                if not oid or not name:
                    continue
                rec = english.setdefault(oid, {"primary": None, "all": []})
                if name not in rec["all"]:
                    rec["all"].append(name)
                if (row.get("is_primary") or "0").strip() == "1" and rec["primary"] is None:
                    rec["primary"] = name

    uni_path = base / "names" / "universal.csv"
    if uni_path.exists():
        with uni_path.open(encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                oid = (row.get("object_id") or "").strip()
                name = (row.get("name") or "").strip()
                if oid and name and name not in universal.setdefault(oid, []):
                    universal[oid].append(name)

    return english, universal


def english_primary(english, oid):
    return (english.get(oid) or {}).get("primary")


def write_json(name, payload):
    path = OUT / name
    path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return path


def main():
    args = parse_args()
    base = args.src
    OUT.mkdir(parents=True, exist_ok=True)

    english, universal = read_names(base)

    # ── Stars ─────────────────────────────────────────────────────
    stars = list(csv.DictReader((base / "stars.csv").open(encoding="utf-8", newline="")))
    full = []
    for row in stars:
        oid = row["id"].strip()
        catalog_names = [n.strip() for n in (row.get("names") or "").split("|") if n.strip()]
        en = english.get(oid) or {}
        designations = uniq(universal.get(oid, []))
        primary = (
            en.get("primary")
            or (catalog_names[0] if catalog_names else "")
            or (designations[0] if designations else "")
        )
        names = uniq([primary] + list(en.get("all", [])) + catalog_names)

        star = {
            "id": oid,
            "ra": float(row["ra_deg"]),
            "dec": float(row["dec_deg"]),
            "mag": float(row["magnitude"]),
            "name": primary,
        }
        if names:
            star["names"] = names
        if designations:
            star["designations"] = designations
        full.append(star)

    bright = [s for s in full if s["mag"] <= 4.0]
    write_json("stars.full.json", full)
    write_json("stars.bright.json", bright)

    # ── Deep-sky objects ──────────────────────────────────────────
    dso_rows = list(csv.DictReader((base / "dso.csv").open(encoding="utf-8", newline="")))
    dso = []
    for row in dso_rows:
        oid = row["id"].strip()
        try:
            mag = float(row["magnitude"]) if row.get("magnitude") else None
        except ValueError:
            mag = None
        try:
            size_arcmin = float(row["size_arcmin"]) if row.get("size_arcmin") else None
        except ValueError:
            size_arcmin = None

        catalog_desig = [d.strip() for d in (row.get("designations") or "").split("|") if d.strip()]
        designations = uniq(universal.get(oid, []) + catalog_desig)
        en = english.get(oid) or {}
        catalog_names = [row.get("names") or ""]
        names = uniq(list(en.get("all", [])) + catalog_names)
        primary = en.get("primary") or (catalog_names[0].strip() if catalog_names else "")

        obj = {
            "id": oid,
            "ra": float(row["ra_deg"]),
            "dec": float(row["dec_deg"]),
            "mag": mag,
            "type": row["type"].strip(),
            "desig": catalog_desig[0] if catalog_desig else (designations[0] if designations else ""),
            "name": primary,
        }
        if names:
            obj["names"] = names
        if designations:
            obj["designations"] = designations
        if size_arcmin is not None:
            obj["sizeArcmin"] = size_arcmin
        dso.append(obj)

    write_json("dso.json", dso)

    # ── Constellations (add localized primary name) ───────────────
    iau_src = base / "constellations" / "iau.json"
    iau = json.loads(iau_src.read_text(encoding="utf-8"))
    constellations = []
    for c in iau.get("constellations", []):
        oid = c.get("id", "")
        name = english_primary(english, oid)
        if not name:
            name = oid.split("/")[-1].replace("_", " ").title()
        constellations.append({**c, "name": name})
    write_json(
        "constellations.json",
        {"culture": iau.get("culture", "iau"), "constellations": constellations},
    )

    # ── Type vocabulary (English display names only) ──────────────
    types_src = base / "types.json"
    types = json.loads(types_src.read_text(encoding="utf-8"))
    types_out = []
    for t in types.get("types", []):
        code = t.get("code", "")
        en_names = t.get("names") or {}
        types_out.append(
            {
                "code": code,
                "parent": t.get("parent"),
                "name": en_names.get("en") or code,
            }
        )
    write_json("types.json", {"types": types_out})

    # ── Object registry: solar-system bodies + meteor showers ─────
    objects_src = base / "objects.json"
    objects = json.loads(objects_src.read_text(encoding="utf-8"))
    registry = {}
    for oid, meta in (objects.get("objects") or {}).items():
        kind = oid.split("/")[0]
        if kind not in REGISTRY_KINDS:
            continue
        entry = {
            "type": meta.get("type") or ("meteor_shower" if kind == "shower" else kind),
            "name": english_primary(english, oid) or oid.split("/")[-1].replace("_", " ").title(),
        }
        if "ra" in meta:
            entry["ra"] = meta["ra"]
        if "dec" in meta:
            entry["dec"] = meta["dec"]
        if "search_fov" in meta:
            entry["searchFov"] = meta["search_fov"]
        if "activity" in meta:
            act = meta["activity"]
            entry["activity"] = {
                "from": act.get("from"),
                "peak": act.get("peak"),
                "to": act.get("to"),
                "peakZhr": act.get("peak_zhr"),
            }
        if "see_also" in meta:
            entry["seeAlso"] = meta["see_also"]
        registry[oid] = entry
    write_json("objects.json", {"objects": registry})

    print(
        "wrote "
        f"full={len(full)} bright={len(bright)} dso={len(dso)} "
        f"constellations={len(constellations)} types={len(types_out)} "
        f"objects={len(registry)} to {OUT}"
    )


if __name__ == "__main__":
    main()
