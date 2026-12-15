#!/usr/bin/env node
// Zero-dependency checks: syntax, Pages/Workers sync, worker behaviour,
// and a DOM-stubbed run of the panel's config generation.
//   node scripts/check.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
function ok(cond, label) {
  console.log(`${cond ? "ok  " : "FAIL"} ${label}`);
  if (!cond) failures++;
}

// ---- syntax + sync -------------------------------------------------------
for (const f of [
  "pages/_worker.js", "workers/src/worker.js", "pages/app.js",
  "workers/public/app.js", "pages/usque-register.js", "pages/qrcode.js",
  "scripts/sync-frontend.mjs", "scripts/check.mjs",
]) {
  try {
    execFileSync(process.execPath, ["--check", join(root, f)], { stdio: "pipe" });
    ok(true, `node --check ${f}`);
  } catch (e) {
    ok(false, `node --check ${f}: ${e.stderr}`);
  }
}
try {
  execFileSync("python3", ["-m", "py_compile", join(root, "pages/warp-egress-selector.py")],
    { stdio: "pipe" });
  ok(true, "py_compile warp-egress-selector.py");
} catch (e) {
  ok(false, `py_compile warp-egress-selector.py: ${e.stderr}`);
}
try {
  execFileSync(process.execPath, [join(root, "scripts/sync-frontend.mjs"), "--check"],
    { stdio: "pipe" });
  ok(true, "pages/ and workers/ copies in sync");
} catch (e) {
  ok(false, `sync check: ${e.stdout}${e.stderr}`);
}

// ---- version + CSP consistency -------------------------------------------
const appJs = readFileSync(join(root, "pages/app.js"), "utf8");
const indexHtml = readFileSync(join(root, "pages/index.html"), "utf8");
const headers = readFileSync(join(root, "pages/_headers"), "utf8");
const version = appJs.match(/PANEL_VERSION="([\d.]+)"/)?.[1];
ok(!!version && indexHtml.includes(`v${version} ·`), `panel version v${version} in index badge`);
const cacheTag = "v=" + version.replace(".", "");
ok(["app.js", "usque-register.js", "qrcode.js", "style.css"]
  .every((f) => indexHtml.includes(`${f}?${cacheTag}`)),
  `asset cache-busting matches v${version} (${cacheTag})`);
for (const origin of ["raw.githubusercontent.com", "cdn.jsdelivr.net", "api.github.com"]) {
  ok(headers.includes(`https://${origin}`), `CSP connect-src allows ${origin} (panel fetches it)`);
}

// ---- worker behaviour ------------------------------------------------------
const worker = (await import(join(root, "pages/_worker.js"))).default;

