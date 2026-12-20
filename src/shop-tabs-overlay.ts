import { LitElement, css, nothing } from "lit";
import { customElement, property } from "lit/decorators.js";

const TRANSITION_PROPS = ["top", "right", "bottom", "left", "opacity"] as const;
const MAX_TRANSITION_SETTLE_MS = 380;

@customElement("shop-tabs-overlay")
export class ShopTabsOverlay extends LitElement {
  static styles = css`
    :host {
      position: absolute;
      display: none;
      pointer-events: none;
      opacity: 0;
      top: 0;
      right: 0;
      bottom: 0;
      left: 0;
      border-bottom: var(
        --shop-tab-overlay-border-bottom,
        2px solid var(--app-accent-color, currentColor)
      );
      transition-property: top, right, bottom, left, opacity;
    }

    :host([hidden]) {
      display: none !important;
    }

    @media (forced-colors: active) {
      :host {
        border-bottom-color: CanvasText;
      }
    }
  `;

  private _target: HTMLElement | undefined = undefined;
  private _lastTarget: HTMLElement | undefined = undefined;
  private _transitionsInFlight: string[] = [];
  private _kickoffTimerId: number | undefined = undefined;
  private _settleTimerId: number | undefined = undefined;

  @property({ attribute: false })
  get target(): HTMLElement | undefined {
    return this._target;
  }

  set target(newTarget: HTMLElement | undefined) {
    const oldTarget = this._target;
    if (oldTarget === newTarget) {
      return;
    }
    this._target = newTarget;
    this.requestUpdate("target", oldTarget);
    this._targetChanged(newTarget, oldTarget);
  }

  private readonly _handleTransitionEnd = (event: TransitionEvent): void => {
    if (event.target !== this) {
      return;
    }
    const index = this._transitionsInFlight.indexOf(event.propertyName);
    if (index >= 0) {
      this._transitionsInFlight.splice(index, 1);
    }

    if (!this._transitionsInFlight.length) {
      this._moveComplete();
    }
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener("transitionend", this._handleTransitionEnd);
  }

  override disconnectedCallback(): void {
    this.removeEventListener("transitionend", this._handleTransitionEnd);
    this._clearTimers();
    super.disconnectedCallback();
  }

  override render() {
    return nothing;
  }

  private _clearTimers(): void {
    if (this._kickoffTimerId !== undefined) {
      window.clearTimeout(this._kickoffTimerId);
      this._kickoffTimerId = undefined;
    }
    if (this._settleTimerId !== undefined) {
      window.clearTimeout(this._settleTimerId);
      this._settleTimerId = undefined;
    }
  }

  private _targetChanged(
    newTarget: HTMLElement | undefined,
    oldTarget: HTMLElement | undefined,
  ): void {
    if (!this._transitionsInFlight.length) {
      if (this._lastTarget) {
        this._lastTarget.classList.remove("shop-tabs-overlay-static-above");
      }
      this.style.display = "block";
      this._move(oldTarget, newTarget);
      this._lastTarget = this._target;
    }
  }

  private _moveComplete(): void {
    this._clearTimers();
    this._transitionsInFlight = [];

    if (this._lastTarget !== this._target) {
      if (this._lastTarget) {
        this._lastTarget.classList.remove("shop-tabs-overlay-static-above");
      }
      const prev = this._lastTarget;
      this._lastTarget = this._target;
      this._move(prev, this._target);
    } else {
      if (this._lastTarget) {
        this._lastTarget.classList.add("shop-tabs-overlay-static-above");
      }
      this.style.display = "none";
    }
  }

  private _isZeroRect(rect: DOMRect): boolean {
    return (
      rect.top === 0 &&
      rect.right === 0 &&
      rect.bottom === 0 &&
      rect.left === 0 &&
      rect.width === 0 &&
      rect.height === 0
    );
  }

