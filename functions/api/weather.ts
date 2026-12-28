// Fetch only the public observatory report. Never forward visitor headers.
const source =
  "https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=en";

export async function onRequestGet({
  request,
  waitUntil,
}: {
  request: Request;
  waitUntil: (task: Promise<unknown>) => void;
}) {
  const key = new URL("/api/weather", request.url).href;
  const cache = (caches as CacheStorage & { default: Cache }).default;
  const cached = await cache.match(key);
  if (cached) return cached;
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw Error();
    const report = (await response.json()) as {
      temperature: {
        recordTime: string;
        data: { place: string; value: number; unit: string }[];
      };
      icon?: number[];
    };
    const station = report.temperature.data.find(
      (item) => item.place === "Hong Kong Observatory",
    );
    const observed = Date.parse(report.temperature.recordTime);
    const age = Date.now() - observed;
    if (
      !station ||
      station.unit !== "C" ||
      !Number.isFinite(station.value) ||
      !Number.isFinite(age) ||
      age < -60000 ||
      age > 90 * 60000
    )
      throw Error();
    const result = Response.json(
      {
        temperature: station.value,
        icon: report.icon?.[0],
        observed,
      },
      { headers: { "Cache-Control": "public, max-age=300" } },
    );
    waitUntil(cache.put(key, result.clone()));
    return result;
  } catch {
    return new Response(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
