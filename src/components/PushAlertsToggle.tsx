import { Bell, BellOff } from "lucide-react";
import usePushAlerts from "@/hooks/usePushAlerts";
import { useContext } from "react";
import { LocationContext } from "@/context/LocationContext";
import type { ResultType } from "@/schema/location";

export default function PushAlertsToggle() {
  const { location } = useContext(LocationContext) as unknown as { location: ResultType };
  const { enabled, permission, toggle } = usePushAlerts(location.latitude, location.longitude, location.timezone);

  if (!("Notification" in window)) {
    return (
      <p className="text-base-content/60 flex items-center gap-1.5 text-xs">
        <BellOff size={14} />
        Alerts not supported in this browser
      </p>
    );
  }

  if (permission === "denied") {
    return (
      <p className="text-base-content/60 flex items-center gap-1.5 text-xs">
        <BellOff size={14} />
        Notifications blocked. Allow them in your browser settings.
      </p>
    );
  }

  return (
    <button
      onClick={toggle}
      title={enabled ? "Disable push alerts for severe weather, ISS and meteors" : "Enable push alerts for severe weather, ISS and meteors"}
      className={`btn btn-sm btn-ghost min-h-11 ${enabled ? "text-primary" : ""}`}
      aria-pressed={enabled}
    >
      {enabled ? <Bell size={14} /> : <BellOff size={14} />}
      {enabled ? "Alerts on" : "Enable alerts"}
    </button>
  );
}
