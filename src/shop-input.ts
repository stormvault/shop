import { css } from "lit";

export const shopInputStyles = css`
  shop-input {
    display: inline-block;
    position: relative;
    margin: 20px 0;
  }

  shop-input > input::placeholder {
    color: transparent;
  }

  shop-input > input::-webkit-input-placeholder {
    color: transparent;
  }

  shop-input > input::-moz-placeholder {
    color: transparent;
  }

  shop-input > input {
    font-size: 1em;
    font-weight: 300;
    color: var(--app-primary-color);
    border: none;
    padding: 8px 0;
    width: 100%;
    outline: none;
  }

  shop-input > input:invalid {
    /* reset the default style in FF */
    box-shadow: none;
  }

  shop-input > shop-md-decorator {
    display: block;
    height: 1px;
    width: 100%;
    margin: auto;
    border-top: 1px solid #ccc;
    position: relative;
    -webkit-transform: translateZ(0);
    transform: translateZ(0);
  }

  shop-input shop-underline {
    display: block;
    height: 2px;
    width: 100%;
    margin: auto;
    background-color: var(--app-accent-color);
    position: absolute;
    top: -1px;
    left: 0;
    -webkit-transform: scale3d(0, 1, 1);
    transform: scale3d(0, 1, 1);
    transition: transform 0.2s ease-in;
  }

  /* input label (0.62 on #202020 = #757575, 4.68:1 WCAG 2.1 AA contrast) */
  shop-input > shop-md-decorator > label {
    display: block;
    pointer-events: none;
    opacity: 0.62;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
    -webkit-transform-origin: 0 0;
    transform-origin: 0 0;
    transition-property: opacity, transform;
    transition-duration: 0.15s;
    transition-timing-function: ease-out;
    will-change: transform;
    -webkit-transform: translate3d(0px, -1.9em, 0px);
    transform: translate3d(0px, -1.9em, 0px);
  }

  /* Accessible DOM error message span + ::after fallback when no .error-msg child is present */
  shop-input > .error-msg {
    position: absolute;
    top: calc(100% - 1px);
    left: 0;
    right: 0;
    font-size: 0.65em;
    color: #dd2c00;
    display: none;
    white-space: nowrap;
    pointer-events: none;
  }

  shop-input > shop-md-decorator > .error-msg,
  shop-input > shop-md-decorator::after {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    font-size: 0.65em;
    color: #dd2c00;
    display: none;
    white-space: nowrap;
    pointer-events: none;
  }

  shop-input > shop-md-decorator::after {
    content: attr(error-message);
  }

  shop-input > input:focus + shop-md-decorator > shop-underline {
    -webkit-transform: scale3d(1, 1, 1);
    transform: scale3d(1, 1, 1);
    transition: transform 0.2s ease-out;
  }

  /* Floating label: focused, populated, valid required, or autofilled */
  shop-input > input:focus + shop-md-decorator > label,
  shop-input > input:not(:placeholder-shown) + shop-md-decorator > label,
  shop-input > input:not(:focus):required:valid + shop-md-decorator > label,
  shop-input > input:-webkit-autofill + shop-md-decorator > label,
  shop-input > input:autofill + shop-md-decorator > label {
    -webkit-transform: translate3d(0px, -3.4em, 0px) scale(0.8, 0.8);
    transform: translate3d(0px, -3.4em, 0px) scale(0.8, 0.8);
    opacity: 1;
  }

  /* Invalid state: underline, error message, and floating red label */
  shop-input
    > input:is(:user-invalid, [aria-invalid="true"]:not(:valid))
    + shop-md-decorator
    > shop-underline {
    background-color: #dd2c00;
    -webkit-transform: scale3d(1, 1, 1);
    transform: scale3d(1, 1, 1);
    transition: transform 0.2s ease-out;
  }

  shop-input
    > input:is(:user-invalid, [aria-invalid="true"]:not(:valid))
    ~ .error-msg,
  shop-input
    > input:is(:user-invalid, [aria-invalid="true"]:not(:valid))
    + shop-md-decorator
    > .error-msg {
    display: block;
  }

  shop-input:not(:has(.error-msg))
    > input:is(:user-invalid, [aria-invalid="true"]:not(:valid))
    + shop-md-decorator[error-message]::after {
    display: block;
  }

  shop-input
    > input:is(:user-invalid, [aria-invalid="true"]:not(:valid))
    + shop-md-decorator
    > label {
    -webkit-transform: translate3d(0px, -3.4em, 0px) scale(0.8, 0.8);
    transform: translate3d(0px, -3.4em, 0px) scale(0.8, 0.8);
    opacity: 1;
    color: #dd2c00;
  }
`;
