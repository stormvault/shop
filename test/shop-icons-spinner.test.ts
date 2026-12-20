import { LitElement, html } from "lit";
import { customElement } from "lit/decorators.js";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import "../src/shop-icon-button";
import {
  SHOP_ICON_PATHS,
  renderIcon,
  type ShopIconName,
} from "../src/shop-icons";
import "../src/shop-spinner";

@customElement("test-icon-helper-host")
class TestIconHelperHost extends LitElement {
  icon: ShopIconName = "shopping-cart";
  size = 32;

  render() {
    return html`<div class="wrap">${renderIcon(this.icon, this.size)}</div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "test-icon-helper-host": TestIconHelperHost;
  }
}

describe("shop-icons, shop-icon-button, and shop-spinner", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders all 6 exact 24x24 SVG paths via <shop-icon> and renderIcon() helper", async () => {
    const expectedNames: ShopIconName[] = [
      "arrow-back",
      "menu",
      "shopping-cart",
      "close",
      "perm-scan-wifi",
      "error",
    ];

    expect(Object.keys(SHOP_ICON_PATHS)).toEqual(expectedNames);

    for (const name of expectedNames) {
      const iconEl = document.createElement("shop-icon");
      iconEl.icon = name;
      document.body.append(iconEl);
      await iconEl.updateComplete;

      expect(iconEl.getAttribute("aria-hidden")).toBe("true");
      const rect = iconEl.getBoundingClientRect();
      expect(rect.width).toBe(24);
      expect(rect.height).toBe(24);

      const svgEl = iconEl.shadowRoot!.querySelector("svg")!;
      expect(svgEl).not.toBeNull();
      expect(svgEl.getAttribute("viewBox")).toBe("0 0 24 24");
      expect(svgEl.getAttribute("aria-hidden")).toBe("true");
      expect(svgEl.getAttribute("fill")).toBe("currentColor");

      const pathEl = svgEl.querySelector("path")!;
      expect(pathEl.getAttribute("d")).toBe(SHOP_ICON_PATHS[name]);
    }

    // Custom host dimensions (e.g. 60x60 on shop-404-warning) scale inner SVG
    const largeIcon = document.createElement("shop-icon");
    largeIcon.icon = "error";
    largeIcon.style.width = "60px";
    largeIcon.style.height = "60px";
    document.body.append(largeIcon);
    await largeIcon.updateComplete;
    const largeSvgRect = largeIcon
      .shadowRoot!.querySelector("svg")!
      .getBoundingClientRect();
    expect(largeSvgRect.width).toBe(60);
    expect(largeSvgRect.height).toBe(60);

    // renderIcon(name, size) helper
    const helperHost = document.createElement("test-icon-helper-host");
    document.body.append(helperHost);
    await helperHost.updateComplete;
    const helperSvg = helperHost.shadowRoot!.querySelector("svg")!;
    expect(helperSvg.getAttribute("width")).toBe("32");
    expect(helperSvg.getAttribute("height")).toBe("32");
    expect(helperSvg.querySelector("path")!.getAttribute("d")).toBe(
      SHOP_ICON_PATHS["shopping-cart"],
    );
  });

  it("renders <shop-icon-button> 40x40 native button with forwarded aria-label, disabled, delegatesFocus, and circular focus-visible feedback", async () => {
    const wrapper = document.createElement("div");
    wrapper.style.setProperty("--app-accent-color", "#172C50");
    wrapper.style.color = "#202020";

    const beforeBtn = document.createElement("button");
    beforeBtn.type = "button";
    beforeBtn.textContent = "Before";

    const btn = document.createElement("shop-icon-button");
    btn.icon = "menu";
    btn.setAttribute("aria-label", "Categories");

    wrapper.append(beforeBtn, btn);
    document.body.append(wrapper);
    await btn.updateComplete;

    const hostRect = btn.getBoundingClientRect();
    expect(hostRect.width).toBe(40);
    expect(hostRect.height).toBe(40);
    expect(getComputedStyle(btn).paddingTop).toBe("8px");

    const nativeBtn = btn.shadowRoot!.querySelector("button")!;
    expect(nativeBtn).not.toBeNull();
    expect(nativeBtn.type).toBe("button");
    expect(nativeBtn.getAttribute("aria-label")).toBe("Categories");
    expect(getComputedStyle(nativeBtn).borderRadius).toBe("50%");

    const svgRect = nativeBtn.querySelector("svg")!.getBoundingClientRect();
    expect(svgRect.width).toBe(24);
    expect(svgRect.height).toBe(24);

    // Click and keyboard activation
    let clicks = 0;
    btn.addEventListener("click", () => {
      clicks += 1;
    });

    await userEvent.click(btn);
    expect(clicks).toBe(1);

    // Keyboard Tab focuses inner button with :focus-visible
    beforeBtn.focus();
    await userEvent.tab();
    expect(btn.shadowRoot!.activeElement).toBe(nativeBtn);
    expect(nativeBtn.matches(":focus-visible")).toBe(true);

    // Dynamic aria-label update forwards to native button
    btn.setAttribute("aria-label", "Shopping cart: 2 items");
    await btn.updateComplete;
    expect(nativeBtn.getAttribute("aria-label")).toBe("Shopping cart: 2 items");

    // Disabled state forwards disabled attribute and prevents clicks
    btn.disabled = true;
    await btn.updateComplete;
    expect(nativeBtn.disabled).toBe(true);
    expect(getComputedStyle(btn).pointerEvents).toBe("none");

    // Custom 34x34 sizing (e.g. shop-cart-item .delete-button) scales inner SVG to 18x18
    const deleteBtn = document.createElement("shop-icon-button");
    deleteBtn.icon = "close";
    deleteBtn.setAttribute("aria-label", "Delete item");
    deleteBtn.style.width = "34px";
    deleteBtn.style.height = "34px";
    wrapper.append(deleteBtn);
    await deleteBtn.updateComplete;
    const deleteSvgRect = deleteBtn
      .shadowRoot!.querySelector("svg")!
      .getBoundingClientRect();
    expect(deleteSvgRect.width).toBe(18);
    expect(deleteSvgRect.height).toBe(18);
  });

  it("renders <shop-spinner> 28x28 indeterminate <progress> when active and hides when inactive", async () => {
    const wrapper = document.createElement("div");
    wrapper.style.setProperty("--app-accent-color", "#172C50");
    const spinner = document.createElement("shop-spinner");
    wrapper.append(spinner);
    document.body.append(wrapper);
    await spinner.updateComplete;

    // Inactive by default: hidden and no <progress> rendered
    expect(spinner.active).toBe(false);
    expect(getComputedStyle(spinner).display).toBe("none");
    expect(spinner.shadowRoot!.querySelector("progress")).toBeNull();

    // Activate spinner
    spinner.active = true;
    await spinner.updateComplete;

    expect(spinner.hasAttribute("active")).toBe(true);
    expect(getComputedStyle(spinner).display).toBe("inline-block");
    const rect = spinner.getBoundingClientRect();
    expect(rect.width).toBe(28);
    expect(rect.height).toBe(28);

    const progress = spinner.shadowRoot!.querySelector("progress")!;
    expect(progress).not.toBeNull();
    expect(progress.getAttribute("aria-label")).toBe("Loading");
    expect(progress.hasAttribute("value")).toBe(false);
    // Indeterminate HTMLProgressElement reports position === -1
    expect(progress.position).toBe(-1);

    const progressStyle = getComputedStyle(progress);
    expect(progressStyle.borderRadius).toBe("50%");
    expect(progressStyle.backgroundImage).toContain("conic-gradient");
    expect(progressStyle.animationName).toBe("shop-spinner-rotate");

    // Verify CSS stylesheet carries both @supports branches, forced-colors, and prefers-reduced-motion
    const sheetText = Array.from(spinner.shadowRoot!.adoptedStyleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules).map((r) => r.cssText))
      .join("\n");
    expect(sheetText).toContain("background-clip: border-area");
    expect(sheetText).toContain("not (background-clip: border-area)");
    expect(sheetText).toContain("radial-gradient");
    expect(sheetText).toContain("forced-colors: active");
    expect(sheetText).toContain("prefers-reduced-motion: reduce");

    // Deactivating hides spinner again
    spinner.active = false;
    await spinner.updateComplete;
    expect(getComputedStyle(spinner).display).toBe("none");
    expect(spinner.shadowRoot!.querySelector("progress")).toBeNull();
  });
});
