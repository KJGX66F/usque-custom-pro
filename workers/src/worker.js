/**
 * Usque MASQUE Pro - Cloudflare Workers edition
 *
 * GENERATED from pages/_worker.js by scripts/sync-frontend.mjs.
 * Edit pages/_worker.js, not this file.
 * Static frontend: Workers Static Assets (./public)
 * API routes: /api/health, /api/warp/register, /api/warp/enroll, /api/sub, /sub/:token
 *
 * Do not put secrets in this source file.
 */

const API_ORIGIN = "https://api.cloudflareclient.com";
const API_VERSION = "v0a4471";

const CF_HEADERS = {
  "User-Agent": "WARP for Android",
  "CF-Client-Version": "a-6.35-4471",
  "Content-Type": "application/json; charset=UTF-8",
  "Accept": "application/json"
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extra
    }
  });
}

function allowedSameOrigin(request) {
  const target = new URL(request.url);
  const origin = request.headers.get("Origin");

  if (origin) {
    try {
      if (new URL(origin).origin !== target.origin) return false;
    } catch {
      return false;
    }
  }

  const site = request.headers.get("Sec-Fetch-Site");
  if (site && site !== "same-origin" && site !== "none") return false;
  return true;
}

const textEncoder = new TextEncoder();

async function readJsonBody(request, maxBytes) {
  const type = request.headers.get("Content-Type") || "";
  if (!type.toLowerCase().includes("application/json")) {
    throw new Error("Content-Type 必须为 application/json");
  }
  // Reject oversized bodies before buffering them when the client declares
  // a length; the byte check below still covers chunked requests.
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > maxBytes) throw new Error("请求体过大");

  const text = await request.text();
  if (textEncoder.encode(text).length > maxBytes) throw new Error("请求体过大");

  try {
    const body = JSON.parse(text || "{}");
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new Error("JSON 格式无效");
    }
    return body;
  } catch (e) {
    if (e.message === "JSON 格式无效") throw e;
    throw new Error("JSON 格式无效");
  }
}

async function readSmallJson(request) {
  return readJsonBody(request, 16384);
}

function validB64(s, max = 4096) {
  return typeof s === "string" &&
    s.length > 0 &&
    s.length <= max &&
    s.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(s);
}

function parseRetryAfter(header) {
  if (!header) return 0;
  const seconds = Number.parseInt(header, 10);
  if (Number.isFinite(seconds) && String(seconds) === header.trim()) {
    return Math.max(0, seconds);
  }
  // Retry-After may also be an HTTP date.
  const when = Date.parse(header);
  return Number.isFinite(when)
    ? Math.max(0, Math.ceil((when - Date.now()) / 1000))
    : 0;
}

async function upstreamJson(url, init) {
  let res;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
  } catch (e) {
    return json({
      message: "无法连接 Cloudflare WARP 上游 API",
      detail: String(e?.message || e)
    }, 502);
  }

  const body = await res.text();
  const retryAfterHeader = res.headers.get("Retry-After");
  const retryAfter = parseRetryAfter(retryAfterHeader);

  // Cloudflare's 1015 page may be HTML/plain text rather than JSON. Only
  // treat it as rate limiting on an error status: a successful response
  // that merely contains "1015" or "rate limit" somewhere is not a 429.
  const is1015 =
    res.status === 429 ||
    (res.status >= 400 && /\b1015\b/.test(body));

  if (is1015) {
    const wait = retryAfter || 30;
    return json({
      error: "rate_limited",
      code: 1015,
      retry_after: wait,
      message: `Cloudflare WARP 注册接口触发限流，请等待 ${wait} 秒后再试。不要连续点击注册。`
    }, 429, {
      "Retry-After": String(wait)
    });
  }

  const headers = {
    "Content-Type": res.headers.get("Content-Type") || "application/json; charset=UTF-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  };
  if (retryAfterHeader) headers["Retry-After"] = retryAfterHeader;

  return new Response(body, {
    status: res.status,
    headers
  });
}
async function relayRegister(request, env) {
  if (!allowedSameOrigin(request)) {
    return json({ message: "跨站请求已拒绝" }, 403);
  }

  if (request.headers.get("X-Usque-Intent") !== "single-register") {
    return json({ message: "缺少注册意图标记" }, 400);
  }

  let b;
  try {
    b = await readSmallJson(request);
  } catch (e) {
    return json({ message: e.message }, 400);
  }

  if (!validB64(b.key, 256)) {
    return json({ message: "key 无效" }, 400);
  }

  if (!/^[0-9a-f]{16}$/i.test(String(b.serial_number || ""))) {
    return json({ message: "serial_number 无效" }, 400);
  }

  if (typeof b.tos !== "string" || b.tos.length < 20 || b.tos.length > 64 ||
      !Number.isFinite(Date.parse(b.tos))) {
    return json({ message: "tos 时间无效" }, 400);
  }

  const limited = await rateLimit(request, env, "rlreg", 60);
  if (limited) return limited;

  const payload = {
    key: b.key,
    install_id: "",
    fcm_token: "",
    tos: b.tos,
    model: "PC",
    serial_number: b.serial_number,
    os_version: "",
    key_type: "curve25519",
    tunnel_type: "wireguard",
    locale: "en_US"
  };

  return upstreamJson(`${API_ORIGIN}/${API_VERSION}/reg`, {
    method: "POST",
    headers: CF_HEADERS,
    body: JSON.stringify(payload),
    redirect: "manual"
  });
}

