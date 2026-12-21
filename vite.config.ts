import {
  cpSync,
  createReadStream,
  existsSync,
  mkdirSync,
  statSync,
} from "node:fs";
import { extname, resolve, sep } from "node:path";
import { defineConfig, type Plugin, type ResolvedConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const STATIC_DIRS = ["data", "images"] as const;
const STATIC_FILES = ["manifest.json"] as const;

const MIME_TYPES: Record<string, string> = {
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

function resolveStaticAsset(rootDir: string, pathname: string): string | null {
  if (pathname === "/manifest.json") {
    const candidate = resolve(rootDir, "manifest.json");
    return existsSync(candidate) ? candidate : null;
  }

  for (const dir of STATIC_DIRS) {
    const prefix = `/${dir}/`;
    if (pathname.startsWith(prefix)) {
      const baseDir = resolve(rootDir, dir);
      const relative = pathname.slice(prefix.length);
      const candidate = resolve(baseDir, relative);
      if (candidate.startsWith(`${baseDir}${sep}`) && existsSync(candidate)) {
        return candidate;
      }
      return null;
    }
  }

  return null;
}

export function shopStaticAssetsPlugin(): Plugin {
  let resolvedConfig: ResolvedConfig;

  return {
    name: "shop-static-assets",
    configResolved(config) {
      resolvedConfig = config;
    },
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        if (resolvedConfig.command !== "build") {
          return html;
        }

        // Preserve verbatim URLs for static assets copied verbatim by this plugin
        // so Vite does not hash/inline manifest.json, favicons, or LCP preload images.
        return html.replace(
          /<link\b([^>]*?\bhref=(["'])(?:\/?(?:images\/|data\/)|\/?manifest\.json)[^"']*\2[^>]*)>/gi,
          (match, attrs: string) =>
            /\bvite-ignore\b/i.test(attrs)
              ? match
              : `<link${attrs} vite-ignore>`,
        );
      },
    },
    configureServer(server) {
      const rootDir = server.config.root;
      server.middlewares.use((req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
          next();
          return;
        }

        const rawUrl = req.url ?? "/";
        const queryIdx = rawUrl.indexOf("?");
        const rawPath = queryIdx >= 0 ? rawUrl.slice(0, queryIdx) : rawUrl;

        let pathname: string;
        try {
          pathname = decodeURIComponent(rawPath);
        } catch {
          next();
          return;
        }

        const assetPath = resolveStaticAsset(rootDir, pathname);
        if (!assetPath) {
          next();
          return;
        }

        const stats = statSync(assetPath);
        if (!stats.isFile()) {
          next();
          return;
        }

        const contentType =
          pathname === "/manifest.json"
            ? "application/manifest+json; charset=utf-8"
            : (MIME_TYPES[extname(assetPath).toLowerCase()] ??
              "application/octet-stream");

        res.statusCode = 200;
        res.setHeader("Content-Type", contentType);
        res.setHeader("Content-Length", stats.size);

        if (req.method === "HEAD") {
          res.end();
          return;
        }

        createReadStream(assetPath).pipe(res);
      });
    },
    writeBundle() {
      if (resolvedConfig.command !== "build") {
        return;
      }

      const rootDir = resolvedConfig.root;
      const outDir = resolve(rootDir, resolvedConfig.build.outDir);
      mkdirSync(outDir, { recursive: true });

      for (const dir of STATIC_DIRS) {
        const src = resolve(rootDir, dir);
        if (existsSync(src)) {
          cpSync(src, resolve(outDir, dir), { recursive: true });
        }
      }

      for (const file of STATIC_FILES) {
        const src = resolve(rootDir, file);
        if (existsSync(src)) {
          cpSync(src, resolve(outDir, file));
        }
      }
    },
  };
}

export default defineConfig({
  publicDir: false,
  optimizeDeps: {
    entries: ["index.html"],
  },
  build: {
    target: "es2022",
    outDir: "dist",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("/node_modules/lit/") ||
            id.includes("/node_modules/@lit/") ||
            id.includes("/node_modules/lit-html/") ||
            id.includes("/node_modules/lit-element/")
          ) {
            return "lit-vendor";
          }
          return undefined;
        },
      },
    },
  },
  plugins: [
    shopStaticAssetsPlugin(),
    VitePWA({
      strategies: "generateSW",
      filename: "service-worker.js",
      injectRegister: null,
      manifest: false,
      workbox: {
        inlineWorkboxRuntime: true,
        globPatterns: [
          "index.html",
          "manifest.json",
          "assets/*.{js,css}",
          "images/*.{png,jpg,jpeg,svg,webp,ico}",
        ],
        globIgnores: ["data/**/*", "service-worker.js"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/data\//, /^\/images\//, /^\/assets\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            urlPattern: /\/data\/.+\.json$/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "shop-data-json",
              expiration: {
                maxEntries: 50,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
            },
          },
          {
            urlPattern: /\/data\/images\/.+/,
            handler: "StaleWhileRevalidate",
            options: {
              cacheName: "shop-data-images",
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
            },
          },
        ],
      },
    }),
  ],
});
