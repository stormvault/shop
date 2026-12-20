import { css } from "lit";

export const shopFormStyles = css`
  :host {
    display: block;
  }

  :host([hidden]) {
    display: none !important;
  }

  .main-frame {
    margin: 0 auto;
    padding: 0 24px 48px 24px;
    max-width: 900px;
    overflow: hidden;
  }

  .subsection:not([visible]) {
    display: none;
  }

  .empty-cart {
    text-align: center;
    white-space: nowrap;
    color: var(--app-secondary-color);
  }

  h2 {
    font-size: 13px;
  }
`;
