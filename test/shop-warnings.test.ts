import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { Shop404Warning } from "../src/shop-404-warning";
import { ShopNetworkWarning } from "../src/shop-network-warning";

function mountStage(): HTMLDivElement {
  document.body.style.margin = "0";
  const stage = document.createElement("div");
  stage.style.fontFamily = "Roboto, Noto, sans-serif";
  stage.style.fontSize = "13px";
  stage.style.lineHeight = "1.5";
  stage.style.color = "#202020";
  stage.style.setProperty("--app-primary-color", "#202020");
  stage.style.setProperty("--app-secondary-color", "#757575");
  stage.style.setProperty("--app-accent-color", "#172C50");
  document.body.append(stage);
  return stage;
}

describe("shop-network-warning and shop-404-warning", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("renders shop-404-warning with 60x60 error icon, 26px/300 heading, home CTA, and 240px baseline height", async () => {
    const stage = mountStage();
    const el = document.createElement("shop-404-warning");
    expect(el).toBeInstanceOf(Shop404Warning);
    stage.append(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const icon = root.querySelector("shop-icon")!;
    await icon.updateComplete;
    const h1 = root.querySelector("h1")!;
    const link = root.querySelector("a")!;

    expect(icon.getAttribute("icon")).toBe("error");
    const iconRect = icon.getBoundingClientRect();
    expect(iconRect.width).toBe(60);
    expect(iconRect.height).toBe(60);

    const h1Style = getComputedStyle(h1);
    expect(h1.textContent).toBe("Sorry, we couldn't find that page");
    expect(h1Style.fontSize).toBe("26px");
    expect(h1Style.fontWeight).toBe("300");
    expect(h1Style.lineHeight).toBe("39px");
    expect(h1Style.color).toBe("rgb(117, 117, 117)");

    expect(link.getAttribute("href")).toBe("/");
    expect(link.textContent).toBe("Go to the home page");
    expect(el.getBoundingClientRect().height).toBe(240);
  });

  it("renders shop-network-warning server/offline states, 30x30 wifi icon, and dispatches try-reconnect", async () => {
    const stage = mountStage();
    const el = document.createElement("shop-network-warning");
    expect(el).toBeInstanceOf(ShopNetworkWarning);
    stage.append(el);
    await el.updateComplete;

    const root = el.shadowRoot!;
    const sections = root.querySelectorAll("div");
    const serverSection = sections[0];
    const offlineSection = sections[1];

    // Online server-failure state (offline === false)
    expect(getComputedStyle(serverSection).display).toBe("block");
    expect(getComputedStyle(offlineSection).display).toBe("none");
    expect(serverSection.querySelector("h1")!.textContent).toBe(
      "Couldn't reach the server",
    );

    // Offline state (offline === true)
    el.offline = true;
    await el.updateComplete;

    expect(getComputedStyle(serverSection).display).toBe("none");
    expect(getComputedStyle(offlineSection).display).toBe("block");

    const wifiIcon = offlineSection.querySelector("shop-icon")!;
    await wifiIcon.updateComplete;
    expect(wifiIcon.getAttribute("icon")).toBe("perm-scan-wifi");
    const wifiRect = wifiIcon.getBoundingClientRect();
    expect(wifiRect.width).toBe(30);
    expect(wifiRect.height).toBe(30);

    const offlineH1 = offlineSection.querySelector("h1")!;
    expect(offlineH1.textContent).toBe("No internet connection");
    expect(getComputedStyle(offlineH1).fontSize).toBe("26px");
    expect(getComputedStyle(offlineH1).fontWeight).toBe("300");

    // Clicking Try Again dispatches composed try-reconnect event
    let reconnectCount = 0;
    stage.addEventListener("try-reconnect", () => {
      reconnectCount += 1;
    });

    const retryBtn = root.querySelector("button")!;
    await userEvent.click(retryBtn);
    expect(reconnectCount).toBe(1);
  });
});
