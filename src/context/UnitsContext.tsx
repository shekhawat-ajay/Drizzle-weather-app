import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { UnitSystem, UnitsContextType } from "@/types/units";

const STORAGE_KEY = "drizzle-units";

/**
 * Units are coupled: metric → °C + km/h + mm
 *                  imperial → °F + mph + in
 * Future: split into independent toggles if needed (temp, wind, precip).
 */
function getStoredUnits(): UnitSystem {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "imperial") return "imperial";
  } catch {
    // SSR or storage unavailable
  }
  return "metric";
}

const UnitsContext = createContext<UnitsContextType>({
  units: "metric",
  setUnits: () => {},
});

export function UnitsProvider({ children }: { children: React.ReactNode }) {
  const [units, setUnitsState] = useState<UnitSystem>(getStoredUnits);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, units);
    } catch {
      // storage unavailable
    }
  }, [units]);

  const setUnits = useCallback<UnitsContextType["setUnits"]>((value) => {
    setUnitsState((prev) => (typeof value === "function" ? value(prev) : value));
  }, []);

  const value = useMemo(() => ({ units, setUnits }), [units, setUnits]);

  return (
    <UnitsContext.Provider value={value}>
      {children}
    </UnitsContext.Provider>
  );
}

export function useUnits() {
  return useContext(UnitsContext);
}
