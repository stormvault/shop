export type ShopPage = "home" | "list" | "detail" | "cart" | "checkout" | "404";

export interface ParsedShopRoute {
  page: ShopPage;
  pathname: string;
  categoryName: string;
  itemName: string;
  checkoutState: string;
}

export interface NavigateOptions {
  replace?: boolean;
}

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function make404(pathname: string): ParsedShopRoute {
  return {
    page: "404",
    pathname,
    categoryName: "",
    itemName: "",
    checkoutState: "",
  };
}

/**
 * Parses a SHOP SPA pathname into a strongly typed route descriptor.
 * Matches `/`, `/index.html`, `/list/:category`, `/detail/:category/:item`,
 * `/cart`, `/checkout`, and `/checkout/:state`; all other or malformed paths map to `404`.
 */
export function parseShopRoute(rawPathname: string): ParsedShopRoute {
  const pathOnly = rawPathname.split(/[?#]/)[0] || "/";
  const normalized = pathOnly.startsWith("/") ? pathOnly : `/${pathOnly}`;

  if (normalized === "/" || normalized === "/index.html") {
    return {
      page: "home",
      pathname: normalized,
      categoryName: "",
      itemName: "",
      checkoutState: "",
    };
  }

  // Strip a single trailing slash for non-root paths (e.g. `/cart/` -> `/cart`),
  // while preserving empty segments like `/list//foo` as invalid (404).
  const trimmed =
    normalized.length > 1 && normalized.endsWith("/")
      ? normalized.slice(0, -1)
      : normalized;
  const rawSegments = trimmed.slice(1).split("/");
  if (rawSegments.some((segment) => segment.length === 0)) {
    return make404(normalized);
  }

  const head = rawSegments[0];

  if (head === "list" && rawSegments.length === 2) {
    const categoryName = safeDecode(rawSegments[1]!);
    if (!categoryName) {
      return make404(normalized);
    }
    return {
      page: "list",
      pathname: normalized,
      categoryName,
      itemName: "",
      checkoutState: "",
    };
  }

  if (head === "detail" && rawSegments.length === 3) {
    const categoryName = safeDecode(rawSegments[1]!);
    const itemName = safeDecode(rawSegments[2]!);
    if (!categoryName || !itemName) {
      return make404(normalized);
    }
    return {
      page: "detail",
      pathname: normalized,
      categoryName,
      itemName,
      checkoutState: "",
    };
  }

  if (head === "cart" && rawSegments.length === 1) {
    return {
      page: "cart",
      pathname: normalized,
      categoryName: "",
      itemName: "",
      checkoutState: "",
    };
  }

  if (
    head === "checkout" &&
    (rawSegments.length === 1 || rawSegments.length === 2)
  ) {
    const checkoutState =
      rawSegments.length === 2 ? safeDecode(rawSegments[1]!) : "";
    if (checkoutState === null) {
      return make404(normalized);
    }
    return {
      page: "checkout",
      pathname: normalized,
      categoryName: "",
      itemName: "",
      checkoutState,
    };
  }

  return make404(normalized);
}

/**
 * Lightweight History API SPA router supporting `popstate`, programmatic `navigate()`,
 * and Shadow DOM-aware same-origin `<a>` click interception via `event.composedPath()`.
 */
export class ShopRouter {
  private readonly _onRoute: (route: ParsedShopRoute) => void;
  private readonly _clickRoot: EventTarget;
  private _started = false;
  private _current: ParsedShopRoute;

  private readonly _boundOnPopState = (): void => {
    this._emitCurrent();
  };

  private readonly _boundOnClick = (event: Event): void => {
    if (event instanceof MouseEvent) {
      this._handleClick(event);
    }
  };

  constructor(
    onRoute: (route: ParsedShopRoute) => void,
    clickRoot: EventTarget = window,
  ) {
    this._onRoute = onRoute;
    this._clickRoot = clickRoot;
    this._current = parseShopRoute(window.location.pathname);
  }

  get current(): ParsedShopRoute {
    return this._current;
  }

  start(): ParsedShopRoute {
    if (!this._started) {
      this._started = true;
      window.addEventListener("popstate", this._boundOnPopState);
      this._clickRoot.addEventListener("click", this._boundOnClick);
    }
    return this._emitCurrent();
  }

  stop(): void {
    if (!this._started) {
      return;
    }
    this._started = false;
    window.removeEventListener("popstate", this._boundOnPopState);
    this._clickRoot.removeEventListener("click", this._boundOnClick);
  }

  navigate(path: string, options?: NavigateOptions): ParsedShopRoute {
    const targetUrl = new URL(path, window.location.href);
    const nextHref = targetUrl.pathname + targetUrl.search + targetUrl.hash;
    const currentHref =
      window.location.pathname + window.location.search + window.location.hash;

    if (options?.replace) {
      window.history.replaceState(null, "", nextHref);
    } else if (nextHref !== currentHref) {
      window.history.pushState(null, "", nextHref);
    }

    return this._emitCurrent();
  }

  private _emitCurrent(): ParsedShopRoute {
    this._current = parseShopRoute(window.location.pathname);
    this._onRoute(this._current);
    return this._current;
  }

  private _handleClick(event: MouseEvent): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    let anchor: HTMLAnchorElement | null = null;
    for (const node of event.composedPath()) {
      if (node instanceof HTMLAnchorElement) {
        anchor = node;
        break;
      }
    }

    if (!anchor || !anchor.hasAttribute("href")) {
      return;
    }

    if (
      (anchor.target && anchor.target !== "_self") ||
      anchor.hasAttribute("download")
    ) {
      return;
    }

    const relTokens = (anchor.getAttribute("rel") ?? "").split(/\s+/);
    if (relTokens.includes("external")) {
      return;
    }

    const rawHref = (anchor.getAttribute("href") ?? "").trim();
    if (
      !rawHref ||
      rawHref.startsWith("#") ||
      /^(mailto|tel|javascript):/i.test(rawHref)
    ) {
      return;
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(anchor.href, window.location.href);
    } catch {
      return;
    }

    if (targetUrl.origin !== window.location.origin) {
      return;
    }

    if (
      targetUrl.pathname === window.location.pathname &&
      targetUrl.search === window.location.search &&
      targetUrl.hash !== ""
    ) {
      return;
    }

    event.preventDefault();
    this.navigate(targetUrl.pathname + targetUrl.search + targetUrl.hash);
  }
}
