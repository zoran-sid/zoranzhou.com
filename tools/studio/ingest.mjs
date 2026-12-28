import { createRemoteJWKSet, jwtVerify } from "jose";

const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
export function allowed(p) {
  return (
    String(p.repository_id) === "1111752542" &&
    String(p.repository_owner_id) === "109023211" &&
    p.ref === "refs/heads/main" &&
    p.workflow_ref ===
      "zoran-sid/zoranzhou.com/.github/workflows/writing.yml@refs/heads/main" &&
    ["push", "schedule", "workflow_run", "workflow_dispatch"].includes(
      p.event_name,
    )
  );
}
export async function ingest(request, env) {
  if (new URL(request.url).pathname !== "/writing-index")
    return new Response(null, { status: 404 });
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (\S+)$/)?.[1];
  if (request.method !== "POST" || !token)
    return new Response(null, { status: 401 });
  const auth = await jwtVerify(token, keys, {
    issuer,
    audience: request.url,
    algorithms: ["RS256"],
    maxTokenAge: "10m",
    clockTolerance: 5,
  }).catch((e) => {
    console.warn("Writing authentication", e.code || e.name, e.claim || "");
    return null;
  });
  if (auth && !allowed(auth.payload))
    console.warn(
      "Writing workflow mismatch",
      auth.payload.repository_id,
      auth.payload.repository_owner_id,
      auth.payload.ref,
      auth.payload.workflow_ref,
      auth.payload.event_name,
    );
  if (!auth || !allowed(auth.payload))
    return new Response(null, { status: 403 });
  const data = await request.json();
  if (
    !data.entries?.length ||
    !Array.isArray(data.links) ||
    !Array.isArray(data.unavailable)
  )
    return new Response(null, { status: 400 });
  await env.INDEX.put("writing/index", JSON.stringify(data));
  return new Response(null, { status: 204 });
}

export default { fetch: ingest };
