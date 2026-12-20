import { LitElement, css, html, type PropertyValues } from "lit";
import { customElement, property } from "lit/decorators.js";
import { shopButtonStyles } from "./shop-button";
import "./shop-image";
import type { ChangeSectionDetail, ShopCategory } from "./types";

@customElement("shop-home")
export class ShopHome extends LitElement {
  static styles = [
    shopButtonStyles,
    css`
      :host {
        display: block;
      }

      :host([hidden]) {
        display: none !important;
      }

      .image-link {
        outline: none;
      }

      .image-link > shop-image::after {
        display: block;
        content: "";
        position: absolute;
        transition-property: opacity;
        transition-duration: 0s;
        transition-delay: 90ms;
        pointer-events: none;
        opacity: 0;
        top: 5px;
        left: 5px;
        right: 5px;
        bottom: 5px;
        outline: #2196f3 auto 5px;
        outline: -webkit-focus-ring-color auto 5px;
      }

      .image-link:focus > shop-image::after,
      .image-link:focus-visible > shop-image::after {
        opacity: 1;
      }

      .item {
        display: block;
        text-decoration: none;
        text-align: center;
        margin-bottom: 40px;
      }

      .item:nth-of-type(3),
      .item:nth-of-type(4) {
        display: inline-block;
        width: 50%;
      }

      shop-image {
        position: relative;
        height: 320px;
        overflow: hidden;
      }

      shop-image::part(img) {
        position: absolute;
        top: 0;
        bottom: 0;
        left: -9999px;
        right: -9999px;
        max-width: none;
      }

      h2 {
        font-size: 1.3em;
        font-weight: 500;
        margin: 32px 0;
      }

      .item:nth-of-type(3) > h2,
      .item:nth-of-type(4) > h2 {
        font-size: 1.1em;
      }

      @media (max-width: 767px) {
        shop-image {
          height: 240px;
        }

        h2 {
          margin: 24px 0;
        }

        .item:nth-of-type(3) > shop-button > a,
        .item:nth-of-type(4) > shop-button > a {
          padding: 8px 24px;
        }
      }
    `,
  ];

  @property({ attribute: false })
  categories: ShopCategory[] = [];

  @property({ type: Boolean, reflect: true })
  visible = false;

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("visible") && this.visible) {
      this.dispatchEvent(
        new CustomEvent<ChangeSectionDetail>("change-section", {
          bubbles: true,
          composed: true,
          detail: { title: "Home" },
        }),
      );
    }
  }

  // Templates intentionally start/end on element tags with no surrounding text so that
  // the inline-block items 3 and 4 sit side by side with zero inter-item whitespace
  // (parity with Polymer's `<template strip-whitespace>`).
  private _renderItem(category: ShopCategory, index: number) {
    // prettier-ignore
    return html`<div class="item"><a class="image-link" href="/list/${category.name}"><shop-image src=${category.image} alt=${category.title} placeholder-img=${category.placeholder} fetchpriority=${index === 0 ? "high" : ""} loading=${index === 0 ? "" : "lazy"}></shop-image></a><h2>${category.title}</h2><shop-button><a aria-label="${category.title} Shop Now" href="/list/${category.name}">Shop Now</a></shop-button></div>`;
  }

  override render() {
    return html`${(this.categories ?? []).map((category, index) =>
      this._renderItem(category, index),
    )}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "shop-home": ShopHome;
  }
}
