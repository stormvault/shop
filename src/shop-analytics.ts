export interface GaFunction {
  (...args: unknown[]): void;
  q?: unknown[][];
  l?: number;
}

declare global {
  interface Window {
    GoogleAnalyticsObject?: string;
    ga?: GaFunction;
  }
}

const DEFAULT_ANALYTICS_SRC = "https://www.google-analytics.com/analytics.js";

function ensureGaQueue(): { ga: GaFunction; wasPredefined: boolean } {
  window.GoogleAnalyticsObject = "ga";
  if (typeof window.ga === "function") {
    return { ga: window.ga, wasPredefined: true };
  }

  const gaFn: GaFunction = (...args: unknown[]) => {
    (gaFn.q ??= []).push(args);
  };
  gaFn.q = [];
  gaFn.l = Date.now();
  window.ga = gaFn;
  return { ga: gaFn, wasPredefined: false };
}

export class ShopAnalytics extends HTMLElement {
  static analyticsSrc = DEFAULT_ANALYTICS_SRC;

  /**
   * Optional override controlling external `<script>` injection.
   * When `null` (default), remote script injection is skipped when `window.ga`
   * was already defined, the browser is offline (`!navigator.onLine`), or
   * running under WebDriver automation (`navigator.webdriver`).
   */
  static disableRemoteScript: boolean | null = null;

  private _initializedKey: string | null = null;

  get key(): string | null {
    return this.getAttribute("key");
  }

  set key(value: string | null) {
    if (value === null) {
      this.removeAttribute("key");
    } else {
      this.setAttribute("key", value);
    }
  }

  connectedCallback(): void {
    const trackingKey = this.getAttribute("key")?.trim();
    if (!trackingKey || this._initializedKey === trackingKey) {
      return;
    }

    this._initializedKey = trackingKey;
    const { ga, wasPredefined } = ensureGaQueue();
    this._maybeInjectScript(wasPredefined);

    ga("create", trackingKey, "auto");
    ga("send", "pageview");
  }

  private _shouldSkipScript(wasPredefined: boolean): boolean {
    if (ShopAnalytics.disableRemoteScript !== null) {
      return ShopAnalytics.disableRemoteScript;
    }
    return wasPredefined || !navigator.onLine || Boolean(navigator.webdriver);
  }

  private _maybeInjectScript(wasPredefined: boolean): void {
    if (this._shouldSkipScript(wasPredefined)) {
      return;
    }

    if (document.querySelector("script[data-shop-analytics]")) {
      return;
    }

    try {
      const script = document.createElement("script");
      script.async = true;
      script.dataset.shopAnalytics = "true";
      script.onerror = () => {
        // Offline / ad-blocker / CSP load failure is a safe no-op.
      };
      script.src = ShopAnalytics.analyticsSrc;

      const anchor = document.body ?? document.head ?? document.documentElement;
      if (anchor?.parentNode) {
        anchor.parentNode.insertBefore(script, anchor);
      } else {
        anchor?.append(script);
      }
    } catch {
      // Strict Trusted Types / CSP environments without a script-url policy degrade safely.
    }
  }
}

if (!customElements.get("shop-analytics")) {
  customElements.define("shop-analytics", ShopAnalytics);
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-analytics": ShopAnalytics;
  }
}
