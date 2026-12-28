import { createRemoteJWKSet, jwtVerify } from "jose";
import { origin } from "./writing.mjs";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
export function allowed(p) {
  return (
    p.repository_id === "1111752542" &&
    p.repository_owner_id === "109023211" &&
    p.ref === "refs/heads/main" &&
    p.workflow_ref ===
      "zoran-sid/zoranzhou.com/.github/workflows/writing.yml@refs/heads/main" &&
    ["push", "schedule", "workflow_run", "workflow_dispatch"].includes(
      p.event_name,
    )
  );
}
export async function ingest(request, env) {
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (request.method !== "POST" || !token)
    return new Response(null, { status: 401 });
  const auth = await jwtVerify(token, keys, {
    issuer,
    audience: origin + "/writing-index",
    algorithms: ["RS256"],
    maxTokenAge: "10m",
  }).catch(() => null);
  if (!auth || !allowed(auth.payload))
    return new Response(null, { status: 403 });
  const data = await request.json();
  if (
    !data.entries?.length ||
    !Array.isArray(data.links) ||
    !Array.isArray(data.unavailable)
  )
    return new Response(null, { status: 400 });
  await env.PRIVATE.put("writing/index", JSON.stringify(data));
  return new Response(null, { status: 204 });
}
