import { createContext, useContext, useMemo } from "react";
import { useLocation } from "react-router";

import type { AppTheme, ThemeContextType } from "@/types/theme";

const ThemeContext = createContext<ThemeContextType>({ theme: "weather" });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();

  const theme: AppTheme = useMemo(() => {
    if (pathname.startsWith("/astronomy")) return "astronomy";
    return "weather";
  }, [pathname]);

  const value = useMemo(() => ({ theme }), [theme]);

  return (
    <ThemeContext.Provider value={value}>
      <div data-app-theme={theme}>{children}</div>
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
