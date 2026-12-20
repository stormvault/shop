import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-cart-modal";
import type { ShopCartModal } from "../src/shop-cart-modal";

describe("shop-cart-modal", () => {
  let host: HTMLDivElement;

  beforeEach(async () => {
    await page.viewport(1280, 800);
    document.body.style.margin = "0";
    host = document.createElement("div");
    host.style.fontFamily = "Roboto, Noto, sans-serif";
    host.style.fontSize = "13px";
    host.style.lineHeight = "1.5";
    host.style.setProperty("--app-primary-color", "#202020");
    host.style.setProperty("--app-accent-color", "#172C50");
    document.body.appendChild(host);
  });

  afterEach(() => {
    host.remove();
  });

  async function mountModal(): Promise<{
    opener: HTMLButtonElement;
    modal: ShopCartModal;
    dialog: HTMLDialogElement;
  }> {
    host.innerHTML = `
      <style>
        shop-cart-modal[no-transitions] {
          /* Allow deterministic settled-rect inspection in layout tests */
        }
      </style>
      <button id="opener" type="button">Add to Cart</button>
      <shop-cart-modal></shop-cart-modal>
    `;
    const opener = host.querySelector("#opener") as HTMLButtonElement;
    const modal = host.querySelector("shop-cart-modal") as ShopCartModal;
    await modal.updateComplete;
    const dialog = modal.shadowRoot!.querySelector(
      "dialog",
    ) as HTMLDialogElement;
    return { opener, modal, dialog };
  }

  it("matches exact Polymer desktop 344x137px (top: 56px, right: 16px) and mobile 375x137px bottom-sheet baseline", async () => {
    const { opener, modal, dialog } = await mountModal();
    dialog.style.transition = "none";

    const announcements: string[] = [];
    modal.addEventListener("announce", (event) => {
      announcements.push(event.detail);
    });

    opener.focus();
    modal.open();
    await modal.updateComplete;

    expect(modal.opened).toBe(true);
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute("closedby")).toBe("any");
    expect(dialog.getAttribute("aria-label")).toBe("Added to cart");
    expect(dialog.hasAttribute("role")).toBe(false);
    expect(dialog.hasAttribute("aria-modal")).toBe(false);
    expect(announcements).toEqual(["Item added to the cart"]);

    // Verify autofocus on #viewCartAnchor
    const viewCartAnchor = modal.shadowRoot!.querySelector(
      "#viewCartAnchor",
    ) as HTMLAnchorElement;
    expect(viewCartAnchor.hasAttribute("autofocus")).toBe(true);
    expect(modal.shadowRoot!.activeElement).toBe(viewCartAnchor);

    // Desktop 1280x800 outer box: 344x137 at (left: 920, top: 56, right: 1264, bottom: 193)
    const desktopRect = dialog.getBoundingClientRect();
    expect(Math.round(desktopRect.width)).toBe(344);
    expect(Math.round(desktopRect.height)).toBe(137);
    expect(Math.round(desktopRect.top)).toBe(56);
    expect(Math.round(desktopRect.right)).toBe(1264);
    expect(Math.round(desktopRect.left)).toBe(920);
    expect(getComputedStyle(dialog, "::backdrop").backgroundColor).toBe(
      "rgba(0, 0, 0, 0)",
    );

    const buttons = modal.shadowRoot!.querySelectorAll(".modal-button > a");
    expect(buttons.length).toBe(2);
    expect(Math.round(buttons[0]!.getBoundingClientRect().width)).toBe(144);
    expect(Math.round(buttons[0]!.getBoundingClientRect().height)).toBe(41);
    expect(Math.round(buttons[1]!.getBoundingClientRect().width)).toBe(144);
    expect(Math.round(buttons[1]!.getBoundingClientRect().height)).toBe(41);

    const closeBtn = modal.shadowRoot!.querySelector("#closeBtn")!;
    const closeRect = closeBtn.getBoundingClientRect();
    expect(Math.round(closeRect.width)).toBe(40);
    expect(Math.round(closeRect.height)).toBe(40);
    expect(Math.round(closeRect.top)).toBe(61);
    expect(Math.round(closeRect.right)).toBe(1259);

    // Mobile 375x812 outer box: 375x137 full-width bottom sheet at (left: 0, top: 675, bottom: 812)
    await page.viewport(375, 812);
    await new Promise((resolve) => requestAnimationFrame(resolve));

    const mobileRect = dialog.getBoundingClientRect();
    expect(Math.round(mobileRect.width)).toBe(375);
    expect(Math.round(mobileRect.height)).toBe(137);
    expect(Math.round(mobileRect.left)).toBe(0);
    expect(Math.round(mobileRect.bottom)).toBe(812);
  });

  it("restores focus on Escape dismiss, skips focus restore on pointer backdrop dismiss, and supports [data-closing] + outside-pointer fallbacks", async () => {
    const { opener, modal, dialog } = await mountModal();

    // 1. Keyboard Escape dismiss restores focus to opener
    opener.focus();
    expect(document.activeElement).toBe(opener);

    modal.open();
    await modal.updateComplete;
    expect(modal.opened).toBe(true);

    const closeEventPromise = new Promise<void>((resolve) => {
      dialog.addEventListener("close", () => resolve(), { once: true });
    });
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    if (dialog.open) {
      dialog.close();
    }
    await closeEventPromise;
    await modal.updateComplete;

    expect(modal.opened).toBe(false);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(opener);

    // 2. Outside pointer backdrop dismiss (fallback path) closes modal WITHOUT restoring focus to opener
    opener.focus();
    modal.open();
    await modal.updateComplete;

    dialog.dispatchEvent(
      new PointerEvent("pointerdown", { clientX: 100, clientY: 100 }),
    );
    const dismissed = await modal.handleOutsidePointerUp(100, 100, true);
    await modal.updateComplete;

    expect(dismissed).toBe(true);
    expect(modal.opened).toBe(false);
    expect(dialog.open).toBe(false);
    expect(document.activeElement).not.toBe(opener);

    // 3. Discrete exit animation fallback (`forceClosingFallback: true`) toggles `[data-closing]` and awaits animations
    modal.open();
    await modal.updateComplete;
    expect(dialog.open).toBe(true);

    const closePromise = modal.close({ forceClosingFallback: true });
    expect(dialog.hasAttribute("data-closing")).toBe(true);
    await closePromise;

    expect(dialog.hasAttribute("data-closing")).toBe(false);
    expect(dialog.open).toBe(false);
    expect(modal.opened).toBe(false);
  });
});
