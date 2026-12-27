import { Bell, BellOff } from "lucide-react";
import usePushAlerts from "@/hooks/usePushAlerts";
import { useContext } from "react";
import { LocationContext } from "@/context/LocationContext";
import type { ResultType } from "@/schema/location";

const BLOCKED_HELP_ID = "push-alerts-blocked-help";

export default function PushAlertsToggle() {
  const { location } = useContext(LocationContext) as unknown as { location: ResultType };
  const { enabled, permission, toggle } = usePushAlerts(location.latitude, location.longitude, location.timezone);

  const supported = "Notification" in window;
  const denied = supported && permission === "denied";
  let label = "Enable alerts";
  let title = "Enable push alerts for severe weather, ISS and meteors";
  if (!supported) {
    label = "Not supported";
    title = "Push notifications are not available in this browser";
  } else if (denied) {
    label = "Blocked";
    title = "Notifications are blocked. Allow them in your browser's site settings.";
  } else if (enabled) {
    label = "Alerts on";
    title = "Disable push alerts for severe weather, ISS and meteors";
  }

  return (
    <div className="flex items-center justify-center gap-2">
      <button
        onClick={toggle}
        disabled={!supported || denied}
        title={title}
        aria-pressed={supported ? enabled : undefined}
        aria-describedby={denied ? BLOCKED_HELP_ID : undefined}
        className={`btn btn-sm btn-ghost min-h-11 w-[8.25rem] justify-center whitespace-nowrap ${
          enabled ? "text-primary" : ""
        }`}
      >
        {enabled ? (
          <Bell size={14} aria-hidden="true" />
        ) : (
          <BellOff size={14} aria-hidden="true" />
        )}
        {label}
      </button>
      {/* The blocked explanation is always present for assistive tech, and the
          button title explains the disabled state visually, so permission state
          changes do not add a wrapping line or move the controls row. */}
      <span id={BLOCKED_HELP_ID} className="sr-only">
        Allow notifications in browser settings.
      </span>
    </div>
  );
}