function mockKv() {
  const store = new Map();
  return {
    store,
    async get(k) { return store.get(k)?.value ?? null; },
    async getWithMetadata(k) {
      const e = store.get(k);
      return e ? { value: e.value, metadata: e.metadata } : { value: null, metadata: null };
    },
    async put(k, value, opts = {}) { store.set(k, { value, metadata: opts.metadata }); },
    async delete(k) { store.delete(k); },
    async list({ prefix }) {
      return {
        keys: [...store.entries()].filter(([k]) => k.startsWith(prefix))
          .map(([name, e]) => ({ name, metadata: e.metadata })),
        list_complete: true,
      };
    },
  };
}
function req(path, { method = "POST", body, headers = {} } = {}) {
  return new Request(`https://panel.example${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Origin: "https://panel.example",
      "CF-Connecting-IP": "203.0.113.9",
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

{
  const env = { SUB_KV: mockKv(), SUB_OWNER_KEY: "owner-secret" };
  const call = (path, opts) => worker.fetch(req(path, opts), env);

  ok((await call("/api/health", { method: "GET" })).status === 200, "health GET 200");
  ok((await call("/api/health", { method: "POST", body: {} })).status === 405, "health POST 405");

  // Prototype-chain values must not pass as tier/format (regression: a
  // "constructor" tier used to create a never-expiring sub with no owner key).
  for (const tier of ["constructor", "toString", "__proto__", "perm2"]) {
    const r = await call("/api/sub", { body: { format: "clash", content: "x", tier } });
    ok(r.status === 400, `tier=${tier} rejected`);
  }
  const badFmt = await call("/api/sub", { body: { format: "constructor", content: "x", tier: "24h" } });
  ok(badFmt.status === 400, "format=constructor rejected");

  const permNoKey = await call("/api/sub", { body: { format: "clash", content: "x", tier: "perm" } });
  ok(permNoKey.status === 403, "perm without owner key rejected");

  const created = await call("/api/sub", {
    body: { format: "clash", content: "proxies: []", tier: "perm" },
    headers: { "X-Sub-Owner": "owner-secret" },
  });
  const createdBody = await created.json();
  ok(created.status === 200 && /^[a-f0-9]{48}$/.test(createdBody.token), "perm with owner key created");
  const token = createdBody.token;

  const served = await worker.fetch(
    new Request(`https://panel.example/sub/${token}`), env);
  ok(served.status === 200 && (await served.text()) === "proxies: []", "subscription served");

  // A leaked link alone must not overwrite/revoke when an owner key is set.
  const updNoKey = await call("/api/sub/update",
    { body: { token, format: "clash", content: "evil" } });
  ok(updNoKey.status === 403, "update with only the link rejected (owner key set)");
  const revNoKey = await call("/api/sub/revoke", { body: { token } });
  ok(revNoKey.status === 403, "revoke with only the link rejected (owner key set)");

  const upd = await call("/api/sub/update", {
    body: { token, format: "clash", content: "proxies: [1]" },
    headers: { "X-Sub-Owner": "owner-secret" },
  });
  ok(upd.status === 200, "update with owner key ok");

  const cross = await worker.fetch(req("/api/sub", {
    body: { format: "clash", content: "x", tier: "24h" },
    headers: { Origin: "https://evil.example" },
  }), env);
  ok(cross.status === 403, "cross-origin subscription create rejected");
}

// ---- panel config generation (DOM stub) ------------------------------------
function makeElement(id) {
  const el = {
    id, value: "", checked: false, disabled: false, textContent: "",
    innerHTML: "", href: "", style: {}, dataset: {}, children: [],
    selectedOptions: [{ textContent: "x" }], files: [],
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); }, remove(c) { this._set.delete(c); },
      toggle(c, force) { force ? this._set.add(c) : this._set.delete(c); },
      contains(c) { return this._set.has(c); },
    },
    addEventListener(ev, fn) { ((el._handlers ??= {})[ev] ??= []).push(fn); },
    querySelector(sel) {
      el._qs ??= new Map();
      if (!el._qs.has(sel)) el._qs.set(sel, makeElement(id + ">" + sel));
      return el._qs.get(sel);
    },
    closest() { return null; },
    appendChild(c) { el.children.push(c); return c; },
    remove() {}, click() { for (const fn of el._handlers?.click || []) fn(); },
    get firstElementChild() { return el.children[0] || makeElement("x"); },
    get lastChild() { return makeElement("y"); },
    isConnected: true,
  };
  return el;
}
const elements = new Map();
const el = (id) => {
  if (!elements.has(id)) elements.set(id, makeElement(id));
  return elements.get(id);
};
const created = [];
const sandbox = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  crypto, TextEncoder, TextDecoder, Blob, URL, AbortSignal,
  navigator: { userAgent: "check", clipboard: { writeText: async () => {} } },
  location: { origin: "https://panel.example" },
  localStorage: {
    _m: new Map(),
    getItem(k) { return this._m.get(k) ?? null; },
    setItem(k, v) { this._m.set(k, String(v)); },
    removeItem(k) { this._m.delete(k); },
  },
  document: {
    getElementById: el,
    querySelectorAll: () => [],
    createElement: (tag) => { const e = makeElement(tag); created.push(e); return e; },
    body: makeElement("body"),
  },
  fetch: async () => { throw new Error("offline in check"); },
  confirm: () => true,
  prompt: () => null,
  qrcode: () => ({ addData() {}, make() {}, createSvgTag: () => "<svg/>" }),
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(readFileSync(join(root, "pages/app.js"), "utf8"), sandbox);