async function relayEnroll(request, env) {
  if (!allowedSameOrigin(request)) {
    return json({ message: "跨站请求已拒绝" }, 403);
  }

  if (request.headers.get("X-Usque-Intent") !== "single-register") {
    return json({ message: "缺少注册意图标记" }, 400);
  }

  let b;
  try {
    b = await readSmallJson(request);
  } catch (e) {
    return json({ message: e.message }, 400);
  }

  const id = String(b.id || "");
  const token = String(b.token || "");
  const publicKey = String(b.public_key || "");
  const name = String(b.name || "Web-Usque")
    .replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 64) || "Web-Usque";

  if (!/^[A-Za-z0-9._:-]{4,256}$/.test(id)) {
    return json({ message: "device id 无效" }, 400);
  }

  if (token.length < 8 || token.length > 4096 || /[\r\n]/.test(token)) {
    return json({ message: "token 无效" }, 400);
  }

  if (!validB64(publicKey, 4096)) {
    return json({ message: "P-256 public_key 无效" }, 400);
  }

  const limited = await rateLimit(request, env, "rlreg", 60);
  if (limited) return limited;

  const payload = {
    key: publicKey,
    key_type: "secp256r1",
    tunnel_type: "masque",
    name
  };

  return upstreamJson(
    `${API_ORIGIN}/${API_VERSION}/reg/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: {
        ...CF_HEADERS,
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(payload),
      redirect: "manual"
    }
  );
}

// ---------- Hosted subscription (QR-code import) ----------
// POST /api/sub {format, content, tier} stores the generated config in KV
// (binding name: SUB_KV) under an unguessable token and returns a fetchable
// URL. tier: "24h" (default) / "7d" expire by TTL; "perm" never expires and
// supports in-place update (/api/sub/update), rotation (/api/sub/rotate,
// old link dies immediately) and revocation (/api/sub/revoke).
// GET /sub/<token> serves it to proxy clients. The stored config contains
// the user's WARP private key, so the token URL is a credential: never
// log it; the only listing is the owner-key-gated /api/sub/list,
// which returns metadata (tier / filename / expiry), never contents.
const SUB_TIERS = { "24h": 86400, "7d": 604800, "perm": 0 };
const SUB_FORMATS = {
  native: { type: "application/json; charset=UTF-8", filename: "usque-config.json" },
  clash: { type: "text/yaml; charset=UTF-8", filename: "masque-clash-smart.yaml" },
  shadowrocket: { type: "text/yaml; charset=UTF-8", filename: "masque-shadowrocket.yaml" },
  singbox: { type: "application/json; charset=UTF-8", filename: "sing-box-usque.json" },
  vless: { type: "text/plain; charset=UTF-8", filename: "usque-vless-local.txt" }
};

function subToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function createSubscription(request, env) {
  const missing = subKvMissing(env); if (missing) return missing;
  if (!allowedSameOrigin(request)) return json({ message: "Origin 不被允许" }, 403);
  const parsed = await readSubJson(request); if (parsed.error) return parsed.error;
  const body = parsed.body;
  // Object.hasOwn, not `in`/bare indexing: "constructor"/"toString" would
  // otherwise pass as a tier/format via the prototype chain, and a bogus
  // tier used to produce a never-expiring record without the owner key.
  const meta = Object.hasOwn(SUB_FORMATS, body.format) ? SUB_FORMATS[body.format] : null;
  const content = typeof body.content === "string" ? body.content : "";
  if (!meta || !content || textEncoder.encode(content).length > 200000) {
    return json({ message: "format 或 content 无效" }, 400);
  }
  const tier = body.tier === undefined ? "24h" : body.tier;
  if (!Object.hasOwn(SUB_TIERS, tier)) return json({ message: "tier 无效（可选 24h / 7d / perm）" }, 400);
  if (tier === "perm" && !ownerKeyOk(request, env)) return ownerRequired();
  const limited = await rateLimit(request, env, "rl", SUB_WRITE_LIMIT_PER_HOUR);
  if (limited) return limited;
  const ttl = SUB_TIERS[tier];
  const token = subToken();
  const putOptions = { metadata: { type: meta.type, filename: meta.filename, tier } };
  if (ttl > 0) putOptions.expirationTtl = ttl;
  await env.SUB_KV.put(`sub:${token}`, content, putOptions);
  const origin = new URL(request.url).origin;
  return json({ ok: true, url: `${origin}/sub/${token}`, token, tier, expiresInSeconds: ttl > 0 ? ttl : null });
}

function subKvMissing(env) {
  return !env?.SUB_KV
    ? json({ message: "订阅托管未启用：请先在 Cloudflare 给本项目绑定 KV 命名空间，变量名必须为 SUB_KV（步骤见 README「扫码获取订阅」）。" }, 503)
    : null;
}

// Public-deployment protection: when the deployer sets SUB_OWNER_KEY,
// creating, updating, rotating or revoking a PERMANENT subscription
// additionally requires the X-Sub-Owner header to match it, so a leaked
// subscription link (a read credential) cannot be used to overwrite or
// delete the config it points at. Short-lived tiers stay open to visitors,
// so their records expire on their own instead of piling up in KV.
// Unset = protection off (self-hosted default, unchanged behavior).
function timingSafeEqual(a, b) {
  const ba = textEncoder.encode(String(a)), bb = textEncoder.encode(String(b));
  let diff = ba.length ^ bb.length;
  const len = Math.max(ba.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ba[i] || 0) ^ (bb[i] || 0);
  return diff === 0;
}
function ownerKeyOk(request, env) {
  const key = env?.SUB_OWNER_KEY;
  if (!key) return true;
  const sent = request.headers.get("X-Sub-Owner") || "";
  if (timingSafeEqual(sent, key)) return true;
  // Keys with non-Latin-1 characters (e.g. Chinese) cannot travel raw in an
  // HTTP header; the panel sends them as "b64:<base64 of UTF-8 bytes>".
  if (sent.startsWith("b64:")) {
    try {
      const bytes = Uint8Array.from(atob(sent.slice(4)), c => c.charCodeAt(0));
      if (timingSafeEqual(new TextDecoder().decode(bytes), key)) return true;
    } catch { /* malformed base64: fall through to false */ }
  }
  return false;
}

function ownerRequired() {
  return json({ message: "常驻订阅仅部署者可用：需要部署者口令（部署者在 Cloudflare 设置的 SUB_OWNER_KEY）。", code: "owner_required" }, 403);
}

// Simple per-IP hourly cap. Best-effort (KV is eventually consistent and
// the read-modify-write can race); for stricter protection add a
// Cloudflare Rate Limiting rule on /api/* — see README. Without a KV
// binding there is nowhere to count, so this is a no-op and the upstream
// WARP rate limit remains the only brake on registration.
const SUB_WRITE_LIMIT_PER_HOUR = 60;

async function rateLimit(request, env, prefix, limitPerHour) {
  if (!env?.SUB_KV) return null;
  try {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const bucket = `${prefix}:${ip}:${Math.floor(Date.now() / 3600000)}`;
    const current = parseInt((await env.SUB_KV.get(bucket)) || "0", 10) || 0;
    if (current >= limitPerHour) {
      return json({ message: "操作太频繁：这个 IP 一小时内的请求次数已达上限，请稍后再试。" }, 429,
        { "Retry-After": String(3600 - Math.floor(Date.now() / 1000) % 3600) });
    }
    await env.SUB_KV.put(bucket, String(current + 1), { expirationTtl: 3700 });
  } catch {
    // Best-effort only: a KV hiccup must not break registration/subscriptions.
  }
  return null;
}

async function readSubJson(request) {
  try {
    return { body: await readJsonBody(request, 262144) };
  } catch (e) {
    const status = e.message === "请求体过大" ? 413 : 400;
    return { error: json({ message: e.message }, status) };
  }
}

async function loadPermSubscription(env, token) {
  if (!/^[a-f0-9]{48}$/.test(token || "")) return { error: json({ message: "token 无效" }, 400) };
  const got = await env.SUB_KV.getWithMetadata(`sub:${token}`);
  if (!got || !got.value) return { error: json({ message: "订阅不存在或已过期，请重新生成。" }, 404) };
  if ((got.metadata || {}).tier !== "perm") return { error: json({ message: "只有常驻订阅支持此操作。" }, 400) };
  return { got };
}

async function updateSubscription(request, env) {
  const missing = subKvMissing(env); if (missing) return missing;
  if (!allowedSameOrigin(request)) return json({ message: "Origin 不被允许" }, 403);
  if (!ownerKeyOk(request, env)) return ownerRequired();
  const parsed = await readSubJson(request); if (parsed.error) return parsed.error;
  const loaded = await loadPermSubscription(env, parsed.body.token); if (loaded.error) return loaded.error;
  const meta = Object.hasOwn(SUB_FORMATS, parsed.body.format)
    ? SUB_FORMATS[parsed.body.format] : null;
  const content = typeof parsed.body.content === "string" ? parsed.body.content : "";
  if (!meta || !content || textEncoder.encode(content).length > 200000) {
    return json({ message: "format 或 content 无效" }, 400);
  }
  const limited = await rateLimit(request, env, "rl", SUB_WRITE_LIMIT_PER_HOUR);
  if (limited) return limited;
  await env.SUB_KV.put(`sub:${parsed.body.token}`, content, {
    metadata: { type: meta.type, filename: meta.filename, tier: "perm" }
  });
  return json({ ok: true });
}

async function rotateSubscription(request, env) {
  const missing = subKvMissing(env); if (missing) return missing;
  if (!allowedSameOrigin(request)) return json({ message: "Origin 不被允许" }, 403);
  if (!ownerKeyOk(request, env)) return ownerRequired();
  const parsed = await readSubJson(request); if (parsed.error) return parsed.error;
  const loaded = await loadPermSubscription(env, parsed.body.token); if (loaded.error) return loaded.error;
  const limited = await rateLimit(request, env, "rl", SUB_WRITE_LIMIT_PER_HOUR);
  if (limited) return limited;
  const token = subToken();
  await env.SUB_KV.put(`sub:${token}`, loaded.got.value, { metadata: loaded.got.metadata });
  await env.SUB_KV.delete(`sub:${parsed.body.token}`);
  const origin = new URL(request.url).origin;
  return json({ ok: true, url: `${origin}/sub/${token}`, token, tier: "perm", expiresInSeconds: null });
}

async function revokeSubscription(request, env) {
  const missing = subKvMissing(env); if (missing) return missing;
  if (!allowedSameOrigin(request)) return json({ message: "Origin 不被允许" }, 403);
  if (!ownerKeyOk(request, env)) return ownerRequired();
  const parsed = await readSubJson(request); if (parsed.error) return parsed.error;
  const token = parsed.body.token;
  if (!/^[a-f0-9]{48}$/.test(token || "")) return json({ message: "token 无效" }, 400);
  const limited = await rateLimit(request, env, "rl", SUB_WRITE_LIMIT_PER_HOUR);
  if (limited) return limited;
  await env.SUB_KV.delete(`sub:${token}`);
  return json({ ok: true });
}

// Deployer-only overview of issued subscriptions (P1): metadata only,
// never the stored config contents. Deliberately gated behind
// SUB_OWNER_KEY — without an owner key there is no safe way to tell the
// deployer from any visitor, so listing stays disabled (403) until the
// deployer sets one.
async function listSubscriptions(request, env) {
  const missing = subKvMissing(env); if (missing) return missing;
  if (!allowedSameOrigin(request)) return json({ message: "Origin 不被允许" }, 403);
  if (!env?.SUB_OWNER_KEY) {
    return json({ message: "查看全部订阅需要部署者先设置 SUB_OWNER_KEY（否则任何访客都能列出全部订阅链接）。设置方法见 README「公开部署保护」。" , code: "owner_key_not_set" }, 403);
  }
  if (!ownerKeyOk(request, env)) return ownerRequired();
  const listed = await env.SUB_KV.list({ prefix: "sub:", limit: 200 });
  const subscriptions = (listed.keys || []).map((k) => ({
    token: k.name.slice(4),
    tier: (k.metadata || {}).tier || "24h",
    filename: (k.metadata || {}).filename || "",
    expiresAt: k.expiration ? new Date(k.expiration * 1000).toISOString() : null
  }));
  subscriptions.sort((a, b) =>
    (a.tier === "perm" ? 0 : 1) - (b.tier === "perm" ? 0 : 1) ||
    String(a.expiresAt || "9999").localeCompare(String(b.expiresAt || "9999")));
  return json({ ok: true, subscriptions, truncated: listed.list_complete === false });
}

async function serveSubscription(request, env, token) {
  if (!env?.SUB_KV) return new Response("Subscription hosting is not enabled.", { status: 503 });
  if (!/^[a-f0-9]{48}$/.test(token)) return new Response("Not Found", { status: 404 });
  const got = await env.SUB_KV.getWithMetadata(`sub:${token}`);
  if (!got || !got.value) return new Response("Subscription not found or expired.", { status: 404 });
  const meta = got.metadata || {};
  // Metadata is written by this worker, but never reflect it into headers
  // unchecked: only the known format types/filenames are served as-is.
  const known = Object.values(SUB_FORMATS)
    .find((f) => f.type === meta.type && f.filename === meta.filename);
  const headers = {
    "Content-Type": known ? known.type : "text/plain; charset=UTF-8",
    "Content-Disposition": `inline; filename="${known ? known.filename : "subscription.txt"}"`,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  };
  if (meta.tier === "perm") headers["profile-update-interval"] = "24";
  return new Response(got.value, { status: 200, headers });
}

async function handleRequest(request, env) {
    const url = new URL(request.url);

    // Quick deployment test:
    // https://YOUR-PROJECT.pages.dev/api/health
    if (url.pathname === "/api/health") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ message: "Method Not Allowed" }, 405, { "Allow": "GET, HEAD" });
      }
      return json({
        ok: true,
        service: "usque-register-relay",
        worker: "running"
      });
    }

    if (url.pathname === "/api/warp/register") {
      if (request.method !== "POST") {
        return json({ message: "Method Not Allowed" }, 405, { "Allow": "POST" });
      }
      return relayRegister(request, env);
    }

    if (url.pathname === "/api/warp/enroll") {
      if (request.method !== "POST") {
        return json({ message: "Method Not Allowed" }, 405, { "Allow": "POST" });
      }
      return relayEnroll(request, env);
    }

    if (url.pathname === "/api/sub") {
      if (request.method !== "POST") {
        return json({ message: "Method Not Allowed" }, 405, { "Allow": "POST" });
      }
      return createSubscription(request, env);
    }

    if (url.pathname === "/api/sub/list") {
      if (request.method !== "GET") {
        return json({ message: "Method Not Allowed" }, 405, { "Allow": "GET" });
      }
      return listSubscriptions(request, env);
    }

    if (url.pathname === "/api/sub/update" || url.pathname === "/api/sub/rotate" || url.pathname === "/api/sub/revoke") {
      if (request.method !== "POST") {
        return json({ message: "Method Not Allowed" }, 405, { "Allow": "POST" });
      }
      if (url.pathname.endsWith("update")) return updateSubscription(request, env);
      if (url.pathname.endsWith("rotate")) return rotateSubscription(request, env);
      return revokeSubscription(request, env);
    }

    if (url.pathname.startsWith("/sub/")) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ message: "Method Not Allowed" }, 405, { "Allow": "GET, HEAD" });
      }
      return serveSubscription(request, env, url.pathname.slice(5));
    }

    // With assets.run_worker_first set to ["/api/*"], normal files are
    // served directly by Workers Static Assets. This fallback keeps the
    // project robust if routing settings are changed later.
    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return json({ message: "Not Found" }, 404);
}

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch (e) {
      console.error("unhandled worker error", e);
      return json({ message: "服务器内部错误，请稍后再试。" }, 500);
    }
  }
};