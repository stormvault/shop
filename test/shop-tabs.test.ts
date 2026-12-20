import { LitElement, css, html } from "lit";
import { customElement, property } from "lit/decorators.js";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { CATEGORY_LIST } from "../src/shop-category-data";
import { ShopRippleContainer } from "../src/shop-ripple-container";
import "../src/shop-tab";
import type { ShopTab } from "../src/shop-tab";
import "../src/shop-tabs";
import type { ShopTabs } from "../src/shop-tabs";

@customElement("test-nav-tabs-host")
class TestNavTabsHost extends LitElement {
  static styles = css`
    :host {
      display: block;
      --app-primary-color: #202020;
      --app-accent-color: #172c50;
    }

    nav {
      height: 66px;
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
  `;

  @property({ type: String })
  selected = "mens_outerwear";

  render() {
    return html`
      <nav aria-label="Categories">
        <shop-tabs .selected=${this.selected} attr-for-selected="name">
          ${CATEGORY_LIST.map(
            (cat) => html`
              <shop-tab name=${cat.name}>
                <a href="/list/${cat.name}">${cat.title}</a>
              </shop-tab>
            `,
          )}
        </shop-tabs>
      </nav>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "test-nav-tabs-host": TestNavTabsHost;
  }
}

function waitForTabStaticOverlay(tab: HTMLElement): Promise<void> {
  if (tab.classList.contains("shop-tabs-overlay-static-above")) {
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const deadline = performance.now() + 1000;
    const poll = () => {
      if (tab.classList.contains("shop-tabs-overlay-static-above")) {
        resolve();
      } else if (performance.now() > deadline) {
        reject(
          new Error(
            "Timed out waiting for shop-tabs-overlay-static-above to settle",
          ),
        );
      } else {
        window.setTimeout(poll, 15);
      }
    };
    poll();
  });
}

describe("shop-tabs, shop-tab, shop-tabs-overlay, and shop-ripple-container", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("selects active category tab, sets aria-current='page' without tablist/tab roles, and settles animated ink bar", async () => {
    const host = document.createElement("test-nav-tabs-host");
    document.body.append(host);
    await host.updateComplete;

    const tabsEl = host.shadowRoot!.querySelector<ShopTabs>("shop-tabs")!;
    await tabsEl.updateComplete;
    const tabItems = Array.from(
      host.shadowRoot!.querySelectorAll<ShopTab>("shop-tab"),
    );
    expect(tabItems).toHaveLength(4);

    // Semantic navigation rule: no role="tablist" or role="tab" on navigation links
    expect(tabsEl.hasAttribute("role")).toBe(false);
    for (const tab of tabItems) {
      expect(tab.hasAttribute("role")).toBe(false);
      expect(tab.querySelector("a")!.hasAttribute("role")).toBe(false);
    }

    // Active tab 'mens_outerwear' has aria-current="page" and settles static 2px #172C50 underline
    expect(tabsEl.selectedItem).toBe(tabItems[0]);
    expect(tabItems[0].querySelector("a")!.getAttribute("aria-current")).toBe(
      "page",
    );
    expect(tabItems[1].querySelector("a")!.hasAttribute("aria-current")).toBe(
      false,
    );

    await waitForTabStaticOverlay(tabItems[0]);
    const tab0Overlay =
      tabItems[0].shadowRoot!.querySelector<HTMLElement>("#overlay")!;
    expect(getComputedStyle(tab0Overlay).display).toBe("block");
    expect(getComputedStyle(tab0Overlay).borderBottomWidth).toBe("2px");
    expect(getComputedStyle(tab0Overlay).borderBottomColor).toBe(
      "rgb(23, 44, 80)",
    );

    // Switch selection to 'ladies_tshirts': animated stretch-then-contract moves and settles on tab 3
    const selectedItemEvents: Array<HTMLElement | undefined> = [];
    tabsEl.addEventListener("selected-item-changed", (e) => {
      selectedItemEvents.push(
        (e as CustomEvent<{ value: HTMLElement | undefined }>).detail.value,
      );
    });

    host.selected = "ladies_tshirts";
    await host.updateComplete;
    await tabsEl.updateComplete;

    expect(tabsEl.selectedItem).toBe(tabItems[3]);
    expect(selectedItemEvents).toContain(tabItems[3]);
    expect(tabItems[0].querySelector("a")!.hasAttribute("aria-current")).toBe(
      false,
    );
    expect(tabItems[3].querySelector("a")!.getAttribute("aria-current")).toBe(
      "page",
    );
    expect(
      tabItems[0].classList.contains("shop-tabs-overlay-static-above"),
    ).toBe(false);

    await waitForTabStaticOverlay(tabItems[3]);
    const tab3Overlay =
      tabItems[3].shadowRoot!.querySelector<HTMLElement>("#overlay")!;
    expect(getComputedStyle(tab3Overlay).display).toBe("block");

    // Clearing selection (e.g. on '/' Home or '/cart') clears aria-current and underline
    host.selected = "";
    await host.updateComplete;
    await tabsEl.updateComplete;

    expect(tabsEl.selectedItem).toBeUndefined();
    for (const tab of tabItems) {
      expect(tab.querySelector("a")!.hasAttribute("aria-current")).toBe(false);
    }
  });

  it("handles zero-rect hidden container settle without stalling", async () => {
    const host = document.createElement("test-nav-tabs-host");
    host.style.display = "none";
    document.body.append(host);
    await host.updateComplete;

    const tabsEl = host.shadowRoot!.querySelector<ShopTabs>("shop-tabs")!;
    await tabsEl.updateComplete;
    const firstTab = host.shadowRoot!.querySelector<ShopTab>("shop-tab")!;

    await waitForTabStaticOverlay(firstTab);
    expect(firstTab.classList.contains("shop-tabs-overlay-static-above")).toBe(
      true,
    );
  });

  it("activates shop-ripple-container on pointerdown/up and keyboard :focus-visible without double-rippling", async () => {
    const before = document.createElement("button");
    before.type = "button";
    before.textContent = "Before";

    const ripple = document.createElement("shop-ripple-container");
    expect(ripple).toBeInstanceOf(ShopRippleContainer);
    const link = document.createElement("a");
    link.href = "/list/mens_outerwear";
    link.textContent = "Men's Outerwear";
    link.addEventListener("click", (e) => e.preventDefault());
    ripple.append(link);

    document.body.append(before, ripple);
    await ripple.updateComplete;

    // Pointer press activates wave, pointerup releases wave
    ripple.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        button: 0,
        clientX: 10,
        clientY: 10,
      }),
    );
    await ripple.updateComplete;
    expect(ripple.isRippleActive).toBe(true);

    // Focus while _isDown is true does not fail or reset state unexpectedly
    link.focus();
    expect(ripple.isRippleActive).toBe(true);

    ripple.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    await ripple.updateComplete;
    expect(ripple.isRippleActive).toBe(false);

    // Keyboard Tab into link activates :focus-visible ripple, blur clears it
    before.focus();
    await userEvent.tab();
    await ripple.updateComplete;
    expect(document.activeElement).toBe(link);
    expect(ripple.isRippleActive).toBe(true);

    await userEvent.tab();
    await ripple.updateComplete;
    expect(ripple.isRippleActive).toBe(false);
  });
});
