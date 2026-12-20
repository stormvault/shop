import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import "../src/shop-drawer";
import type { ShopDrawer } from "../src/shop-drawer";

function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 1000,
): Promise<void> {
  const start = performance.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      if (predicate()) {
        resolve();
        return;
      }
      if (performance.now() - start > timeoutMs) {
        reject(new Error("Timed out waiting for condition"));
        return;
      }
      requestAnimationFrame(check);
    };
    check();
  });
}

describe("shop-drawer", () => {
  let host: HTMLDivElement;

  beforeEach(async () => {
    await page.viewport(375, 812);
    document.body.style.margin = "0";
    host = document.createElement("div");
    document.body.appendChild(host);
  });

  afterEach(() => {
    host.remove();
  });

  async function mountDrawer(): Promise<{
    drawer: ShopDrawer;
    dialog: HTMLDialogElement;
    sheet: HTMLDivElement;
    dismissTarget: HTMLDivElement;
  }> {
    host.innerHTML = `
      <shop-drawer swipe-open>
        <nav aria-label="Categories">
          <a href="/list/mens_outerwear" aria-current="page">Men's Outerwear</a>
          <a href="/list/ladies_outerwear">Ladies Outerwear</a>
        </nav>
      </shop-drawer>
    `;
    const drawer = host.querySelector("shop-drawer") as ShopDrawer;
    await drawer.updateComplete;
    const dialog = drawer.shadowRoot!.querySelector(
      "dialog",
    ) as HTMLDialogElement;
    const sheet = drawer.shadowRoot!.querySelector(".sheet") as HTMLDivElement;
    const dismissTarget = drawer.shadowRoot!.querySelector(
      ".dismiss-target",
    ) as HTMLDivElement;
    return { drawer, dialog, sheet, dismissTarget };
  }

  it("opens as a modal <dialog> with 256px left white sheet, rgba(0, 0, 0, 0.5) backdrop, and opened-changed events", async () => {
    const { drawer, dialog, sheet } = await mountDrawer();

    expect(drawer.opened).toBe(false);
    expect(drawer.swipeOpen).toBe(true);
    expect(dialog.open).toBe(false);
    expect(dialog.hasAttribute("role")).toBe(false);
    expect(dialog.hasAttribute("aria-modal")).toBe(false);

    const events: boolean[] = [];
    drawer.addEventListener("opened-changed", (event) => {
      events.push(event.detail.value);
    });

    drawer.opened = true;
    await drawer.updateComplete;
    expect(dialog.open).toBe(true);

    await waitForCondition(() => Math.round(dialog.scrollLeft) === 0);

    const sheetRect = sheet.getBoundingClientRect();
    expect(Math.round(sheetRect.left)).toBe(0);
    expect(Math.round(sheetRect.width)).toBe(256);
    expect(Math.round(sheetRect.height)).toBe(812);
    expect(getComputedStyle(sheet).backgroundColor).toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(dialog).scrollSnapType).toContain("x");
    expect(getComputedStyle(dialog, "::backdrop").backgroundColor).toBe(
      "rgba(0, 0, 0, 0.5)",
    );
    expect(events).toEqual([true]);

    // Programmatic opened = false immediately closes <dialog>
    drawer.opened = false;
    await drawer.updateComplete;
    expect(dialog.open).toBe(false);
    expect(events).toEqual([true, false]);
  });

  it("dismisses via horizontal scroll-snap swipe, backdrop click, and Escape cancel event", async () => {
    const { drawer, dialog, dismissTarget } = await mountDrawer();

    // 1. Horizontal scroll-snap swipe to closed stop (scrollLeft = 256)
    drawer.open();
    await drawer.updateComplete;
    await waitForCondition(() => Math.round(dialog.scrollLeft) === 0);

    dialog.scrollTo({ left: 256, behavior: "instant" });
    dialog.dispatchEvent(new Event("scroll"));
    await waitForCondition(() => !drawer.opened && !dialog.open);
    expect(drawer.opened).toBe(false);
    expect(dialog.open).toBe(false);

    // 2. Backdrop click outside the 256px sheet
    drawer.open();
    await drawer.updateComplete;
    await waitForCondition(() => Math.round(dialog.scrollLeft) === 0);

    dismissTarget.click();
    await waitForCondition(() => !drawer.opened && !dialog.open);
    expect(drawer.opened).toBe(false);
    expect(dialog.open).toBe(false);

    // 3. Escape key (`cancel` event on `<dialog>`)
    drawer.open();
    await drawer.updateComplete;
    await waitForCondition(() => Math.round(dialog.scrollLeft) === 0);

    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    await waitForCondition(() => !drawer.opened && !dialog.open);
    expect(drawer.opened).toBe(false);
    expect(dialog.open).toBe(false);
  });

  it("supports JS backdrop scroll fallback calculation and left-edge swipe-open gesture", async () => {
    const { drawer, dialog } = await mountDrawer();

    // Left-edge swipe-open gesture (start at x=8 -> drag right to x=48)
    window.dispatchEvent(
      new PointerEvent("pointerdown", { clientX: 8, clientY: 200 }),
    );
    window.dispatchEvent(
      new PointerEvent("pointermove", { clientX: 48, clientY: 202 }),
    );
    window.dispatchEvent(
      new PointerEvent("pointerup", { clientX: 48, clientY: 202 }),
    );

    await drawer.updateComplete;
    expect(drawer.opened).toBe(true);
    await waitForCondition(() => Math.round(dialog.scrollLeft) === 0);

    // Verify JS scroll fallback computes exact 0..1 --drawer-backdrop progress during mid-swipe drag
    expect(drawer.syncBackdropFromScroll()).toBeCloseTo(1, 2);
    dialog.style.scrollSnapType = "none";
    dialog.scrollTo({ left: 128, behavior: "instant" });
    expect(drawer.syncBackdropFromScroll()).toBeCloseTo(0.5, 2);
    dialog.style.scrollSnapType = "";
  });
});
