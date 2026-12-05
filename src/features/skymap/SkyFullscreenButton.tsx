import { Maximize2, Minimize2 } from "lucide-react";

interface SkyFullscreenButtonProps {
  active: boolean;
  onToggle: () => void;
}

/** Bottom-right control shared by both sky views. */
export default function SkyFullscreenButton({
  active,
  onToggle,
}: SkyFullscreenButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      aria-pressed={active}
      aria-label={active ? "Exit full screen" : "Enter full screen"}
      title={active ? "Exit full screen" : "Full screen"}
      className="absolute right-3 bottom-3 z-30 inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-base-content/20 bg-base-100 px-3 text-xs font-medium text-base-content transition-colors hover:bg-base-300 active:scale-95"
    >
      {active ? (
        <Minimize2 className="h-3.5 w-3.5" />
      ) : (
        <Maximize2 className="h-3.5 w-3.5" />
      )}
      <span className="hidden sm:inline">
        {active ? "Exit full screen" : "Full screen"}
      </span>
    </button>
  );
}
