import { readFile, realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { brotliCompress, constants as zlibConstants, gzip } from "node:zlib";

const compressBrotli = promisify(brotliCompress);
const compressGzip = promisify(gzip);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ROOT_DIR = path.resolve(__dirname, "../dist");
export const DEFAULT_HOST = "0.0.0.0";
export const DEFAULT_PORT = 8080;

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "require-trusted-types-for 'script'",
  "trusted-types lit-html dompurify shop-sw",
].join("; ");

export const SECURITY_HEADERS = Object.freeze({
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=()",
});

const MIME_TYPES = Object.freeze({
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
});

const STATIC_PREFIXES = ["/data/", "/images/", "/assets/"];
const STATIC_ROOT_DIRS = new Set(["/data", "/images", "/assets"]);
const STATIC_EXTENSION_RE =
  /\.(?:js|mjs|cjs|css|map|json|webmanifest|png|jpe?g|gif|webp|avif|svg|ico|woff2?|ttf|eot|otf|txt|xml|pdf|wasm)$/i;

/**
 * Parses `--root`, `--host`, and `--port` CLI flags with environment and default fallbacks.
 * @param {string[]} argv
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{ root: string; host: string; port: number }}
 */
export function parseCliArgs(argv = [], env = process.env) {
  let root = env.SHOP_DIST_DIR || DEFAULT_ROOT_DIR;
  let host = env.HOST || DEFAULT_HOST;
  let portRaw = env.PORT ?? String(DEFAULT_PORT);

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--root" && i + 1 < argv.length) {
      root = argv[(i += 1)];
    } else if (arg.startsWith("--root=")) {
      root = arg.slice("--root=".length);
    } else if (arg === "--host" && i + 1 < argv.length) {
      host = argv[(i += 1)];
    } else if (arg.startsWith("--host=")) {
      host = arg.slice("--host=".length);
    } else if (arg === "--port" && i + 1 < argv.length) {
      portRaw = argv[(i += 1)];
    } else if (arg.startsWith("--port=")) {
      portRaw = arg.slice("--port=".length);
    }
  }

  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError(`Invalid port: ${portRaw}`);
  }

  return {
    root: path.resolve(root),
    host,
    port,
  };
}

/**
 * Resolves the MIME Content-Type for a served path.
 * @param {string} pathname
 * @returns {string}
 */
export function getContentType(pathname) {
  const base = path.posix.basename(pathname).toLowerCase();
  if (base === "manifest.json") {
    return "application/manifest+json; charset=utf-8";
  }
  const ext = path.posix.extname(base);
  return MIME_TYPES[ext] ?? "application/octet-stream";
}

/**
 * Returns whether the given Content-Type should be compressed with Brotli/Gzip.
 * @param {string} contentType
 * @returns {boolean}
 */
export function isCompressible(contentType) {
  return (
    contentType.startsWith("text/") ||
    contentType.startsWith("application/json") ||
    contentType.startsWith("application/manifest+json") ||
    contentType.startsWith("application/javascript") ||
    contentType.startsWith("application/xml") ||
    contentType.startsWith("image/svg+xml")
  );
}

/**
 * Resolves Cache-Control for a served asset path.
 * Never emits `no-store`, preserving browser back/forward cache (bfcache).
 * @param {string} pathname
 * @returns {string}
 */
export function getCacheControl(pathname) {
  if (pathname.startsWith("/assets/")) {
    return "public, max-age=31536000, immutable";
  }
  if (
    pathname === "/" ||
    pathname === "/index.html" ||
    pathname === "/service-worker.js"
  ) {
    return "no-cache";
  }
  return "public, max-age=3600";
}

/**
 * Negotiates preferred response encoding (`br`, `gzip`, or `null`) from `Accept-Encoding`.
 * @param {string | string[] | undefined} acceptEncoding
 * @returns {"br" | "gzip" | null}
 */
export function negotiateEncoding(acceptEncoding) {
  if (!acceptEncoding) {
    return null;
  }
  const header = Array.isArray(acceptEncoding)
    ? acceptEncoding.join(",")
    : acceptEncoding;

  let brWeight = 0;
  let gzipWeight = 0;

  for (const part of header.split(",")) {
    const [rawName, ...params] = part.trim().toLowerCase().split(";");
    const name = rawName.trim();
    if (name !== "br" && name !== "gzip") {
      continue;
    }

    let q = 1;
    for (const param of params) {
      const [key, value] = param.trim().split("=");
      if (key === "q" && value !== undefined) {
        const parsed = Number.parseFloat(value);
        if (!Number.isNaN(parsed)) {
          q = parsed;
        }
      }
    }

    if (name === "br") {
      brWeight = Math.max(brWeight, q);
    } else if (name === "gzip") {
      gzipWeight = Math.max(gzipWeight, q);
    }
  }

  if (brWeight <= 0 && gzipWeight <= 0) {
    return null;
  }
  return brWeight >= gzipWeight ? "br" : "gzip";
}

