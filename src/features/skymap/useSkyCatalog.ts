import useSWR from "swr";
import { fetcher } from "@/utils/api/apiDataFetcher";
import type {
  SkyConstellation,
  SkyDso,
  SkyObjectRegistry,
  SkyShower,
  SkyStar,
} from "./types";

interface SkyCatalog {
  bright: SkyStar[];
  full: SkyStar[] | null;
  dso: SkyDso[];
  constellations: SkyConstellation[];
  showers: SkyShower[];
  registry: SkyObjectRegistry | null;
  loading: boolean;
  error: string | null;
}

interface CatalogData {
  bright: SkyStar[];
  dso: SkyDso[];
  constellations: SkyConstellation[];
  showers: SkyShower[];
  registry: SkyObjectRegistry;
}

const BASE = import.meta.env.BASE_URL;
const CATALOG_KEY = [
  `${BASE}data/skymap/stars.bright.json`,
  `${BASE}data/skymap/dso.json`,
  `${BASE}data/skymap/constellations.json`,
  `${BASE}data/skymap/objects.json`,
] as const;

const STATIC_OPTIONS = {
  revalidateOnFocus: false,
  revalidateOnReconnect: false,
  dedupingInterval: 3600_000,
} as const;

function showersFromRegistry(registry: SkyObjectRegistry): SkyShower[] {
  const showers: SkyShower[] = [];
  for (const [id, object] of Object.entries(registry.objects ?? {})) {
    if (
      object.type !== "meteor_shower" ||
      typeof object.ra !== "number" ||
      typeof object.dec !== "number"
    ) {
      continue;
    }
    showers.push({
      id,
      name: object.name,
      ra: object.ra,
      dec: object.dec,
      activity: object.activity ?? {
        from: null,
        peak: null,
        to: null,
        peakZhr: null,
      },
    });
  }
  return showers.sort((a, b) => a.name.localeCompare(b.name));
}

async function loadCatalog(): Promise<CatalogData> {
  const [brightUrl, dsoUrl, constellationsUrl, objectsUrl] = CATALOG_KEY;
  const [b, d, c, o] = await Promise.all([
    fetcher(brightUrl),
    fetcher(dsoUrl),
    fetcher(constellationsUrl),
    fetcher(objectsUrl),
  ]);
  return {
    bright: b as SkyStar[],
    dso: d as SkyDso[],
    constellations:
      (c as { constellations: SkyConstellation[] }).constellations ?? [],
    showers: showersFromRegistry(o as SkyObjectRegistry),
    registry: o as SkyObjectRegistry,
  };
}

export default function useSkyCatalog(): SkyCatalog {
  const { data, error } = useSWR<CatalogData>(
    CATALOG_KEY,
    loadCatalog,
    STATIC_OPTIONS,
  );

  // Stream the full catalog after the bright tier resolves (tiered loading).
  const { data: full } = useSWR(
    data ? `${BASE}data/skymap/stars.full.json` : null,
    fetcher,
    STATIC_OPTIONS,
  );

  return {
    bright: data?.bright ?? [],
    full: (full as SkyStar[] | undefined) ?? null,
    dso: data?.dso ?? [],
    constellations: data?.constellations ?? [],
    showers: data?.showers ?? [],
    registry: data?.registry ?? null,
    loading: !data && !error,
    error: error ? (error as Error).message : null,
  };
}
