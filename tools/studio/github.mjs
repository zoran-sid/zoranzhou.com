const api = "https://api.github.com",
  repo = "/repos/zoran-sid/zoranzhou.com";
export const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function b64(data) {
  let s = "";
  for (let i = 0; i < data.length; i += 16384)
    s += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(s);
}
const encode = (s) => b64(new TextEncoder().encode(s));
const jwt64 = (s) =>
  s.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
async function github(path, token, method = "GET", data) {
  const r = await fetch(api + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "User-Agent": "Zoran-Studio",
      "Content-Type": "application/json",
      Accept: "application/vnd.github+json",
    },
    body: data ? JSON.stringify(data) : undefined,
    redirect: "manual",
  });
  if (!r.ok)
    throw Error(
      [409, 422].includes(r.status)
        ? "内容已有变动或地址冲突，请保留草稿并重新读取。"
        : "GitHub 请求失败 " + r.status,
    );
  return r.json();
}
export async function repository(env) {
  const iat = Math.floor(Date.now() / 1000) - 60;
  const payload = [
    { alg: "RS256", typ: "JWT" },
    { iat, exp: iat + 540, iss: env.CLIENT_ID },
  ]
    .map((v) => jwt64(encode(JSON.stringify(v))))
    .join(".");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    bytes(env.APP_KEY),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    key.algorithm,
    key,
    new TextEncoder().encode(payload),
  );
  const jwt = payload + "." + jwt64(b64(new Uint8Array(signature)));
  const installation = await github(repo + "/installation", jwt);
  if (String(installation.account.id) !== env.OWNER)
    throw Error("请核对 GitHub 安装账户。");
  const { token } = await github(
    "/app/installations/" + installation.id + "/access_tokens",
    jwt,
    "POST",
    {
      repositories: ["zoranzhou.com"],
      permissions: { contents: "write", checks: "read" },
    },
  );
  return (path, ...args) => github(repo + path, token, ...args);
}
export async function identify(env, code, url) {
  const r = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      "User-Agent": "Zoran-Studio",
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: env.CLIENT_ID,
      client_secret: env.CLIENT_SECRET,
      code,
      redirect_uri: url,
    }),
  });
  const { access_token } = await r.json();
  try {
    return (
      !!access_token &&
      String((await github("/user", access_token)).id) === env.OWNER
    );
  } catch {
    throw Error("identity");
  }
}
export const pathFor = (path) =>
  "/contents/" + path.split("/").map(encodeURIComponent).join("/");
export async function readFile(git, path) {
  const { content, sha } = await git(pathFor(path) + "?ref=main");
  if (!content) throw Error("文件为空或超过 1 MB。");
  return { text: new TextDecoder().decode(bytes(content)), sha };
}
export async function commit(git, path, sha, text, message) {
  const { commit } = await git(
    pathFor(path),
    text === null ? "DELETE" : "PUT",
    {
      branch: "main",
      message,
      sha: sha || undefined,
      content: text === null ? undefined : encode(text),
    },
  );
  return commit.sha;
}