/**
 * Checks whether a decoded pathname should fall back to `index.html` for SPA routing.
 * Static directories (`/data/*`, `/images/*`, `/assets/*`) and static file extensions
 * return 404 when missing, while deep-linked product names like `Est.+98+Baseball+Tee`
 * still fall back to `index.html`.
 * @param {string} decodedPath
 * @param {string | string[] | undefined} acceptHeader
 * @returns {boolean}
 */
export function shouldFallbackToSpa(decodedPath, acceptHeader) {
  if (
    STATIC_ROOT_DIRS.has(decodedPath) ||
    STATIC_PREFIXES.some((prefix) => decodedPath.startsWith(prefix))
  ) {
    return false;
  }
  if (STATIC_EXTENSION_RE.test(decodedPath)) {
    return false;
  }
  if (acceptHeader) {
    const accept = Array.isArray(acceptHeader)
      ? acceptHeader.join(",").toLowerCase()
      : acceptHeader.toLowerCase();
    if (
      accept.length > 0 &&
      !accept.includes("text/html") &&
      !accept.includes("*/*")
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Validates and decodes a request pathname, returning null if malformed or unsafe.
 * @param {string} rawUrl
 * @returns {{ decodedPath: string } | { errorStatus: number; message: string }}
 */
function parseSafePathname(rawUrl) {
  const queryIndex = rawUrl.indexOf("?");
  const rawPath = queryIndex === -1 ? rawUrl : rawUrl.slice(0, queryIndex);

  if (rawPath.includes("\0") || rawPath.includes("\\")) {
    return { errorStatus: 403, message: "Forbidden" };
  }

  const rawSegments = rawPath.split("/");
  if (rawSegments.some((segment) => segment === "..")) {
    return { errorStatus: 403, message: "Forbidden" };
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch {
    return { errorStatus: 400, message: "Bad Request" };
  }

  if (
    !decodedPath.startsWith("/") ||
    decodedPath.includes("\0") ||
    decodedPath.includes("\\")
  ) {
    return { errorStatus: 403, message: "Forbidden" };
  }

  const decodedSegments = decodedPath.split("/");
  if (decodedSegments.some((segment) => segment === "..")) {
    return { errorStatus: 403, message: "Forbidden" };
  }

  return { decodedPath };
}

/**
 * Sends a plain-text status response with full security headers.
 * @param {http.ServerResponse} res
 * @param {number} statusCode
 * @param {string} message
 * @param {boolean} isHead
 * @param {Record<string, string>} [extraHeaders]
 */
function sendPlainResponse(
  res,
  statusCode,
  message,
  isHead,
  extraHeaders = {},
) {
  const body = Buffer.from(`${message}\n`, "utf8");
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache",
    "Content-Length": String(body.length),
    ...extraHeaders,
  });
  if (isHead) {
    res.end();
  } else {
    res.end(body);
  }
}

/**
 * Resolves a real file inside `realRootDir`, rejecting escapes and non-files.
 * @param {string} realRootDir
 * @param {string} relativePosixPath
 * @returns {Promise<{ filePath: string; fileStat: import("node:fs").Stats } | "forbidden" | null>}
 */
async function resolveFileInsideRoot(realRootDir, relativePosixPath) {
  const candidate = path.resolve(realRootDir, `.${relativePosixPath}`);
  if (
    candidate !== realRootDir &&
    !candidate.startsWith(`${realRootDir}${path.sep}`)
  ) {
    return "forbidden";
  }

  let fileStat;
  try {
    fileStat = await stat(candidate);
  } catch {
    return null;
  }

  if (!fileStat.isFile()) {
    return null;
  }

  let realFilePath;
  try {
    realFilePath = await realpath(candidate);
  } catch {
    return null;
  }

  if (!realFilePath.startsWith(`${realRootDir}${path.sep}`)) {
    return "forbidden";
  }

  return { filePath: realFilePath, fileStat };
}

/**
 * Creates a Node HTTP server serving the production Vite `dist/` bundle for SHOP.
 * @param {{ root?: string }} [options]
 * @returns {http.Server}
 */
export function createShopServer(options = {}) {
  const configuredRoot = path.resolve(options.root ?? DEFAULT_ROOT_DIR);
  /** @type {Promise<string> | null} */
  let realRootPromise = null;

  const getRealRoot = () => {
    if (!realRootPromise) {
      realRootPromise = realpath(configuredRoot);
    }
    return realRootPromise;
  };

  return http.createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const isHead = method === "HEAD";

    if (method !== "GET" && method !== "HEAD") {
      sendPlainResponse(res, 405, "Method Not Allowed", isHead, {
        Allow: "GET, HEAD",
      });
      return;
    }

    const parsed = parseSafePathname(req.url ?? "/");
    if ("errorStatus" in parsed) {
      sendPlainResponse(res, parsed.errorStatus, parsed.message, isHead);
      return;
    }

    let realRootDir;
    try {
      realRootDir = await getRealRoot();
    } catch {
      sendPlainResponse(res, 500, "Build directory unavailable", isHead);
      return;
    }

    const { decodedPath } = parsed;
    const requestedAssetPath =
      decodedPath === "/" ? "/index.html" : decodedPath;

    let servedPath = requestedAssetPath;
    let resolved = await resolveFileInsideRoot(realRootDir, requestedAssetPath);
    if (resolved === "forbidden") {
      sendPlainResponse(res, 403, "Forbidden", isHead);
      return;
    }

    if (resolved === null) {
      if (!shouldFallbackToSpa(decodedPath, req.headers.accept)) {
        sendPlainResponse(res, 404, "Not Found", isHead);
        return;
      }

      servedPath = "/index.html";
      resolved = await resolveFileInsideRoot(realRootDir, "/index.html");
      if (resolved === null || resolved === "forbidden") {
        sendPlainResponse(res, 404, "Not Found", isHead);
        return;
      }
    }

    const { filePath, fileStat } = resolved;
    const contentType = getContentType(servedPath);
    const cacheControl = getCacheControl(servedPath);
    const compressible = isCompressible(contentType);
    const encoding = compressible
      ? negotiateEncoding(req.headers["accept-encoding"])
      : null;

    const etag = `W/"${fileStat.size.toString(16)}-${Math.trunc(fileStat.mtimeMs).toString(16)}-${encoding ?? "id"}"`;
    const baseHeaders = {
      ...SECURITY_HEADERS,
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      ETag: etag,
      "Last-Modified": fileStat.mtime.toUTCString(),
      ...(compressible ? { Vary: "Accept-Encoding" } : {}),
    };

    const ifNoneMatch = req.headers["if-none-match"];
    if (
      typeof ifNoneMatch === "string" &&
      ifNoneMatch
        .split(",")
        .map((tag) => tag.trim())
        .includes(etag)
    ) {
      res.writeHead(304, baseHeaders);
      res.end();
      return;
    }

    try {
      const rawBuffer = await readFile(filePath);
      let payload = rawBuffer;
      const responseHeaders = { ...baseHeaders };

      if (encoding === "br" && rawBuffer.length > 0) {
        payload = await compressBrotli(rawBuffer, {
          params: {
            [zlibConstants.BROTLI_PARAM_QUALITY]: 4,
          },
        });
        responseHeaders["Content-Encoding"] = "br";
      } else if (encoding === "gzip" && rawBuffer.length > 0) {
        payload = await compressGzip(rawBuffer, { level: 6 });
        responseHeaders["Content-Encoding"] = "gzip";
      }

      responseHeaders["Content-Length"] = String(payload.length);
      res.writeHead(200, responseHeaders);
      if (isHead) {
        res.end();
      } else {
        res.end(payload);
      }
    } catch {
      if (!res.headersSent) {
        sendPlainResponse(res, 500, "Internal Server Error", isHead);
      } else {
        res.end();
      }
    }
  });
}

