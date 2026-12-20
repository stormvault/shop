import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-header";
import { silentScrollTo, type ShopHeader } from "../src/shop-header";

describe("shop-header, shop-toolbar, and silentScrollTo", () => {
  let spacer: HTMLDivElement;
  let host: HTMLDivElement;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    document.body.style.margin = "0";
    silentScrollTo(0);

    host = document.createElement("div");
    spacer = document.createElement("div");
    spacer.style.height = "3000px";
    spacer.style.width = "100%";
    document.body.append(host, spacer);
  });

  afterEach(() => {
    silentScrollTo(0);
    host.remove();
    spacer.remove();
  });

  function mountHeader(withStickyTabs = true): {
    header: ShopHeader;
    tabContainer: HTMLDivElement;
  } {
    host.innerHTML = `
      <style>
        shop-header[no-transitions]::before {
          transition: none !important;
        }
        .left-item, .right-item {
          width: 40px;
          height: 40px;
        }
        .logo {
          text-align: center;
        }
        .logo a {
          display: inline-block;
          font-size: 16px;
          font-weight: 600;
          letter-spacing: 0.3em;
          color: #202020;
          text-decoration: none;
          pointer-events: auto;
        }
        #tabContainer {
          position: relative;
          height: 66px;
        }
        #tabContainer[hidden] {
          display: none !important;
        }
      </style>
      <shop-header no-transitions role="navigation" effects="waterfall" condenses reveals>
        <shop-toolbar>
          <div class="left-item"></div>
          <div class="logo" main-title><a href="/">SHOP</a></div>
          <div class="right-item"></div>
        </shop-toolbar>
        <div id="tabContainer" ${withStickyTabs ? "sticky" : "hidden"}></div>
      </shop-header>
    `;
    const header = host.querySelector("shop-header") as ShopHeader;
    const tabContainer = host.querySelector("#tabContainer") as HTMLDivElement;
    return { header, tabContainer };
  }

  it("matches Polymer desktop 130px layout (64px toolbar + 66px sticky tabs) and waterfall ::before baseline", async () => {
    const { header, tabContainer } = mountHeader(true);
    await header.updateComplete;

    const headerRect = header.getBoundingClientRect();
    expect(headerRect.top).toBe(0);
    expect(headerRect.width).toBe(1280);
    expect(headerRect.height).toBe(130);

    const headerStyle = getComputedStyle(header);
    expect(headerStyle.position).toBe("fixed");
    expect(headerStyle.zIndex).toBe("1");
    expect(headerStyle.backgroundColor).toBe("rgba(255, 255, 255, 0.95)");
    expect(headerStyle.transform).toBe("matrix(1, 0, 0, 1, 0, 0)");
    expect(header.hasAttribute("shadow")).toBe(false);

    const pseudoBefore = getComputedStyle(header, "::before");
    expect(pseudoBefore.height).toBe("10px");
    expect(pseudoBefore.bottom).toBe("-10px");
    expect(pseudoBefore.opacity).toBe("0");
    expect(pseudoBefore.boxShadow).toContain("inset");

    const toolbar = header.querySelector("shop-toolbar")!;
    await toolbar.updateComplete;
    const toolbarRect = toolbar.getBoundingClientRect();
    expect(toolbarRect.height).toBe(64);
    expect(toolbarRect.width).toBe(1280);

    const logo = header.querySelector(".logo") as HTMLDivElement;
    const logoRect = logo.getBoundingClientRect();
    expect(logoRect.left).toBe(56);
    expect(logoRect.width).toBe(1168);

    const tabRect = tabContainer.getBoundingClientRect();
    expect(tabRect.top).toBe(64);
    expect(tabRect.height).toBe(66);
  });

  it("condenses up to -64px keeping sticky 66px tabs pinned at top: 0, activates waterfall shadow, and reveals on scroll up", async () => {
    const { header, tabContainer } = mountHeader(true);
    await header.updateComplete;

    window.scrollTo({ top: 400, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(header.getBoundingClientRect().top).toBe(-64);
    expect(header.getBoundingClientRect().bottom).toBe(66);
    expect(tabContainer.getBoundingClientRect().top).toBe(0);
    expect(tabContainer.getBoundingClientRect().bottom).toBe(66);
    expect(header.hasAttribute("shadow")).toBe(true);
    expect(getComputedStyle(header, "::before").opacity).toBe("1");

    // Scroll up 24px -> reveals 24px (-64 -> -40)
    window.scrollTo({ top: 376, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(header.getBoundingClientRect().top).toBe(-40);
    expect(header.hasAttribute("shadow")).toBe(true);

    // Scroll up another 50px -> fully revealed (0) while still scrolled (shadow remains active)
    window.scrollTo({ top: 326, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(header.getBoundingClientRect().top).toBe(0);
    expect(header.hasAttribute("shadow")).toBe(true);

    // Return to top -> shadow clears
    window.scrollTo({ top: 0, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(header.getBoundingClientRect().top).toBe(0);
    expect(header.hasAttribute("shadow")).toBe(false);
    expect(getComputedStyle(header, "::before").opacity).toBe("0");
  });

  it("supports silentScrollTo(top) without falsely revealing a condensed header on upward route scroll restoration", async () => {
    const { header } = mountHeader(true);
    await header.updateComplete;

    // User scrolls down to 800px -> header condenses to -64px
    window.scrollTo({ top: 800, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;
    expect(header.getBoundingClientRect().top).toBe(-64);

    // Programmatic upward jump to 400px via silentScrollTo must NOT trigger reveal!
    silentScrollTo(400);
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(Math.round(window.scrollY)).toBe(400);
    expect(header.getBoundingClientRect().top).toBe(-64);
    expect(header.hasAttribute("shadow")).toBe(true);

    // Programmatic reset to 0 restores header to top: 0 and clears shadow
    silentScrollTo(0);
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(Math.round(window.scrollY)).toBe(0);
    expect(header.getBoundingClientRect().top).toBe(0);
    expect(header.hasAttribute("shadow")).toBe(false);

    // Programmatic restore from 0 -> 400 condenses header to -64px
    silentScrollTo(400);
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(Math.round(window.scrollY)).toBe(400);
    expect(header.getBoundingClientRect().top).toBe(-64);
    expect(header.hasAttribute("shadow")).toBe(true);
  });

  it("handles 64px non-tab / mobile mode without leaving an orphan shadow when fully condensed", async () => {
    await page.viewport(375, 812);
    const { header, tabContainer } = mountHeader(true);
    await header.updateComplete;

    // Simulate hiding sticky tabs on mobile or non-tab route
    tabContainer.removeAttribute("sticky");
    tabContainer.setAttribute("hidden", "");
    header.resetLayout();
    await header.updateComplete;

    expect(header.getBoundingClientRect().height).toBe(64);

    // Scroll down 300px -> entire 64px toolbar condenses off-screen (bottom = 0), no orphan shadow
    window.scrollTo({ top: 300, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(header.getBoundingClientRect().top).toBe(-64);
    expect(header.getBoundingClientRect().bottom).toBe(0);
    expect(header.hasAttribute("shadow")).toBe(false);

    // Scroll up 20px -> toolbar partially reveals onto screen (bottom = 20 > 0), waterfall shadow activates
    window.scrollTo({ top: 280, behavior: "instant" });
    window.dispatchEvent(new Event("scroll"));
    await header.updateComplete;

    expect(header.getBoundingClientRect().top).toBe(-44);
    expect(header.getBoundingClientRect().bottom).toBe(20);
    expect(header.hasAttribute("shadow")).toBe(true);
  });
});
