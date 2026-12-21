import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import "./shop-cart-data";
import type { ShopCartData } from "./shop-cart-data";
import type { ShopCartModal } from "./shop-cart-modal";
import "./shop-category-data";
import { CATEGORY_LIST, type ShopCategoryData } from "./shop-category-data";
import type { ShopCheckoutRoute } from "./shop-checkout";
import "./shop-header";
import { silentScrollTo, type ShopHeader } from "./shop-header";
import "./shop-home";
import "./shop-icon-button";
import type { ShopSnackbar } from "./shop-snackbar";
import type {
  AddCartItemDetail,
  AnnounceDetail,
  CartEntry,
  ChangeSectionDetail,
  PropertyChangedDetail,
  SetCartItemDetail,
  ShopCategory,
} from "./types";
import { markPerf } from "./utils/perf";
import {
  ShopRouter,
  type ParsedShopRoute,
  type ShopPage,
} from "./utils/router";

const SERVICE_WORKER_URL = "/service-worker.js";
let cachedSwTrustedUrl: string | null = null;

function getTrustedServiceWorkerUrl(): string {
  if (cachedSwTrustedUrl !== null) {
    return cachedSwTrustedUrl;
  }
  const tt = window.trustedTypes;
  if (!tt) {
    cachedSwTrustedUrl = SERVICE_WORKER_URL;
    return cachedSwTrustedUrl;
  }
  try {
    const policy = tt.createPolicy("shop-sw", {
      createScriptURL: (input: string) => {
        if (input !== SERVICE_WORKER_URL) {
          throw new TypeError(`Disallowed Service Worker URL: ${input}`);
        }
        return input;
      },
    });
    cachedSwTrustedUrl = policy.createScriptURL(
      SERVICE_WORKER_URL,
    ) as unknown as string;
    return cachedSwTrustedUrl;
  } catch {
    return SERVICE_WORKER_URL;
  }
}

markPerf("shop-app - before register");

