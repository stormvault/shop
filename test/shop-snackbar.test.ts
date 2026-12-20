import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-snackbar";
import {
  hasNativePopoverSupport,
  type ShopSnackbar,
} from "../src/shop-snackbar";

describe("shop-snackbar", () => {
  let host: HTMLDivElement;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    document.body.style.margin = "0";
    host = document.createElement("div");
    host.style.fontFamily = "Roboto, Noto, sans-serif";
    host.style.fontSize = "13px";
    host.style.lineHeight = "1.5";
    host.style.setProperty("--app-primary-color", "#202020");
    document.body.appendChild(host);
  });

  afterEach(() => {
    vi.useRealTimers();
    host.remove();
  });

  it("sets popover='manual' via setAttribute, skips polyfill on native popover engines, and matches exact 344x43.5px desktop & 375x43.5px mobile baseline", async () => {
    const snackbar = document.createElement("shop-snackbar") as ShopSnackbar;
    snackbar.style.transition = "none";
    host.appendChild(snackbar);
    await snackbar.updateComplete;

    expect(hasNativePopoverSupport()).toBe(true);
    expect(snackbar.getAttribute("popover")).toBe("manual");
    expect(snackbar.opened).toBe(false);
    expect(snackbar.matches(":popover-open")).toBe(false);

    const announcements: string[] = [];
    snackbar.addEventListener("announce", (event) => {
      announcements.push(event.detail);
    });

    // Safe textContent rendering (escapes raw HTML tags instead of executing/parsing them)
    snackbar.open("You are offline");
    await snackbar.updateComplete;

    expect(snackbar.opened).toBe(true);
    expect(snackbar.matches(":popover-open")).toBe(true);
    expect(snackbar.textContent).toBe("You are offline");
    expect(announcements).toEqual(["You are offline"]);

    // Desktop 1280x800: 344x43.5 at (left: 480, top: 756.5, right: 824, bottom: 800)
    const desktopRect = snackbar.getBoundingClientRect();
    expect(desktopRect.width).toBe(344);
    expect(desktopRect.height).toBe(43.5);
    expect(desktopRect.left).toBe(480);
    expect(desktopRect.right).toBe(824);
    expect(desktopRect.top).toBe(756.5);
    expect(desktopRect.bottom).toBe(800);

    const computed = getComputedStyle(snackbar);
    expect(computed.backgroundColor).toBe("rgb(32, 32, 32)");
    expect(computed.color).toBe("rgb(255, 255, 255)");
    expect(computed.textAlign).toBe("center");
    expect(computed.visibility).toBe("visible");

    // Mobile 375x812: 375x43.5 full-width at (left: 0, top: 768.5, right: 375, bottom: 812)
    await page.viewport(375, 812);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const mobileRect = snackbar.getBoundingClientRect();
    expect(mobileRect.width).toBe(375);
    expect(mobileRect.height).toBe(43.5);
    expect(mobileRect.left).toBe(0);
    expect(mobileRect.right).toBe(375);
    expect(mobileRect.top).toBe(768.5);
    expect(mobileRect.bottom).toBe(812);
    expect(getComputedStyle(snackbar).zIndex).toBe("1");

    // Verify safe textContent handling on HTML-like string
    snackbar.open("<img src=x onerror=alert(1)>");
    expect(snackbar.querySelector("img")).toBeNull();
    expect(snackbar.textContent).toBe("<img src=x onerror=alert(1)>");

    snackbar.close();
    await snackbar.updateComplete;
    expect(snackbar.opened).toBe(false);
    expect(snackbar.matches(":popover-open")).toBe(false);
  });

  it("auto-dismisses after 4000ms and pauses auto-dismiss while focused inside", async () => {
    vi.useFakeTimers();

    const snackbar = document.createElement("shop-snackbar") as ShopSnackbar;
    const focusableBtn = document.createElement("button");
    focusableBtn.type = "button";
    focusableBtn.textContent = "Retry";
    snackbar.append("You are offline ", focusableBtn);
    host.appendChild(snackbar);
    await snackbar.updateComplete;

    snackbar.open();
    expect(snackbar.opened).toBe(true);
    expect(snackbar.matches(":popover-open")).toBe(true);

    // Advance 3999ms -> still open
    vi.advanceTimersByTime(3999);
    expect(snackbar.opened).toBe(true);

    // Focus inside pauses the auto-dismiss timer
    focusableBtn.focus();
    snackbar.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    vi.advanceTimersByTime(5000);
    expect(snackbar.opened).toBe(true);
    expect(snackbar.matches(":popover-open")).toBe(true);

    // Leaving focus restarts the 4000ms auto-dismiss timer
    focusableBtn.blur();
    snackbar.dispatchEvent(
      new FocusEvent("focusout", {
        bubbles: true,
        relatedTarget: document.body,
      }),
    );
    vi.advanceTimersByTime(3999);
    expect(snackbar.opened).toBe(true);

    vi.advanceTimersByTime(1);
    expect(snackbar.opened).toBe(false);
    expect(snackbar.matches(":popover-open")).toBe(false);
  });
});
