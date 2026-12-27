import {
  haversineDistanceMeters,
  addCumulativeDistances,
  calculateElevationStats,
  type ParsedRoute,
} from "./gpx";
import { normalizedRouteIdentity } from "./fingerprint";

export const kinds = {
  run: ["跑步", "Run", "#ff5d8f"],
  hike: ["徒步", "Hike", "#36d399"],
  ride: ["骑行", "Ride", "#4ca9ff"],
  travel: ["旅行", "Travel", "#8b6cff"],
  "photo-walk": ["摄影散步", "Photo walk", "#ff9d4d"],
};
export type Kind = keyof typeof kinds;
export type Track = [number, number, number | null, number | null][][];
export type Summary = {
  id: string;
  title: string;
  location: string;
  kind: Kind;
  date: string;
  distance: number;
  duration?: number;
  gain?: number;
  coordinates: { lat: number; lng: number };
};
export const idPattern = /^route-[a-f0-9]{12}$/;
export async function fingerprint(route: ParsedRoute) {
  const bytes = new TextEncoder().encode(
    JSON.stringify(normalizedRouteIdentity(route)),
  );
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return (
    "route-" +
    Array.from(new Uint8Array(hash).slice(0, 6), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("")
  );
}

export function day(iso: string) {
  return new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 10);
}

// Remove every visit inside either circle. Break the segment at each gap.
// Keep only elapsed milliseconds, never the recorded time or GPX extensions.
export function publicTrack(route: ParsedRoute, radius: number): Track {
  const result: Track = [];
  let epoch: number | undefined;
  for (const segment of route.segments) {
    let part: Track[number] = [];
    for (const p of segment) {
      if (
        radius &&
        [route.start!, route.end!].some(
          (c) => haversineDistanceMeters(c, p) <= radius,
        )
      ) {
        if (part.length > 1) result.push(part);
        part = [];
        continue;
      }
      const t = p.time ? Date.parse(p.time) : null;
      if (t !== null) epoch ??= t;
      part.push([
        p.lat,
        p.lng,
        p.elevation ?? null,
        t === null ? null : t - epoch!,
      ]);
    }
    if (part.length > 1) result.push(part);
  }
  return result;
}

export function readPublicTrack(track: Track): ParsedRoute {
  if (!Array.isArray(track) || !track.length || track.length > 1000)
    throw Error("没有连续的公开路段，请检查轨迹或调整隐藏范围。");
  let count = 0;
  const segments = track.map((segment) => {
    if (!Array.isArray(segment) || segment.length < 2)
      throw Error("分段数据不完整。");
    const points = segment.map((row) => {
      if (++count > 50000) throw Error("轨迹超过 5 万个点，请分段导入。");
      if (!Array.isArray(row) || row.length !== 4)
        throw Error("轨迹点格式错误。");
      const [lat, lon, ele, ms] = row;
      if (
        !Number.isFinite(lat) ||
        Math.abs(lat) > 90 ||
        !Number.isFinite(lon) ||
        Math.abs(lon) > 180 ||
        (ele !== null && (!Number.isFinite(ele) || Math.abs(ele) > 12000)) ||
        (ms !== null &&
          (!Number.isSafeInteger(ms) || Math.abs(ms) > 31536000000))
      )
        throw Error("坐标、海拔或时间不正确。");
      return {
        lat,
        lng: lon,
        elevation: ele ?? undefined,
        time: ms === null ? undefined : new Date(ms).toISOString(),
      };
    });
    return points;
  });
  const measured = addCumulativeDistances(segments);
  const points = measured.flat();
  const distanceMeters = points.at(-1)?.distance ?? 0;
  if (!(distanceMeters > 0) || distanceMeters > 20000000)
    throw Error("轨迹距离异常，请检查文件。");
  const startedAt = points.find((p) => p.time)?.time;
  const endedAt = points.filter((p) => p.time).at(-1)?.time;
  return {
    format: "gpx",
    trackCount: 1,
    segments: measured,
    points,
    waypoints: [],
    sensitiveMetrics: {},
    start: points[0],
    end: points.at(-1),
    distanceMeters,
    startedAt,
    endedAt,
    durationSeconds:
      startedAt && endedAt
        ? Math.max(0, (Date.parse(endedAt) - Date.parse(startedAt)) / 1000)
        : undefined,
    ...calculateElevationStats(measured),
  };
}
