import { createHash } from "node:crypto";
import type { ParsedRoute } from "./gpx";

import { normalizedRouteIdentity } from "./fingerprint";
export { normalizedRouteIdentity } from "./fingerprint";

const ROUTE_ID_PATTERN = /^route-[a-f0-9]{12}$/;

export function createRouteId(route: ParsedRoute) {
  const digest = createHash("sha256")
    .update(JSON.stringify(normalizedRouteIdentity(route)))
    .digest("hex")
    .slice(0, 12);
  return `route-${digest}`;
}

export function isValidRouteId(value: unknown): value is string {
  return typeof value === "string" && ROUTE_ID_PATTERN.test(value);
}
