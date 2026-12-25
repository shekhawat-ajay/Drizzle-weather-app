import type { ElementType } from "react";

export type AlertKind = "info" | "warning" | "error" | "success";

export type AlertTag =
  | "storm"
  | "fog"
  | "rain"
  | "wind"
  | "snow"
  | "ice"
  | "drizzle"
  | "aqi"
  | "pressure"
  | "overcast"
  | "muggy"
  | "heat"
  | "cold"
  | "uv"
  | "swing"
  | "sun";

export type Alert = {
  icon: ElementType;
  text: string;
  kind: AlertKind;
  priority: number;
  tag: AlertTag;
};

export const KIND_ALERT: Record<AlertKind, string> = {
  error: "alert-error",
  warning: "alert-warning",
  info: "alert-info",
  success: "alert-success",
};

export const KIND_META: Record<AlertKind, string> = {
  error: "Severe",
  warning: "Warning",
  info: "Notice",
  success: "Good",
};

export const KIND_BADGE: Record<AlertKind, string> = {
  error: "badge-error",
  warning: "badge-warning",
  info: "badge-info",
  success: "badge-success",
};

export const KIND_CHIP: Record<AlertKind, string> = {
  error: "bg-error/15 text-error",
  warning: "bg-warning/15 text-warning",
  info: "bg-info/15 text-info",
  success: "bg-success/15 text-success",
};

export const KIND_TEXT: Record<AlertKind, string> = {
  error: "text-error",
  warning: "text-warning",
  info: "text-info",
  success: "text-success",
};
