#!/usr/bin/env node
// pages/ is the single source of truth for the frontend and the API worker.
// workers/public/ + workers/src/worker.js are generated copies for the
// Workers deployment; edit pages/, then run:  node scripts/sync-frontend.mjs
// CI runs the same script with --check so the two deployments cannot drift.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");

const FRONTEND = [
  "index.html",
  "app.js",
  "style.css",
  "qrcode.js",
  "usque-register.js",
  "warp-egress-selector.py",
  "_headers",
];

const WORKER_HEADER = `/**
 * Usque MASQUE Pro - Cloudflare Workers edition
 *
 * GENERATED from pages/_worker.js by scripts/sync-frontend.mjs.
 * Edit pages/_worker.js, not this file.
 * Static frontend: Workers Static Assets (./public)
 * API routes: /api/health, /api/warp/register, /api/warp/enroll, /api/sub, /sub/:token
 *
 * Do not put secrets in this source file.
 */

`;

function workersWorkerSource() {
  const pagesWorker = readFileSync(join(root, "pages/_worker.js"), "utf8");
  const pagesFallback = `    return json({ message: "API Not Found" }, 404);`;
  const workersFallback = `    // With assets.run_worker_first set to ["/api/*"], normal files are
    // served directly by Workers Static Assets. This fallback keeps the
    // project robust if routing settings are changed later.
    if (env?.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return json({ message: "Not Found" }, 404);`;
  if (!pagesWorker.includes(pagesFallback)) {
    throw new Error("pages/_worker.js: 404 fallback not found; update sync-frontend.mjs");
  }
  return WORKER_HEADER + pagesWorker.replace(pagesFallback, workersFallback);
}

const outputs = new Map();
for (const name of FRONTEND) {
  outputs.set(
    join("workers/public", name),
    readFileSync(join(root, "pages", name), "utf8"),
  );
}
outputs.set(join("workers/src", "worker.js"), workersWorkerSource());

let drift = 0;
for (const [rel, content] of outputs) {
  const abs = join(root, rel);
  let current = null;
  try { current = readFileSync(abs, "utf8"); } catch { /* missing */ }
  if (current === content) continue;
  drift++;
  if (check) {
    console.error(`OUT OF SYNC: ${rel} (run: node scripts/sync-frontend.mjs)`);
  } else {
    writeFileSync(abs, content);
    console.log(`synced ${rel}`);
  }
}

if (check && drift) process.exit(1);
console.log(check ? "frontend copies in sync" : `done (${drift} file(s) updated)`);
