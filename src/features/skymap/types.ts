export interface SkyStar {
  id: string;
  ra: number;
  dec: number;
  mag: number;
  name: string;
  names?: string[];
  designations?: string[];
}

export interface SkyDso {
  id: string;
  ra: number;
  dec: number;
  mag: number | null;
  type: string;
  desig: string;
  name: string;
  names?: string[];
  designations?: string[];
  sizeArcmin?: number;
}

export interface SkyConstellation {
  id: string;
  name?: string;
  ra: number;
  dec: number;
  label_ra: number;
  label_dec: number;
  strokes: Array<Array<[number, number]>>;
}

export interface SkyType {
  code: string;
  parent: string | null;
  name: string;
}

export interface MeteorActivity {
  from: string | null;
  peak: string | null;
  to: string | null;
  peakZhr: number | null;
}

export interface SkyShower {
  id: string;
  name: string;
  ra: number;
  dec: number;
  activity: MeteorActivity;
}

/** Which catalog layers are drawn in the sky views. */
export interface SkyLayers {
  stars: boolean;
  constellations: boolean;
  dso: boolean;
  solarSystem: boolean;
  grid: boolean;
  horizon: boolean;
  ecliptic: boolean;
  meteors: boolean;
}

export const DEFAULT_SKY_LAYERS: SkyLayers = {
  stars: true,
  constellations: true,
  dso: true,
  solarSystem: true,
  grid: false,
  horizon: true,
  ecliptic: false,
  meteors: true,
};

export interface SkyObjectEntry {
  type: string;
  name: string;
  ra?: number;
  dec?: number;
  searchFov?: number;
  activity?: MeteorActivity;
  seeAlso?: string[];
}

export interface SkyObjectRegistry {
  objects: Record<string, SkyObjectEntry>;
}
