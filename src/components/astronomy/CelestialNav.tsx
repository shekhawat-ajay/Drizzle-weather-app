import { ChevronDown } from "lucide-react";
import { NavLink, useLocation } from "react-router";
import CelestialIcon from "@/components/astronomy/CelestialIcon";

const PRIMARY = [
  { name: "Overview", path: "/astronomy/overview" },
  { name: "Sky Map", path: "/astronomy/skymap" },
  { name: "Sun", path: "/astronomy/sun" },
  { name: "Moon", path: "/astronomy/moon" },
];

const PLANETS = [
  { name: "Mercury", path: "/astronomy/mercury" },
  { name: "Venus", path: "/astronomy/venus" },
  { name: "Mars", path: "/astronomy/mars" },
  { name: "Jupiter", path: "/astronomy/jupiter" },
  { name: "Saturn", path: "/astronomy/saturn" },
  { name: "Uranus", path: "/astronomy/uranus" },
  { name: "Neptune", path: "/astronomy/neptune" },
];

const ISS = { name: "ISS", path: "/astronomy/iss" };

function tabClass({ isActive }: { isActive: boolean }) {
  return `tab min-h-11 gap-1.5 ${isActive ? "tab-active" : ""}`;
}

export default function CelestialNav() {
  const { pathname } = useLocation();
  const planetsActive = PLANETS.some((planet) => pathname === planet.path);

  return (
    <nav
      aria-label="Astronomy sections"
      className="tabs tabs-box mx-auto flex max-w-full flex-wrap justify-center"
    >
      {PRIMARY.map((tab) => (
        <NavLink
          key={tab.name}
          to={tab.path}
          end={tab.name === "Overview"}
          className={tabClass}
        >
          <CelestialIcon name={tab.name} size={14} />
          {tab.name}
        </NavLink>
      ))}

      <div className="dropdown">
        <button
          type="button"
          tabIndex={0}
          aria-haspopup="menu"
          className={`tab min-h-11 gap-1.5 ${planetsActive ? "tab-active" : ""}`}
        >
          <CelestialIcon name="saturn" size={14} />
          Planets
          <ChevronDown size={12} aria-hidden="true" />
        </button>
        <ul
          tabIndex={0}
          className="dropdown-content menu bg-base-200 border-base-content/10 z-[100] mt-1 w-44 rounded-box border p-2 shadow-lg"
        >
          {PLANETS.map((planet) => (
            <li key={planet.name}>
              <NavLink
                to={planet.path}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                <CelestialIcon name={planet.name} size={15} />
                {planet.name}
              </NavLink>
            </li>
          ))}
        </ul>
      </div>

      <NavLink to={ISS.path} className={tabClass}>
        <CelestialIcon name={ISS.name} size={14} />
        {ISS.name}
      </NavLink>
    </nav>
  );
}
