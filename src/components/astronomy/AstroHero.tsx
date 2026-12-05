import { Telescope } from "lucide-react";

const stars = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  top: `${Math.random() * 100}%`,
  left: `${Math.random() * 100}%`,
  size: Math.random() * 1.6 + 1,
  delay: `${Math.random() * 4}s`,
  duration: `${2 + Math.random() * 3}s`,
}));

export function StarField() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60">
      {stars.map((s) => (
        <span
          key={s.id}
          className="animate-twinkle absolute rounded-full bg-base-content"
          style={{
            top: s.top,
            left: s.left,
            width: s.size,
            height: s.size,
            animationDelay: s.delay,
            animationDuration: s.duration,
          }}
        />
      ))}
    </div>
  );
}

export default function AstroHero() {
  return (
    <div className="hero relative overflow-hidden rounded-box border border-base-content/10 bg-base-200 px-6 py-8">
      <StarField />

      <div className="hero-content relative z-10 flex-col text-center">
        <div className="flex items-center justify-center gap-2.5">
          <Telescope className="h-7 w-7 shrink-0 text-primary" aria-hidden="true" />
          <h2
            className="text-2xl font-bold tracking-tight text-primary sm:text-3xl"
            style={{ fontFamily: "'Outfit', sans-serif" }}
          >
            Astronomy
          </h2>
        </div>
        <p className="mt-1.5 max-w-md text-xs sm:text-sm text-base-content/70">
          Real-time celestial calculations for your location — sun, moon & planets.
        </p>
      </div>
    </div>
  );
}