/**
 * Starts the SHOP production server and resolves once listening.
 * @param {{ root?: string; host?: string; port?: number }} [options]
 */
export async function startServer(options = {}) {
  const root = path.resolve(options.root ?? DEFAULT_ROOT_DIR);
  const host = options.host ?? DEFAULT_HOST;
  const port = options.port ?? DEFAULT_PORT;

  const rootStat = await stat(root).catch(() => null);
  if (!rootStat?.isDirectory()) {
    throw new Error(
      `SHOP build directory does not exist: ${root}. Run "npm run build" first.`,
    );
  }

  const server = createShopServer({ root });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve(undefined);
    });
  });

  const address = server.address();
  const boundPort =
    typeof address === "object" && address !== null ? address.port : port;
  const displayHost = host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;
  const url = `http://${displayHost}:${boundPort}`;

  const close = () =>
    new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
        } else {
          resolve(undefined);
        }
      });
    });

  return { server, url, host, port: boundPort, root, close };
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const cli = parseCliArgs(process.argv.slice(2));
  try {
    const running = await startServer(cli);
    console.log(
      `SHOP production server listening on ${running.url} (serving ${running.root})`,
    );

    const shutdown = async () => {
      await running.close();
      process.exit(0);
    };
    process.once("SIGINT", () => {
      void shutdown();
    });
    process.once("SIGTERM", () => {
      void shutdown();
    });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