// Enter demo mode, then generate Clash with the recommended defaults
// (ChatGPT -> DIRECT) and inspect the YAML that comes out.
el("wizDemo").click();
el("fmtClash").click();
const clash = el("mainOutput").value;
ok(clash.includes("type: masque"), "clash: MASQUE nodes generated");
ok(clash.includes("DOMAIN-SUFFIX,chatgpt.com,DIRECT"),
  "clash: ChatGPT follows the DIRECT setting (was silently ignored)");
ok(clash.includes("RULE-SET,category-ai-!cn,🤖 AI"),
  "clash: other AI follows the AI-group setting");
ok(clash.includes('"🤖 AI节点优选"'), "clash: AI health-check group generated");

// Every group referenced by a rule or another group must exist.
{
  const groupNames = new Set([...clash.matchAll(/^  - name: "([^"]+)"/gm)].map((m) => m[1]));
  const proxyNames = new Set([...clash.matchAll(/^  - name: "([^"]+)"/gm)].map((m) => m[1]));
  const builtins = new Set(["DIRECT", "REJECT", "REJECT-DROP", "PASS", "COMPATIBLE"]);
  const refs = new Set();
  // Only "proxies:" members of proxy-groups are group references; "use:"
  // members are proxy-provider ids and dns: entries are plain IPs.
  let inGroups = false, inProxies = false;
  for (const line of clash.split("\n")) {
    if (line === "proxy-groups:") { inGroups = true; continue; }
    if (inGroups && /^[a-z-]+:/.test(line)) inGroups = false;
    if (!inGroups) continue;
    if (line === "    proxies:") { inProxies = true; continue; }
    if (/^    [a-z-]+:/.test(line)) inProxies = false;
    const m = inProxies && line.match(/^      - "([^"]+)"/);
    if (m) refs.add(m[1]);
    const bare = inProxies && line.match(/^      - (DIRECT|REJECT|REJECT-DROP)$/);
    if (bare) refs.add(bare[1]);
  }
  for (const m of clash.matchAll(/^  - (?:RULE-SET|DOMAIN-SUFFIX|IP-CIDR6?|MATCH),[^,\n]+(?:,([^,\n]+))?/gm)) {
    if (m[1] && m[1] !== "no-resolve") refs.add(m[1].trim());
    const parts = m[0].split(",");
    const target = parts[parts.length - 1].trim();
    if (target !== "no-resolve") refs.add(target);
  }
  const dangling = [...refs].filter(
    (r) => !groupNames.has(r) && !proxyNames.has(r) && !builtins.has(r));
  ok(dangling.length === 0, `clash: no dangling group references ${dangling.join(",")}`);
}

// The generated Clash config must be valid YAML with the expected shape.
try {
  const out = execFileSync("python3", ["-c", `
import sys, yaml
d = yaml.safe_load(sys.stdin)
assert isinstance(d.get("proxies"), list) and d["proxies"], "proxies"
assert isinstance(d.get("proxy-groups"), list) and d["proxy-groups"], "proxy-groups"
assert isinstance(d.get("rules"), list) and d["rules"], "rules"
names = [g["name"] for g in d["proxy-groups"]]
assert len(names) == len(set(names)), "duplicate group names"
print(len(d["proxies"]), len(names), len(d["rules"]))
`], { input: clash, encoding: "utf8" });
  ok(true, `clash: valid YAML (proxies/groups/rules = ${out.trim().replaceAll(" ", "/")})`);
} catch (e) {
  if (String(e.stderr || "").includes("No module named")) {
    console.log("skip clash YAML parse (PyYAML not installed)");
  } else {
    ok(false, `clash: valid YAML: ${e.stderr || e.message}`);
  }
}

// Shadowrocket output also generates.
el("fmtShadowrocket").click();
ok(el("mainOutput").value.includes("type: masque"), "shadowrocket: MASQUE nodes generated");

console.log(failures ? `\n${failures} check(s) FAILED` : "\nall checks passed");
process.exit(failures ? 1 : 0);
