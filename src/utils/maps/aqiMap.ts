/**
 * AQI category → semantic data-encoding utilities.
 * Based on CPCB IND-AQI color scheme; the band tokens live in `src/index.css`
 * and stay identical across the weather/astronomy UI themes.
 */

type NaqiCategoryStyle = {
  textColor: string;
  bgColor: string;
  borderColor: string;
  dotColor: string;
};

export function getNaqiCategoryStyle(category: string): NaqiCategoryStyle {
  switch (category) {
    case "Good":
      return {
        textColor: "text-aqi-good",
        bgColor: "bg-aqi-good/10",
        borderColor: "border-aqi-good/20",
        dotColor: "bg-aqi-good",
      };
    case "Satisfactory":
      return {
        textColor: "text-aqi-fair",
        bgColor: "bg-aqi-fair/10",
        borderColor: "border-aqi-fair/20",
        dotColor: "bg-aqi-fair",
      };
    case "Moderate":
      return {
        textColor: "text-aqi-moderate",
        bgColor: "bg-aqi-moderate/10",
        borderColor: "border-aqi-moderate/20",
        dotColor: "bg-aqi-moderate",
      };
    case "Poor":
      return {
        textColor: "text-aqi-poor",
        bgColor: "bg-aqi-poor/10",
        borderColor: "border-aqi-poor/20",
        dotColor: "bg-aqi-poor",
      };
    case "Very Poor":
      return {
        textColor: "text-aqi-very-poor",
        bgColor: "bg-aqi-very-poor/10",
        borderColor: "border-aqi-very-poor/20",
        dotColor: "bg-aqi-very-poor",
      };
    case "Severe":
      return {
        textColor: "text-aqi-severe",
        bgColor: "bg-aqi-severe/10",
        borderColor: "border-aqi-severe/20",
        dotColor: "bg-aqi-severe",
      };
    default:
      return {
        textColor: "text-base-content/60",
        bgColor: "bg-base-300",
        borderColor: "border-base-content/10",
        dotColor: "bg-base-content/30",
      };
  }
}

/** European AQI category style (0–20 Good … 100+ Extremely Poor) */
export function getEuAqiCategory(aqi: number): {
  label: string;
  textColor: string;
} {
  if (aqi <= 20) return { label: "Good", textColor: "text-aqi-good" };
  if (aqi <= 40) return { label: "Fair", textColor: "text-aqi-fair" };
  if (aqi <= 60) return { label: "Moderate", textColor: "text-aqi-moderate" };
  if (aqi <= 80) return { label: "Poor", textColor: "text-aqi-poor" };
  if (aqi <= 100) return { label: "Very Poor", textColor: "text-aqi-very-poor" };
  return { label: "Extremely Poor", textColor: "text-aqi-severe" };
}

/** US AQI category style (0–50 Good … 301–500 Hazardous) */
export function getUsAqiCategory(aqi: number): {
  label: string;
  textColor: string;
} {
  if (aqi <= 50) return { label: "Good", textColor: "text-aqi-good" };
  if (aqi <= 100) return { label: "Moderate", textColor: "text-aqi-moderate" };
  if (aqi <= 150)
    return { label: "Unhealthy (SG)", textColor: "text-aqi-poor" };
  if (aqi <= 200) return { label: "Unhealthy", textColor: "text-aqi-very-poor" };
  if (aqi <= 300)
    return { label: "Very Unhealthy", textColor: "text-aqi-hazardous" };
  return { label: "Hazardous", textColor: "text-aqi-severe" };
}
