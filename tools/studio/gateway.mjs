import { webhookRequest } from "./telegram.mjs";
import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import studio from "./worker.mjs";
import { origin } from "./writing.mjs";
import { clients, mcp, allowedRedirect } from "./mcp.mjs";

const oauth = new OAuthProvider({
  apiRoute: "/mcp",
  apiHandler: { fetch: mcp },
  defaultHandler: studio,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/oauth/token",
  clientRegistrationEndpoint: "/oauth/register",
  clientRegistrationCallback: ({ clientMetadata: m }) =>
    m.redirect_uris?.every(allowedRedirect)
      ? undefined
      : { description: "Unsupported redirect host" },
  scopesSupported: ["writing", "offline_access"],
  requiredScopes: ["writing"],
  resourceMetadata: {
    resource: origin + "/mcp",
    authorization_servers: [origin],
  },
  clientIdMetadataDocumentEnabled: true,
  accessTokenTTL: 3600,
  refreshTokenTTL: 90 * 86400,
  clientRegistrationTTL: 120 * 86400,
});
export default {
  scheduled: studio.scheduled,
  async fetch(req, env, ctx) {
    const u = new URL(req.url);
    if (u.origin !== origin) return new Response(null, { status: 404 });

    if (u.pathname === "/telegram") return webhookRequest(req, env, ctx);
    if (u.pathname.startsWith("/mcp")) {
      const source = req.headers.get("Origin");
      if (
        u.pathname !== "/mcp" ||
        (source && source !== origin && !clients.includes(source))
      )
        return new Response(null, { status: 403 });
    }
    const res = await oauth.fetch(req, env, ctx);
    if (u.pathname === "/mcp") {
      const out = new Response(res.body, res);
      out.headers.set("Cache-Control", "private, no-store");
      return out;
    }
    return res;
  },
};