  private _move(
    oldTarget: HTMLElement | undefined,
    newTarget: HTMLElement | undefined,
  ): void {
    this._clearTimers();
    const from = oldTarget ?? newTarget;
    const to = newTarget ?? oldTarget;
    if (!from || !to) {
      this.style.display = "none";
      return;
    }

    const fromOpacity = oldTarget ? 1 : 0;
    const toOpacity = newTarget ? 1 : 0;

    const thisRect = this.getBoundingClientRect();
    const thisStyle = window.getComputedStyle(this);
    const fromRect = from.getBoundingClientRect();
    const toRect = to.getBoundingClientRect();

    const prefersReducedMotion = Boolean(
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
    );

    if (this._isZeroRect(toRect) || prefersReducedMotion) {
      this.style.transitionProperty = "none";
      this.style.opacity = String(toOpacity);
      this._transitionsInFlight = [];
      queueMicrotask(() => this._moveComplete());
      return;
    }

    this.style.transitionProperty = "";

    let top =
      Number.parseFloat(thisStyle.top || "0") + (fromRect.top - thisRect.top);
    let right =
      Number.parseFloat(thisStyle.right || "0") -
      (fromRect.right - thisRect.right);
    let bottom =
      Number.parseFloat(thisStyle.bottom || "0") -
      (fromRect.bottom - thisRect.bottom);
    let left =
      Number.parseFloat(thisStyle.left || "0") +
      (fromRect.left - thisRect.left);

    this.style.transitionDuration = "0s";
    this.style.transitionDelay = "0s";
    const startValues = [
      (this.style.top = `${top}px`),
      (this.style.right = `${right}px`),
      (this.style.bottom = `${bottom}px`),
      (this.style.left = `${left}px`),
      (this.style.opacity = String(fromOpacity)),
    ];

    top += toRect.top - fromRect.top;
    right -= toRect.right - fromRect.right;
    bottom -= toRect.bottom - fromRect.bottom;
    left += toRect.left - fromRect.left;

    const durations = [0.2, 0.2, 0.2, 0.2, 0.2];
    const delays = [0, 0, 0, 0, 0];

    // Delay trailing horizontal edge for Material stretch-then-contract motion
    if (fromRect.left < toRect.left && fromRect.right < toRect.right) {
      delays[3] = 0.1;
    } else if (fromRect.left > toRect.left && fromRect.right > toRect.right) {
      delays[1] = 0.1;
    }

    // Delay trailing vertical edge if tabs wrap vertically
    if (fromRect.top < toRect.top && fromRect.bottom < toRect.bottom) {
      delays[0] = 0.1;
    } else if (fromRect.top > toRect.top && fromRect.bottom > toRect.bottom) {
      delays[2] = 0.1;
    }

    const endValues = [
      `${top}px`,
      `${right}px`,
      `${bottom}px`,
      `${left}px`,
      String(toOpacity),
    ];

    this._transitionsInFlight = [];
    for (let i = 0; i < startValues.length; i += 1) {
      if (startValues[i] === endValues[i]) {
        continue;
      }
      if (durations[i] === 0 && delays[i] === 0) {
        continue;
      }
      this._transitionsInFlight.push(TRANSITION_PROPS[i]);
    }

    if (!this._transitionsInFlight.length) {
      queueMicrotask(() => this._moveComplete());
      return;
    }

    // Force layout flush of initial geometry before arming transitions
    void this.offsetWidth;

    this._kickoffTimerId = window.setTimeout(() => {
      this._kickoffTimerId = undefined;
      this.style.transitionDuration = durations.map((d) => `${d}s`).join(", ");
      this.style.transitionDelay = delays.map((d) => `${d}s`).join(", ");
      this.style.top = `${top}px`;
      this.style.right = `${right}px`;
      this.style.bottom = `${bottom}px`;
      this.style.left = `${left}px`;
      this.style.opacity = String(toOpacity);

      // Guard transitionend-dependent settle with getAnimations().length === 0
      if (
        typeof this.getAnimations === "function" &&
        this.getAnimations().length === 0
      ) {
        this._moveComplete();
        return;
      }

      this._settleTimerId = window.setTimeout(() => {
        this._settleTimerId = undefined;
        this._moveComplete();
      }, MAX_TRANSITION_SETTLE_MS);
    }, 1);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-tabs-overlay": ShopTabsOverlay;
  }
}
