import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import {
  CONTENT_SECURITY_POLICY,
  DEFAULT_ROOT_DIR,
  SECURITY_HEADERS,
  negotiateEncoding,
  parseCliArgs,
  startServer,
} from "../server/index.mjs";

/**
 * Sends a raw HTTP request (preserving un-normalized path strings and compressed bodies).
 * @param {number} port
 * @param {string} requestPath
 * @param {{ method?: string; headers?: Record<string, string> }} [options]
 * @returns {Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: Buffer }>}
 */
function rawRequest(port, requestPath, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: requestPath,
        method: options.method ?? "GET",
        headers: options.headers ?? {},
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
}

/**
 * Asserts all mandatory Modern Web Guidance security headers are present.
 * @param {http.IncomingHttpHeaders} headers
 */
function assertSecurityHeaders(headers) {
  for (const [name, expected] of Object.entries(SECURITY_HEADERS)) {
    assert.equal(
      headers[name.toLowerCase()],
      expected,
      `Expected header ${name} to match policy`,
    );
  }
  assert.ok(
    !CONTENT_SECURITY_POLICY.includes("script-src 'self' 'unsafe-inline'"),
    "CSP script-src must not allow unsafe-inline",
  );
}

describe("SHOP production Node >=20 ESM server", () => {
  /** @type {Awaited<ReturnType<typeof startServer>>} */
  let running;
  /** @type {string} */
  let entryAssetName;

  before(async () => {
    const assets = await readdir(path.join(DEFAULT_ROOT_DIR, "assets"));
    const indexJs = assets.find(
      (file) => file.startsWith("index-") && file.endsWith(".js"),
    );
    assert.ok(
      indexJs,
      'Expected built dist/assets/index-*.js (run "npm run build" before test:server)',
    );
    entryAssetName = indexJs;

    running = await startServer({
      root: DEFAULT_ROOT_DIR,
      host: "127.0.0.1",
      port: 0,
    });
  });

  after(async () => {
    await running?.close();
  });

  it("parses CLI flags and env overrides accurately", () => {
    const envParsed = parseCliArgs([], {
      SHOP_DIST_DIR: "/tmp/shop-dist",
      HOST: "127.0.0.1",
      PORT: "9090",
    });
    assert.equal(envParsed.root, path.resolve("/tmp/shop-dist"));
    assert.equal(envParsed.host, "127.0.0.1");
    assert.equal(envParsed.port, 9090);

    const cliParsed = parseCliArgs(
      ["--root", "./dist", "--host=127.0.0.1", "--port", "4173"],
      { PORT: "9090" },
    );
    assert.equal(cliParsed.root, path.resolve("./dist"));
    assert.equal(cliParsed.host, "127.0.0.1");
    assert.equal(cliParsed.port, 4173);

    assert.throws(() => parseCliArgs(["--port", "not-a-number"]), RangeError);
  });

  it("negotiates Brotli and Gzip encodings respecting q-values", () => {
    assert.equal(negotiateEncoding("gzip, deflate, br"), "br");
    assert.equal(negotiateEncoding("gzip, deflate"), "gzip");
    assert.equal(negotiateEncoding("br;q=0, gzip;q=0.8"), "gzip");
    assert.equal(negotiateEncoding("br;q=0.4, gzip;q=0.9"), "gzip");
    assert.equal(negotiateEncoding("identity"), null);
    assert.equal(negotiateEncoding(undefined), null);
  });

  it("serves / with HTML, no-cache (no no-store), and all security headers", async () => {
    const res = await rawRequest(running.port, "/");
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(res.headers["cache-control"], "no-cache");
    assert.ok(!String(res.headers["cache-control"]).includes("no-store"));
    assert.equal(res.headers["vary"], "Accept-Encoding");
    assertSecurityHeaders(res.headers);
    const html = res.body.toString("utf8");
    assert.ok(html.includes("<shop-app unresolved>"));
  });

  it("supports HEAD and ETag 304 Not Modified revalidation", async () => {
    const headRes = await rawRequest(running.port, "/", { method: "HEAD" });
    assert.equal(headRes.statusCode, 200);
    assert.equal(headRes.body.length, 0);
    assert.ok(Number(headRes.headers["content-length"]) > 0);
    assert.ok(headRes.headers["etag"]);
    assertSecurityHeaders(headRes.headers);

    const notModified = await rawRequest(running.port, "/", {
      headers: { "If-None-Match": String(headRes.headers["etag"]) },
    });
    assert.equal(notModified.statusCode, 304);
    assert.equal(notModified.body.length, 0);
    assert.equal(notModified.headers["cache-control"], "no-cache");
    assertSecurityHeaders(notModified.headers);
  });

  it("serves hashed /assets/*.js with immutable caching and Brotli/Gzip compression", async () => {
    const expectedRaw = await readFile(
      path.join(DEFAULT_ROOT_DIR, "assets", entryAssetName),
    );

    const brRes = await rawRequest(running.port, `/assets/${entryAssetName}`, {
      headers: { "Accept-Encoding": "gzip, br" },
    });
    assert.equal(brRes.statusCode, 200);
    assert.equal(
      brRes.headers["content-type"],
      "text/javascript; charset=utf-8",
    );
    assert.equal(
      brRes.headers["cache-control"],
      "public, max-age=31536000, immutable",
    );
    assert.equal(brRes.headers["content-encoding"], "br");
    assert.equal(brRes.headers["vary"], "Accept-Encoding");
    assertSecurityHeaders(brRes.headers);
    assert.deepEqual(brotliDecompressSync(brRes.body), expectedRaw);

    const gzipRes = await rawRequest(
      running.port,
      `/assets/${entryAssetName}`,
      {
        headers: { "Accept-Encoding": "gzip" },
      },
    );
    assert.equal(gzipRes.statusCode, 200);
    assert.equal(gzipRes.headers["content-encoding"], "gzip");
    assert.deepEqual(gunzipSync(gzipRes.body), expectedRaw);
  });

  it("serves /service-worker.js with no-cache and /manifest.json with manifest MIME type", async () => {
    const swRes = await rawRequest(running.port, "/service-worker.js");
    assert.equal(swRes.statusCode, 200);
    assert.equal(
      swRes.headers["content-type"],
      "text/javascript; charset=utf-8",
    );
    assert.equal(swRes.headers["cache-control"], "no-cache");
    assertSecurityHeaders(swRes.headers);

    const manifestRes = await rawRequest(running.port, "/manifest.json");
    assert.equal(manifestRes.statusCode, 200);
    assert.equal(
      manifestRes.headers["content-type"],
      "application/manifest+json; charset=utf-8",
    );
    assertSecurityHeaders(manifestRes.headers);
    const parsed = JSON.parse(manifestRes.body.toString("utf8"));
    assert.equal(parsed.name, "SHOP");
  });

  it("serves binary images uncompressed without Content-Encoding", async () => {
    const imgRes = await rawRequest(
      running.port,
      "/images/mens_outerwear.jpg",
      {
        headers: { "Accept-Encoding": "br, gzip" },
      },
    );
    assert.equal(imgRes.statusCode, 200);
    assert.equal(imgRes.headers["content-type"], "image/jpeg");
    assert.equal(imgRes.headers["content-encoding"], undefined);
    assert.ok(imgRes.body.length > 1000);
    assertSecurityHeaders(imgRes.headers);
  });

  it("falls back to index.html for SPA navigation routes including dotted product names", async () => {
    const listRes = await rawRequest(running.port, "/list/mens_outerwear");
    assert.equal(listRes.statusCode, 200);
    assert.equal(listRes.headers["content-type"], "text/html; charset=utf-8");
    assert.equal(listRes.headers["cache-control"], "no-cache");
    assert.ok(listRes.body.toString("utf8").includes("<shop-app unresolved>"));
    assertSecurityHeaders(listRes.headers);

    const dottedDetailRes = await rawRequest(
      running.port,
      "/detail/mens_tshirts/Est.+98+Baseball+Tee",
    );
    assert.equal(dottedDetailRes.statusCode, 200);
    assert.equal(
      dottedDetailRes.headers["content-type"],
      "text/html; charset=utf-8",
    );
    assert.ok(
      dottedDetailRes.body.toString("utf8").includes("<shop-app unresolved>"),
    );
  });

  it("returns 404 for missing /data/*, /images/*, /assets/*, and static extensions", async () => {
    for (const missingPath of [
      "/data/missing.json",
      "/data/missing",
      "/images/missing.jpg",
      "/assets/missing.js",
      "/missing.js",
      "/data",
    ]) {
      const res = await rawRequest(running.port, missingPath);
      assert.equal(
        res.statusCode,
        404,
        `Expected 404 for missing static path ${missingPath}`,
      );
      assertSecurityHeaders(res.headers);
    }
  });

  it("blocks path traversal attempts and unsupported HTTP methods", async () => {
    for (const traversalPath of [
      "/../package.json",
      "/%2e%2e/package.json",
      "/assets/../../package.json",
      "/%2e%2e%2fpackage.json",
    ]) {
      const res = await rawRequest(running.port, traversalPath);
      assert.equal(
        res.statusCode,
        403,
        `Expected 403 for traversal path ${traversalPath}`,
      );
      assertSecurityHeaders(res.headers);
    }

    const postRes = await rawRequest(running.port, "/", { method: "POST" });
    assert.equal(postRes.statusCode, 405);
    assert.equal(postRes.headers["allow"], "GET, HEAD");
    assertSecurityHeaders(postRes.headers);
  });
});
