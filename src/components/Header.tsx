import { NavLink } from "react-router";
import { CloudSun, Telescope } from "lucide-react";
import { useAppTheme } from "@/context/ThemeContext";

export default function Header() {
  const { theme } = useAppTheme();
  const isAstronomy = theme === "astronomy";

  return (
    <header className="border-base-content/10 border-b pb-6">
      <div className="flex flex-col items-center gap-3">
        <h1
          className={`text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight transition-colors duration-150 ${
            isAstronomy ? "text-accent" : "text-primary"
          }`}
          style={{ fontFamily: "'Outfit', sans-serif" }}
        >
          Drizzle
        </h1>
        <p
          key={isAstronomy ? "astronomy" : "weather"}
          className="text-base-content/60 w-full px-2 text-center text-xs transition-colors duration-150 sm:text-sm"
        >
          {isAstronomy
            ? "Explore the cosmos & celestial events"
            : "Real-time weather updates and forecasts"}
        </p>
        <nav aria-label="Primary" className="tabs tabs-box mt-2">
          <NavLink
            to="/"
            end
            className={({ isActive }) => `tab gap-1.5 ${isActive ? "tab-active" : ""}`}
          >
            <CloudSun size={16} />
            Weather
          </NavLink>
          <NavLink
            to="/astronomy/overview"
            className={({ isActive }) => `tab gap-1.5 ${isActive ? "tab-active" : ""}`}
          >
            <Telescope size={16} />
            Astronomy
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
