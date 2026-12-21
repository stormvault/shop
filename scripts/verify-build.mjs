import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const DIST = resolve(ROOT, "dist");

function listFiles(dir, predicate = () => true) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && predicate(entry.name))
    .map((entry) => entry.name)
    .sort();
}

function assertFileExists(relPath) {
  const fullPath = resolve(DIST, relPath);
  assert.ok(existsSync(fullPath), `Expected dist/${relPath} to exist`);
  return fullPath;
}

// 1. Core HTML & manifest
const indexHtmlPath = assertFileExists("index.html");
const indexHtml = readFileSync(indexHtmlPath, "utf8");

assert.match(
  indexHtml,
  /<link\s+rel="preload"\s+as="image"\s+href="images\/mens_outerwear\.jpg"\s+fetchpriority="high"\s*\/?>/i,
  "dist/index.html must preserve LCP hero image preload",
);
assert.match(
  indexHtml,
  /<link\s+rel="modulepreload"[^>]+href="\/assets\/lit-vendor-[^"]+\.js"/i,
  "dist/index.html must emit modulepreload for the shared lit-vendor entry dependency",
);
assert.match(
  indexHtml,
  /<script\s+type="module"[^>]+src="\/assets\/index-[^"]+\.js"/i,
  "dist/index.html must load the hashed module entry script",
);
assert.doesNotMatch(
  indexHtml,
  /<script(?![^>]*\bsrc=)[^>]*>/i,
  "dist/index.html must not contain inline <script> tags (CSP requirement)",
);

const LAZY_CHUNK_PREFIXES = [
  "shop-list-",
  "shop-detail-",
  "shop-cart-",
  "shop-checkout-",
  "shop-404-warning-",
  "lazy-resources-",
];

for (const prefix of LAZY_CHUNK_PREFIXES) {
  assert.ok(
    !indexHtml.includes(`/assets/${prefix}`),
    `dist/index.html must NOT eagerly preload or load lazy chunk ${prefix}*`,
  );
}

const distManifest = readFileSync(assertFileExists("manifest.json"));
const rootManifest = readFileSync(resolve(ROOT, "manifest.json"));
assert.ok(
  distManifest.equals(rootManifest),
  "dist/manifest.json must be byte-identical to root manifest.json",
);

// 2. Service Worker (Workbox v7 generateSW)
const swPath = assertFileExists("service-worker.js");
const swSource = readFileSync(swPath, "utf8");
assert.ok(swSource.length > 1000, "dist/service-worker.js must be non-empty");
assert.doesNotMatch(
  swSource,
  /importScripts\(/,
  "dist/service-worker.js should inline the Workbox runtime (zero importScripts)",
);
for (const expected of [
  "index.html",
  "manifest.json",
  "images/mens_outerwear.jpg",
  "shop-data-json",
  "shop-data-images",
  "/index.html",
]) {
  assert.ok(
    swSource.includes(expected),
    `dist/service-worker.js must include "${expected}"`,
  );
}
assert.doesNotMatch(
  swSource,
  /url:"data\//,
  "dist/service-worker.js must NOT precache data/**/* eagerly",
);

// 3. Static images and data assets
const distImages = listFiles(resolve(DIST, "images"));
const rootImages = listFiles(resolve(ROOT, "images"));
assert.equal(
  distImages.length,
  9,
  `Expected 9 dist/images/*, got ${distImages.length}`,
);
assert.deepEqual(
  distImages,
  rootImages,
  "dist/images/* must match root images/*",
);

const distJson = listFiles(resolve(DIST, "data"), (name) =>
  name.endsWith(".json"),
);
const rootJson = listFiles(resolve(ROOT, "data"), (name) =>
  name.endsWith(".json"),
);
assert.equal(
  distJson.length,
  6,
  `Expected 6 dist/data/*.json, got ${distJson.length}`,
);
assert.deepEqual(
  distJson,
  rootJson,
  "dist/data/*.json must match root data/*.json",
);

const distDataImages = listFiles(resolve(DIST, "data/images"), (name) =>
  name.endsWith(".jpg"),
);
const rootDataImages = listFiles(resolve(ROOT, "data/images"), (name) =>
  name.endsWith(".jpg"),
);
assert.equal(
  distDataImages.length,
  162,
  `Expected 162 dist/data/images/*.jpg, got ${distDataImages.length}`,
);
assert.deepEqual(
  distDataImages,
  rootDataImages,
  "dist/data/images/*.jpg must match root data/images/*.jpg",
);

// 4. Code-split chunks and zero @polymer references
const assetJsFiles = listFiles(resolve(DIST, "assets"), (name) =>
  name.endsWith(".js"),
);
for (const requiredPrefix of [
  "index-",
  "lit-vendor-",
  ...LAZY_CHUNK_PREFIXES,
]) {
  assert.ok(
    assetJsFiles.some((name) => name.startsWith(requiredPrefix)),
    `Expected code-split chunk ${requiredPrefix}*.js in dist/assets/`,
  );
}

for (const file of [
  indexHtmlPath,
  swPath,
  ...assetJsFiles.map((name) => resolve(DIST, "assets", name)),
]) {
  const contents = readFileSync(file, "utf8");
  assert.doesNotMatch(
    contents,
    /@polymer\//,
    `Built artifact ${file} must not reference @polymer/*`,
  );
}

console.log(
  `OK: verified dist/ (${assetJsFiles.length} JS chunks, ${distImages.length} images, ${distJson.length} JSON files, ${distDataImages.length} product JPEGs, Workbox SW, modulepreload, LCP preload, zero @polymer/* references).`,
);
