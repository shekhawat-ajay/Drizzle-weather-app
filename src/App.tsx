import { use, useEffect, useRef, useState, Suspense, useMemo, type ComponentType } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router";
import { ThemeProvider, useAppTheme } from "@/context/ThemeContext";
import { UnitsProvider, useUnits } from "@/context/UnitsContext";
import SearchBox from "@/components/SearchBox";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ErrorBoundary from "@/components/ErrorBoundary";
import FavoritesBar from "@/components/FavoritesBar";
import PushAlertsToggle from "@/components/PushAlertsToggle";
import { ResultType } from "@/schema/location";
import { LocationContext } from "@/context/LocationContext";
import { FavoritesProvider } from "@/context/FavoritesContext";

type PageModule = { default: ComponentType };

const PAGE_LOADERS = {
  weather: () => import("@/pages/WeatherPage.tsx"),
  compare: () => import("@/pages/ComparePage.tsx"),
  astronomy: () => import("@/pages/AstronomyPage.tsx"),
  overview: () => import("@/pages/OverviewPage.tsx"),
  upcoming: () => import("@/pages/UpcomingPage.tsx"),
  skymap: () => import("@/pages/SkyMapPage.tsx"),
  sun: () => import("@/pages/SunPage.tsx"),
  moon: () => import("@/pages/MoonPage.tsx"),
  planet: () => import("@/pages/PlanetPage.tsx"),
  iss: () => import("@/pages/ISSPage.tsx"),
  notFound: () => import("@/pages/NotFoundPage.tsx"),
} satisfies Record<string, () => Promise<PageModule>>;

type PageName = keyof typeof PAGE_LOADERS;

const pageCache = new Map<PageName, Promise<PageModule>>();
const resolvedPages = new Map<PageName, ComponentType>();

function loadPage(name: PageName): Promise<PageModule> {
  let promise = pageCache.get(name);
  if (!promise) {
    promise = PAGE_LOADERS[name]().then((module) => {
      resolvedPages.set(name, module.default);
      return module;
    });
    pageCache.set(name, promise);
  }
  return promise;
}

/**
 * Async route element that resolves its module in an effect rather than
 * suspending. React 19.0 + StrictMode can drop the retry for a lazy route
 * whose module resolves while the boundary is committing, leaving the
 * Suspense fallback on screen forever. Loading in an effect avoids that race
 * while keeping per-route code splitting.
 */
function AsyncRoute({ name }: { name: PageName }) {
  const [loaded, setLoaded] = useState<{
    name: PageName;
    Component: ComponentType;
  } | null>(() => {
    const Component = resolvedPages.get(name);
    return Component ? { name, Component } : null;
  });

  useEffect(() => {
    let alive = true;
    const cached = resolvedPages.get(name);
    if (cached) {
      setLoaded({ name, Component: cached });
      return () => {
        alive = false;
      };
    }
    loadPage(name).then((module) => {
      if (alive) setLoaded({ name, Component: module.default });
    });
    return () => {
      alive = false;
    };
  }, [name]);

  // Never render the previous route's component with the new route's params:
  // e.g. /astronomy/:planet -> /astronomy/moon would briefly mount PlanetPage
  // under the "moon" param and redirect to /404. Show the fallback until the
  // newly matched module is ready.
  const Component =
    loaded?.name === name ? loaded.Component : (resolvedPages.get(name) ?? null);

  return Component ? <Component /> : <PageFallback />;
}

function PageFallback() {
  // A route shell, not a whole page: real content grows into place after its
  // module loads, so over-promising height here only causes a collapse. The 70vh
  // floor keeps the document taller than the viewport, so the footer never gets
  // pushed back into view when the real page arrives.
  return (
    <div className="grid min-h-[70vh] grid-cols-12 content-start gap-4">
      <div className="rounded-box skeleton col-span-12 h-40 opacity-60" />
      <div className="rounded-field skeleton col-span-12 h-12 opacity-40" />
      <div className="rounded-box skeleton col-span-12 h-64 opacity-50" />
    </div>
  );
}

function UnitsToggle({ hidden }: { hidden?: boolean }) {
  const { units, setUnits } = useUnits();
  const isImperial = units === "imperial";

  // Keep the control's footprint on astronomy routes so switching pages never
  // reflows the centered clock/push-alert row. Visibility:hidden also removes it
  // from the accessibility tree and tab order.
  return (
    <label
      aria-hidden={hidden || undefined}
      className={`bg-base-200 border-base-content/10 flex min-h-11 items-center gap-1.5 rounded-lg border px-2.5 py-2 cursor-pointer select-none ${
        hidden ? "invisible" : ""
      }`}
      title="Toggle °C/°F, also switches wind (km/h/mph) and precip (mm/in)"
    >
      <span
        className={`text-xs font-medium transition-colors duration-150 ${
          !isImperial ? "text-primary" : "text-base-content/60"
        }`}
      >
        °C
      </span>
      <input
        type="checkbox"
        className="toggle toggle-sm toggle-primary cursor-pointer"
        checked={isImperial}
        disabled={hidden}
        tabIndex={hidden ? -1 : undefined}
        onChange={() => setUnits(isImperial ? "metric" : "imperial")}
        aria-label="Toggle temperature units (also switches wind and precipitation units)"
      />
      <span
        className={`text-xs font-medium transition-colors duration-150 ${
          isImperial ? "text-primary" : "text-base-content/60"
        }`}
      >
        °F
      </span>
    </label>
  );
}