@customElement("shop-app")
export class ShopApp extends LitElement {
  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
      position: relative;
      padding-top: 130px;
      min-height: calc(100vh + 64px);
      --app-primary-color: #202020;
      --app-secondary-color: #757575;
      --app-accent-color: #172c50;
      --shop-icon-button-ink-color: var(--app-accent-color);
      --shop-spinner-color: var(--app-accent-color);
      -webkit-tap-highlight-color: rgba(0, 0, 0, 0);
      color: var(--app-primary-color);
    }

    shop-header {
      z-index: 1;
      background-color: rgba(255, 255, 255, 0.95);
    }

    shop-icon-button {
      color: var(--app-primary-color);
    }

    .logo {
      text-align: center;
    }

    .logo a {
      font-size: 16px;
      font-weight: 600;
      letter-spacing: 0.3em;
      color: var(--app-primary-color);
      text-decoration: none;
      display: inline-block;
      pointer-events: auto;
    }

    .left-bar-item {
      width: 40px;
    }

    .menu-btn {
      display: none;
    }

    .back-btn {
      display: block;
    }

    .cart-btn-container {
      position: relative;
      width: 40px;
    }

    .cart-btn-container > shop-icon-button {
      display: block;
    }

    .announcer {
      position: fixed;
      height: 0;
      overflow: hidden;
    }

    :host(:not([page="detail"])) .back-btn {
      display: none;
    }

    [hidden] {
      display: none !important;
    }

    #tabContainer {
      position: relative;
      height: 66px;
    }

    #tabContainer > nav {
      height: 100%;
    }

    shop-tabs,
    shop-tab {
      --shop-tab-overlay-border-bottom: 2px solid var(--app-accent-color);
    }

    shop-tabs {
      height: 100%;
    }

    shop-tab {
      margin: 0 10px;
    }

    shop-tab a {
      display: inline-block;
      outline: none;
      padding: 9px 5px;
      font-size: 13px;
      font-weight: 500;
      text-decoration: none;
      color: var(--app-primary-color);
    }

    .cart-badge {
      position: absolute;
      top: -2px;
      right: 0;
      width: 20px;
      height: 20px;
      background-color: var(--app-accent-color);
      border-radius: 50%;
      color: white;
      font-size: 12px;
      font-weight: 500;
      pointer-events: none;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }

    .drawer-list {
      margin: 20px 0;
    }

    .drawer-list a {
      display: block;
      padding: 0 16px;
      line-height: 40px;
      text-decoration: none;
      color: var(--app-secondary-color);
    }

    .drawer-list a[aria-current="page"],
    .drawer-list a.iron-selected {
      color: black;
      font-weight: bold;
    }

    shop-cart-modal {
      z-index: 2;
    }

    shop-drawer {
      z-index: 3;
    }

    .pages {
      flex: 1 0 auto;
      width: 100%;
      max-width: 1440px;
      margin: 0 auto;
    }

    .pages > :not([visible]) {
      display: none;
    }

    footer {
      margin-top: -4px;
      padding-inline: 16px;
      text-align: center;
      line-height: 1.846154;
      overflow-wrap: break-word;
      color: var(--app-secondary-color);
    }

    footer > a {
      color: var(--app-secondary-color);
      text-decoration: underline;
    }

    footer > a:hover,
    footer > a:focus-visible {
      color: var(--app-primary-color);
    }

    .demo-label {
      box-sizing: border-box;
      min-width: 120px;
      width: fit-content;
      max-width: 100%;
      padding: 6px;
      margin: 8px auto 0;
      background-color: var(--app-primary-color);
      color: white;
      text-transform: uppercase;
    }

    @media (forced-colors: active) {
      .demo-label {
        outline: 1px solid CanvasText;
      }
    }

    @media (max-width: 767px) {
      :host {
        padding-top: 64px;
      }

      .menu-btn {
        display: block;
      }

      :host([page="detail"]) .menu-btn {
        display: none;
      }
    }
  `;

  @property({ type: String, reflect: true })
  page: ShopPage = "home";

  @property({ type: Number })
  numItems = 0;

  @property({ type: Boolean })
  smallScreen = false;

  @property({ type: Boolean })
  offline = false;

  @property({ type: Boolean })
  drawerOpened = false;

  @property({ type: Boolean })
  loadComplete = false;

  @property({ type: String })
  categoryName = "";

  @property({ attribute: false })
  categories: ShopCategory[] = CATEGORY_LIST;

  @property({ attribute: false })
  cart: CartEntry[] = [];

  @property({ type: Number })
  total = 0;

  @state()
  private _listCategoryName = "";

  @state()
  private _detailCategoryName = "";

  @state()
  private _detailItemName = "";

  @state()
  private _checkoutSubroute = "";

  @state()
  private _a11yLabel = "";

  @query("#header")
  private _header!: ShopHeader | null;

  @query("#cart")
  private _cartData!: ShopCartData | null;

  @query("shop-category-data")
  private _categoryData!: ShopCategoryData | null;

  private _router: ShopRouter | null = null;
  private _mediaQuery: MediaQueryList | null = null;
  private _cartModal: ShopCartModal | null = null;
  private _networkSnackbar: ShopSnackbar | null = null;
  private _listScrollTop = 0;
  private _lazyLoadStarted = false;
  private _networkListenersAttached = false;
  private _hasLoadedInitialPage = false;
  private _announceTimerId = 0;
  private _layoutResetTimerId = 0;
  private _lazyRaf1 = 0;
  private _lazyRaf2 = 0;

  private readonly _boundMediaChange = (event: MediaQueryListEvent): void => {
    this.smallScreen = event.matches;
    if (!this.smallScreen && this.drawerOpened) {
      this.drawerOpened = false;
    }
  };

  private readonly _boundNetworkChange = (): void => {
    this._notifyNetworkStatus();
  };

  private readonly _boundAddCartItem = (event: Event): void => {
    this._onAddCartItem(event as CustomEvent<AddCartItemDetail>);
  };

  private readonly _boundSetCartItem = (event: Event): void => {
    this._onSetCartItem(event as CustomEvent<SetCartItemDetail>);
  };

  private readonly _boundClearCart = (): void => {
    this._onClearCart();
  };

  private readonly _boundChangeSection = (event: Event): void => {
    this._onChangeSection(event as CustomEvent<ChangeSectionDetail>);
  };

  private readonly _boundAnnounce = (event: Event): void => {
    this._onAnnounce(event as CustomEvent<AnnounceDetail>);
  };

  private readonly _boundInvalidUrl = (): void => {
    this._onFallbackSelectionTriggered();
  };

  constructor() {
    super();
    markPerf("shop-app.created");
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.removeAttribute("unresolved");

    if (typeof window.matchMedia === "function") {
      this._mediaQuery = window.matchMedia("(max-width: 767px)");
      this.smallScreen = this._mediaQuery.matches;
      this._mediaQuery.addEventListener("change", this._boundMediaChange);
    }

    this.addEventListener("add-cart-item", this._boundAddCartItem);
    this.addEventListener("set-cart-item", this._boundSetCartItem);
    this.addEventListener("clear-cart", this._boundClearCart);
    this.addEventListener("change-section", this._boundChangeSection);
    this.addEventListener("announce", this._boundAnnounce);
    this.addEventListener("show-invalid-url-warning", this._boundInvalidUrl);

    this._router = new ShopRouter(
      (route) => this._onRouteChanged(route),
      window,
    );
    this._router.start();
  }

  override disconnectedCallback(): void {
    this._router?.stop();
    this._router = null;

    this._mediaQuery?.removeEventListener("change", this._boundMediaChange);
    this._mediaQuery = null;

    if (this._networkListenersAttached) {
      window.removeEventListener("online", this._boundNetworkChange);
      window.removeEventListener("offline", this._boundNetworkChange);
      this._networkListenersAttached = false;
    }

    this.removeEventListener("add-cart-item", this._boundAddCartItem);
    this.removeEventListener("set-cart-item", this._boundSetCartItem);
    this.removeEventListener("clear-cart", this._boundClearCart);
    this.removeEventListener("change-section", this._boundChangeSection);
    this.removeEventListener("announce", this._boundAnnounce);
    this.removeEventListener("show-invalid-url-warning", this._boundInvalidUrl);

    if (this._announceTimerId) {
      window.clearTimeout(this._announceTimerId);
      this._announceTimerId = 0;
    }
    if (this._layoutResetTimerId) {
      window.clearTimeout(this._layoutResetTimerId);
      this._layoutResetTimerId = 0;
    }
    if (this._lazyRaf1) {
      window.cancelAnimationFrame(this._lazyRaf1);
      this._lazyRaf1 = 0;
    }
    if (this._lazyRaf2) {
      window.cancelAnimationFrame(this._lazyRaf2);
      this._lazyRaf2 = 0;
    }

    super.disconnectedCallback();
  }

  protected override firstUpdated(): void {
    if (this._categoryData && this.categories.length === 0) {
      this.categories = this._categoryData.categories;
    }
    if (this._cartData && this._cartData.cart !== this.cart) {
      this.cart = this._cartData.cart;
      this.numItems = this._cartData.numItems;
      this.total = this._cartData.total;
    }
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("page") || changed.has("smallScreen")) {
      this._header?.resetLayout();
    }
  }

  /** Programmatic SPA navigation helper delegating to `ShopRouter`. */
  navigate(path: string, options?: { replace?: boolean }): ParsedShopRoute {
    if (!this._router) {
      this._router = new ShopRouter(
        (route) => this._onRouteChanged(route),
        window,
      );
      this._router.start();
    }
    return this._router.navigate(path, options);
  }

  private get _shouldShowTabs(): boolean {
    return (
      (this.page === "home" ||
        this.page === "list" ||
        this.page === "detail") &&
      !this.smallScreen
    );
  }

  private get _shouldRenderTabs(): boolean {
    return this._shouldShowTabs && this.loadComplete;
  }

  private get _shouldRenderDrawer(): boolean {
    return this.smallScreen && this.loadComplete;
  }

  private _onRouteChanged(route: ParsedShopRoute): void {
    const previousPage = this._hasLoadedInitialPage ? this.page : "";
    if (previousPage === "list") {
      this._listScrollTop = window.scrollY;
    }

    this.page = route.page;
    this.drawerOpened = false;

    if (route.page === "list") {
      this._listCategoryName = route.categoryName;
    } else if (route.page === "detail") {
      this._detailCategoryName = route.categoryName;
      this._detailItemName = route.itemName;
    }
    this._checkoutSubroute =
      route.page === "checkout" ? route.checkoutState : "";

    this._hasLoadedInitialPage = true;
    const shouldResetLayout = Boolean(previousPage);
    this._loadPageChunk(route.page, shouldResetLayout);
  }

  private _loadPageChunk(page: ShopPage, shouldResetLayout: boolean): void {
    const done = () => this._pageLoaded(shouldResetLayout);
    switch (page) {
      case "list":
        void import("./shop-list").then(done, done);
        break;
      case "detail":
        void import("./shop-detail").then(done, done);
        break;
      case "cart":
        void import("./shop-cart").then(done, done);
        break;
      case "checkout":
        void import("./shop-checkout").then(done, done);
        break;
      case "404":
        void import("./shop-404-warning").then(done, done);
        break;
      default:
        done();
    }
  }

  private _pageLoaded(shouldResetLayout: boolean): void {
    this._ensureLazyLoaded();
    if (shouldResetLayout) {
      if (this._layoutResetTimerId) {
        window.clearTimeout(this._layoutResetTimerId);
      }
      this._layoutResetTimerId = window.setTimeout(() => {
        this._layoutResetTimerId = 0;
        this._header?.resetLayout();
      }, 1);
    }
  }

  private _ensureLazyLoaded(): void {
    if (this.loadComplete || this._lazyLoadStarted) {
      return;
    }
    this._lazyLoadStarted = true;
    this._lazyRaf1 = window.requestAnimationFrame(() => {
      this._lazyRaf1 = 0;
      this._lazyRaf2 = window.requestAnimationFrame(() => {
        this._lazyRaf2 = 0;
        const finishBootstrap = (loaded: boolean) => {
          if (!this.isConnected) {
            return;
          }
          if (import.meta.env.PROD && "serviceWorker" in navigator) {
            void navigator.serviceWorker
              .register(getTrustedServiceWorkerUrl(), { scope: "/" })
              .catch(() => {});
          }
          if (!this._networkListenersAttached) {
            window.addEventListener("online", this._boundNetworkChange);
            window.addEventListener("offline", this._boundNetworkChange);
            this._networkListenersAttached = true;
          }
          this._notifyNetworkStatus();
          if (loaded) {
            this.loadComplete = true;
          }
        };
        void import("./lazy-resources").then(
          () => finishBootstrap(true),
          () => finishBootstrap(false),
        );
      });
    });
  }

  private _notifyNetworkStatus(): void {
    const oldOffline = this.offline;
    this.offline = !navigator.onLine;
    if (this.offline || (!this.offline && oldOffline === true)) {
      if (!this._networkSnackbar) {
        this._networkSnackbar = document.createElement(
          "shop-snackbar",
        ) as ShopSnackbar;
        this.shadowRoot?.appendChild(this._networkSnackbar);
      }
      const message = this.offline ? "You are offline" : "You are online";
      if (typeof this._networkSnackbar.open === "function") {
        this._networkSnackbar.open(message);
      } else {
        this._networkSnackbar.textContent = message;
        void import("./shop-snackbar").then(() => {
          this._networkSnackbar?.open(message);
        });
      }
    }
  }

  private _toggleDrawer(): void {
    this.drawerOpened = !this.drawerOpened;
  }

  private _onDrawerOpenedChanged(
    event: CustomEvent<PropertyChangedDetail<boolean>>,
  ): void {
    this.drawerOpened = event.detail.value;
  }

  private _setMeta(attrName: string, attrValue: string, content: string): void {
    let element = document.head.querySelector(
      `meta[${attrName}="${attrValue}"]`,
    );
    if (!element) {
      element = document.createElement("meta");
      element.setAttribute(attrName, attrValue);
      document.head.appendChild(element);
    }
    element.setAttribute("content", content || "");
  }

  private _onChangeSection(event: CustomEvent<ChangeSectionDetail>): void {
    const detail = event.detail;

    let scrollTop = 0;
    if (this.page === "list") {
      if (this.categoryName === detail.category) {
        scrollTop = this._listScrollTop;
      } else {
        this._listScrollTop = 0;
      }
    }
    silentScrollTo(scrollTop);

    this.categoryName = detail.category || "";

    if (detail.title) {
      document.title = `${detail.title} - SHOP`;
      this._announce(`${detail.title}, loaded`);

      const description = detail.description || document.title;
      const image = detail.image || `${this.baseURI}images/shop-icon-128.png`;

      this._setMeta("property", "og:title", detail.title);
      this._setMeta("property", "og:description", description);
      this._setMeta("property", "og:url", document.location.href);
      this._setMeta("property", "og:image", image);

      this._setMeta("property", "twitter:title", detail.title);
      this._setMeta("property", "twitter:description", description);
      this._setMeta("property", "twitter:url", document.location.href);
      this._setMeta("property", "twitter:image:src", image);
    }
  }

  private _onAddCartItem(event: CustomEvent<AddCartItemDetail>): void {
    if (!this._cartModal) {
      this._cartModal = document.createElement(
        "shop-cart-modal",
      ) as ShopCartModal;
      this.shadowRoot?.appendChild(this._cartModal);
    }
    this._cartData?.addItem(event.detail);
    if (typeof this._cartModal.open === "function") {
      this._cartModal.open();
    } else {
      void import("./shop-cart-modal").then(() => {
        this._cartModal?.open();
      });
    }
    this._announce("Item added to the cart");
  }

  private _onSetCartItem(event: CustomEvent<SetCartItemDetail>): void {
    const detail = event.detail;
    this._cartData?.setItem(detail);
    if (detail.quantity === 0) {
      this._announce("Item deleted");
    } else {
      this._announce(`Quantity changed to ${detail.quantity}`);
    }
  }

  private _onClearCart(): void {
    this._cartData?.clearCart();
    this._announce("Cart cleared");
  }

  private _onAnnounce(event: CustomEvent<AnnounceDetail>): void {
    this._announce(event.detail);
  }

  private _announce(message: string): void {
    this._a11yLabel = "";
    if (this._announceTimerId) {
      window.clearTimeout(this._announceTimerId);
    }
    this._announceTimerId = window.setTimeout(() => {
      this._announceTimerId = 0;
      this._a11yLabel = message;
      const maybeAriaNotify = this as HTMLElement & {
        ariaNotify?: (text: string) => void;
      };
      if (typeof maybeAriaNotify.ariaNotify === "function") {
        maybeAriaNotify.ariaNotify(message);
      }
    }, 100);
  }

  private _onFallbackSelectionTriggered(): void {
    this.page = "404";
    void import("./shop-404-warning");
  }

  private _onCategoriesChanged(
    event: CustomEvent<PropertyChangedDetail<ShopCategory[]>>,
  ): void {
    this.categories = event.detail.value;
  }

  private _onCartChanged(
    event: CustomEvent<PropertyChangedDetail<CartEntry[]>>,
  ): void {
    this.cart = event.detail.value;
  }

  private _onNumItemsChanged(
    event: CustomEvent<PropertyChangedDetail<number>>,
  ): void {
    this.numItems = event.detail.value;
  }

  private _onTotalChanged(
    event: CustomEvent<PropertyChangedDetail<number>>,
  ): void {
    this.total = event.detail.value;
  }

  private _onCheckoutRouteChanged(
    event: CustomEvent<PropertyChangedDetail<ShopCheckoutRoute>>,
  ): void {
    const normalizedSub = (event.detail.value.path ?? "").replace(/^\/+/, "");
    this._checkoutSubroute = normalizedSub;
    const fullPath = normalizedSub ? `/checkout/${normalizedSub}` : "/checkout";
    if (window.location.pathname !== fullPath) {
      window.history.pushState(null, "", fullPath);
    }
  }

  private _computePluralizedQuantity(quantity: number): string {
    return `${quantity} ${quantity === 1 ? "item" : "items"}`;
  }

  override render() {
    const shouldShowTabs = this._shouldShowTabs;
    const shouldRenderTabs = this._shouldRenderTabs;
    const shouldRenderDrawer = this._shouldRenderDrawer;

    return html`
      <shop-analytics key="UA-39334307-16"></shop-analytics>

      <shop-category-data
        @categories-changed=${this._onCategoriesChanged}
      ></shop-category-data>

      <shop-cart-data
        id="cart"
        @cart-changed=${this._onCartChanged}
        @num-items-changed=${this._onNumItemsChanged}
        @total-changed=${this._onTotalChanged}
      ></shop-cart-data>

      <shop-header
        role="navigation"
        id="header"
        effects="waterfall"
        condenses
        reveals
      >
        <shop-toolbar>
          <div class="left-bar-item">
            <shop-icon-button
              class="menu-btn"
              icon="menu"
              aria-label="Categories"
              @click=${this._toggleDrawer}
            ></shop-icon-button>
            <shop-icon-button
              class="back-btn"
              icon="arrow-back"
              href="/list/${this.categoryName}"
              aria-label="Go back"
            ></shop-icon-button>
          </div>
          <div class="logo" main-title>
            <a href="/" aria-label="SHOP Home">SHOP</a>
          </div>
          <div class="cart-btn-container">
            <shop-icon-button
              icon="shopping-cart"
              href="/cart"
              aria-label="Shopping cart: ${this._computePluralizedQuantity(
                this.numItems,
              )}"
            ></shop-icon-button>
            <div
              class="cart-badge"
              aria-hidden="true"
              ?hidden=${!this.numItems}
            >
              ${this.numItems}
            </div>
          </div>
        </shop-toolbar>

        <div
          id="tabContainer"
          ?sticky=${shouldShowTabs}
          ?hidden=${!shouldShowTabs}
        >
          ${
            shouldRenderTabs
              ? html`
                  <nav aria-label="Categories">
                    <shop-tabs
                      .selected=${this.categoryName}
                      attr-for-selected="name"
                    >
                      ${this.categories.map(
                        (category) => html`
                          <shop-tab name=${category.name}>
                            <a href="/list/${category.name}"
                              >${category.title}</a
                            >
                          </shop-tab>
                        `,
                      )}
                    </shop-tabs>
                  </nav>
                `
              : nothing
          }
        </div>
      </shop-header>

      ${
        shouldRenderDrawer
          ? html`
              <shop-drawer
                .opened=${this.drawerOpened}
                swipe-open
                @opened-changed=${this._onDrawerOpenedChanged}
              >
                <nav class="drawer-list" aria-label="Categories">
                  ${this.categories.map(
                    (category) => html`
                      <a
                        name=${category.name}
                        href="/list/${category.name}"
                        class=${
                          this.categoryName === category.name
                            ? "iron-selected"
                            : ""
                        }
                        aria-current=${
                          this.categoryName === category.name ? "page" : nothing
                        }
                        >${category.title}</a
                      >
                    `,
                  )}
                </nav>
              </shop-drawer>
            `
          : nothing
      }

      <div class="pages" role="main">
        <shop-home
          name="home"
          .categories=${this.categories}
          ?visible=${this.page === "home"}
        ></shop-home>

        <shop-list
          name="list"
          .categoryName=${this._listCategoryName}
          .offline=${this.offline}
          ?visible=${this.page === "list"}
        ></shop-list>

        <shop-detail
          name="detail"
          .categoryName=${this._detailCategoryName}
          .itemName=${this._detailItemName}
          .offline=${this.offline}
          ?visible=${this.page === "detail"}
        ></shop-detail>

        <shop-cart
          name="cart"
          .cart=${this.cart}
          .total=${this.total}
          ?visible=${this.page === "cart"}
        ></shop-cart>

        <shop-checkout
          name="checkout"
          .cart=${this.cart}
          .total=${this.total}
          .subroute=${this._checkoutSubroute}
          ?visible=${this.page === "checkout"}
          @route-changed=${this._onCheckoutRouteChanged}
        ></shop-checkout>

        <shop-404-warning
          name="404"
          ?visible=${this.page === "404"}
        ></shop-404-warning>
      </div>

      <footer>
        Made with <a href="https://lit.dev/">Lit</a> by
        <a href="https://www.stormvault.net">Stormvault Networks</a>
        <div class="demo-label">Demo Only</div>
      </footer>

      <div class="announcer" aria-live="assertive">${this._a11yLabel}</div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-app": ShopApp;
  }
}
