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