function LocationClock({ timezone }: { timezone: string }) {
  const [time, setTime] = useState(() => formatClock(timezone));

  useEffect(() => {
    setTime(formatClock(timezone));
    const id = setInterval(() => setTime(formatClock(timezone)), 1000);
    return () => clearInterval(id);
  }, [timezone]);

  return (
    <div className="bg-base-200 border-base-content/10 flex min-h-11 items-center rounded-lg border px-2.5 py-2">
      <span className="text-base-content/70 font-mono text-xs tabular-nums">
        {time}
      </span>
    </div>
  );
}

function formatClock(tz: string): string {
  return new Date().toLocaleTimeString("en-US", {
    timeZone: tz,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
}

function SearchRow() {
  const { theme } = useAppTheme();
  const { location } = use(LocationContext)!;
  const isWeather = theme === "weather";

  return (
    <div className="mt-6 mb-6 flex flex-col items-center gap-3">
      <div className="w-full max-w-lg">
        <SearchBox />
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-center gap-2">
        <LocationClock timezone={location.timezone ?? "UTC"} />
        <UnitsToggle hidden={!isWeather} />
        <PushAlertsToggle />
      </div>
    </div>
  );
}

const STORAGE_KEY_LOCATION = "drizzle-location";

const DEFAULT_LOCATION: ResultType = {
  id: 1273294,
  name: "Doodwa",
  latitude: 28.45860854303801,
  longitude: 75.73679191792027,
  admin1: "Rajasthan",
  country: "India",
  countryCode: "IN",
  timezone: "Asia/Kolkata",
};

function getStoredLocation(): ResultType {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_LOCATION);
    if (raw) {
      const parsed = JSON.parse(raw) as ResultType;
      if (typeof parsed.latitude === "number" && typeof parsed.longitude === "number" && parsed.name) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_LOCATION;
}

function App() {
  const [location, setLocation] = useState<ResultType>(() => getStoredLocation());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LOCATION, JSON.stringify(location));
    } catch {
      // ignore
    }
  }, [location]);

  const locationValue = useMemo(() => ({ location, setLocation }), [location]);

  return (
    <LocationContext.Provider value={locationValue}>
      <FavoritesProvider>
        <ThemeProvider>
          <UnitsProvider>
            <div className="animate-fade-in mx-auto max-w-4xl px-4 py-6">
              <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 btn btn-sm btn-primary"
              >
                Skip to content
              </a>
              <Header />
              <SearchRow />
              <FavoritesBar />
              <main id="main-content" tabIndex={-1}>
                <RouteContent />
              </main>
              <Footer />
            </div>
          </UnitsProvider>
        </ThemeProvider>
      </FavoritesProvider>
    </LocationContext.Provider>
  );
}

/**
 * Weather ↔ Astronomy is a page swap, so it gets one opacity entrance. A new key
 * per page restarts that entrance; switching astronomy sub-tabs keeps the key and
 * does not animate, because tab content is read, not waited on. The first load is
 * left alone — the shell already fades in, and doubling that only delays it.
 */
function RouteContent() {
  const { pathname } = useLocation();
  const page = pathname.startsWith("/astronomy")
    ? "astronomy"
    : pathname.startsWith("/compare")
      ? "compare"
      : "weather";

  const [switched, setSwitched] = useState(false);
  const previousPage = useRef(page);
  if (previousPage.current !== page) {
    previousPage.current = page;
    setSwitched(true);
  }

  return (
    <div key={page} className={switched ? "animate-route-enter" : undefined}>
      <ErrorBoundary>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<AsyncRoute name="weather" />} />
            <Route path="/compare" element={<AsyncRoute name="compare" />} />
            <Route path="/astronomy" element={<AsyncRoute name="astronomy" />}>
              <Route index element={<Navigate to="overview" replace />} />
              <Route path="overview" element={<AsyncRoute name="overview" />} />
              <Route path="upcoming" element={<AsyncRoute name="upcoming" />} />
              <Route path="skymap" element={<AsyncRoute name="skymap" />} />
              <Route path="sun" element={<AsyncRoute name="sun" />} />
              <Route path="moon" element={<AsyncRoute name="moon" />} />
              <Route path="iss" element={<AsyncRoute name="iss" />} />
              <Route path=":planet" element={<AsyncRoute name="planet" />} />
            </Route>
            <Route path="/404" element={<AsyncRoute name="notFound" />} />
            <Route path="*" element={<AsyncRoute name="notFound" />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

export default App;
