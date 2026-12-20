import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";
import { shopStaticAssetsPlugin } from "./vite.config";

const chromeExecutablePath =
  process.env.CHROME_PATH || "/usr/bin/google-chrome";

export default defineConfig({
  publicDir: false,
  optimizeDeps: {
    include: ["dompurify", "@oddbird/popover-polyfill"],
  },
  plugins: [shopStaticAssetsPlugin()],
  test: {
    include: ["test/**/*.test.ts"],
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: {
          executablePath: chromeExecutablePath,
        },
      }),
      instances: [{ browser: "chromium" }],
    },
  },
});
