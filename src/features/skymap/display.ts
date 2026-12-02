const DSO_TYPE_LABELS: Record<string, string> = {
  "cluster.globular": "Globular cluster",
  "cluster.open": "Open cluster",
  "galaxy.spiral": "Spiral galaxy",
  "galaxy.elliptical": "Elliptical galaxy",
  "galaxy.lenticular": "Lenticular galaxy",
  "galaxy.irregular": "Irregular galaxy",
  "galaxy.radio": "Radio galaxy",
  "galaxy.dwarf": "Dwarf galaxy",
  "nebula.planetary": "Planetary nebula",
  "nebula.diffuse": "Diffuse nebula",
  "nebula.emission": "Emission nebula",
  "nebula.supernova_remnant": "Supernova remnant",
  black_hole: "Black hole",
  asterism: "Asterism",
  star_cloud: "Star cloud",
  "star.nova": "Nova",
  "star.double": "Double star",
  other: "Deep-sky object",
};

const CONSTELLATION_DISPLAY: Record<string, string> = {
  bootes: "Boötes",
};

export function constellationName(id: string, name?: string): string {
  const tail = id.split("/").pop() ?? id;
  const override = CONSTELLATION_DISPLAY[tail];
  if (override) return override;
  if (name) return name;
  return tail
    .split(/[_-]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function dsoTypeLabel(type: string): string {
  const mapped = DSO_TYPE_LABELS[type];
  if (mapped) return mapped;
  const [group = "", sub = ""] = type.split(".");
  const g = group ? group.charAt(0).toUpperCase() + group.slice(1) : "Object";
  const s = sub.replace(/_/g, " ");
  return s ? `${s.charAt(0).toUpperCase()}${s.slice(1)} ${g.toLowerCase()}` : g;
}

export function titleCase(value: string): string {
  return value.replace(/\b\w/g, (c) => c.toUpperCase());
}

// Bright stars without a proper name still carry a J2000 designation
// (e.g. "star/j051648+460036"); show that instead of "Unnamed star".
export function starLabel(name: string, id: string): string {
  if (name) return name;
  const tail = id.split("/").pop();
  return tail ? tail.toUpperCase() : "Star";
}
