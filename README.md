# SHOP

SHOP is a sample e-commerce Progressive Web App rebuilt with Lit v3, strict TypeScript, Vite 6, Workbox v7, and a zero-dependency Node 20+ ESM production server.

![shop screenshot](https://user-images.githubusercontent.com/116360/39545341-c50a9184-4e05-11e8-88e0-0e1f3fa4834b.png)

## Branches

* `main` holds the Lit v3 and TypeScript implementation.
* `master` preserves the original Polymer v3 codebase as a read-only reference for visual and behavioral comparison.

## Architecture

The application keeps the original catalog data, design tokens, and visual layout while replacing legacy Polymer components with web-platform primitives guided by [Modern Web Guidance](https://web.dev/).

* Lit v3 web components with Shadow DOM and strict TypeScript (`src/*.ts`)
* History API routing with code-split lazy views (`shop-list`, `shop-detail`, `shop-cart`, `shop-checkout`, `shop-404-warning`) and a shared `lit-vendor` chunk
* Native `<dialog>` for `<shop-drawer>` and `<shop-cart-modal>`, native `popover="manual"` (with conditional `@oddbird/popover-polyfill` fallback) for `<shop-snackbar>`, and `:focus-visible` keyboard focus styling
* HTML description sanitization via `Element.prototype.setHTML` with a dynamic DOMPurify fallback
* Workbox v7 service worker (`vite-plugin-pwa`, registered post-first-render) that precaches the app shell and caches `/data/*.json` and `/data/images/*` at runtime with `StaleWhileRevalidate`
* Zero-dependency Node `>=20` ESM server (`server/index.mjs`) with Brotli and Gzip compression, immutable asset caching, `no-cache` document and service-worker headers (preserving bfcache), path-traversal protection, SPA history fallback, and strict Content Security Policy with Trusted Types (`lit-html`, `dompurify`, `shop-sw`)

## Requirements

* Node.js `>=20.0.0`
* Google Chrome or Chromium for real-browser Vitest and Playwright suites (defaults to `/usr/bin/google-chrome`, override with `CHROME_PATH`)
* Python 3 with Pillow and NumPy when running the pixel-parity comparison script

## Setup and development

```bash
npm install
npm run dev
```

`npm run dev` starts the Vite dev server and serves `/data/`, `/images/`, and `/manifest.json` directly from the repository root.

## Build and production server

```bash
npm run build
npm run serve:prod
```

`npm run build` outputs the production bundle and Workbox `service-worker.js` to `dist/`. `npm run serve:prod` runs `node server/index.mjs` on `0.0.0.0:8080` by default and accepts `--root`, `--host`, and `--port` flags (or `SHOP_DIST_DIR`, `HOST`, and `PORT` environment variables). You can also preview the static output with `npm run preview`.

## Testing and verification

```bash
# Run formatting, TypeScript typecheck, ESLint, Vitest Browser Mode tests,
# production build, build verification, and Node server tests
npm run verify

# Run Playwright E2E, offline PWA, CSP, and axe-core WCAG 2.1 AA suites
npm run test:e2e

# Compare production Lit v3 screenshots and geometry against the Polymer v3 master baseline
npm run test:parity
```

Individual commands are also available:

* `npm run format:check` checks Prettier formatting across TypeScript and ESM scripts
* `npm run typecheck` runs `tsc --noEmit` in strict mode
* `npm run lint` runs ESLint v9 with `--max-warnings 0` (including Lit, Web Components, and a11y rules)
* `npm test` runs the Vitest Browser Mode unit and integration suite in real Chrome
* `npm run verify:build` verifies `dist/` chunks, `modulepreload`, LCP hero preload, Workbox service worker, and static catalog assets
* `npm run test:server` runs the built-in Node test suite (`test/server.node.test.mjs`) against `server/index.mjs`

## Deploying

App Engine Standard configuration lives in `server/app.yaml` (`runtime: nodejs20`) alongside `server/package.json` and `server/index.mjs`. Build the production assets into `dist/` with `npm run build` before deploying.
