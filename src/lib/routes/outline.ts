import { processRouteForDisplay } from "./display-geometry";
import type { RoutePoint } from "./gpx";

export const outlineBox = "0 0 144 100";

export function routeOutline(raw: RoutePoint[][]) {
  // Bound the work of simplifying large phone tracks. Keep both ends of every gap.
  const count = raw.reduce((sum, segment) => sum + segment.length, 0);
  const step = Math.ceil(count / 4000);
  const sampled =
    step > 1
      ? raw.map((segment) =>
          segment.filter((_, i) => i % step === 0 || i === segment.length - 1),
        )
      : raw;
  const segments = processRouteForDisplay(sampled, 144).filter(
    (s) => s.length >= 2,
  );
  if (!segments.length) return null;

  const points = segments.flat();
  const lng = points.map((p) => p.lng);
  const lat = points.map((p) => p.lat);
  const west = Math.min(...lng),
    east = Math.max(...lng);
  const south = Math.min(...lat),
    north = Math.max(...lat);
  const midLat = (north + south) / 2;
  const correction = Math.cos((midLat * Math.PI) / 180);
  // North up, with the same physical scale on both axes and room for the marker.
  const scale = Math.min(
    128 / ((east - west) * correction),
    84 / (north - south),
  );
  if (!Number.isFinite(scale)) return null;
  const round = (n: number) => Math.round(n * 10) / 10;
  const project = (p: RoutePoint) => [
    round(72 + (p.lng - (west + east) / 2) * correction * scale),
    round(50 + (midLat - p.lat) * scale),
  ];
  const d = segments
    .map((segment) => "M" + segment.map(project).join("L"))
    .join("");
  const [x, y] = project(points[0]);
  return { d, x, y };
}
