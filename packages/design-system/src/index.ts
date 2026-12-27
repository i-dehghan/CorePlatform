// Framework-neutral custom elements. Native controls remain focusable and
// emit normal composed browser events. CSS variables are the theme contract.
import { LitElement, html, css } from "lit";
export class WcpCard extends LitElement {
  static styles = css`
    :host {
      display: block;
      color: var(--wcp-text);
    }
    section {
      background: var(--wcp-panel);
      border: 1px solid var(--wcp-border);
      border-radius: var(--wcp-radius);
      padding: var(--wcp-card-padding, 20px);
      box-shadow: var(--wcp-shadow);
    }
    ::slotted([slot="title"]) {
      font-weight: 700;
      margin-block: 0 12px;
    }
  `;
  render() {
    return html`<section part="surface">
      <slot name="title"></slot><slot></slot>
    </section>`;
  }
}
export class WcpBadge extends LitElement {
  static properties = { tone: { type: String } };
  tone = "neutral";
  static styles = css`
    :host {
      display: inline-flex;
    }
    span {
      font: 500 12px var(--wcp-font);
      border: 1px solid var(--wcp-border);
      padding: 4px 10px;
      border-radius: 99px;
      background: var(--wcp-panel-raised);
      color: var(--wcp-muted);
      white-space: nowrap;
    }
    span[data-tone="success"] {
      color: var(--wcp-success);
    }
    span[data-tone="warning"] {
      color: var(--wcp-warning);
    }
    span[data-tone="danger"] {
      color: var(--wcp-danger);
    }
  `;
  render() {
    return html`<span part="badge" data-tone=${this.tone}><slot></slot></span>`;
  }
}
export class WcpButton extends LitElement {
  static properties = {
    disabled: { type: Boolean, reflect: true },
    variant: { type: String },
  };
  disabled = false;
  variant = "primary";
  static styles = css`
    :host {
      display: inline-block;
    }
    button {
      font: 600 14px var(--wcp-font);
      color: white;
      background: var(--wcp-accent-solid);
      padding: 11px 16px;
      border: 1px solid transparent;
      border-radius: 10px;
      cursor: pointer;
      min-height: 42px;
    }
    button[data-variant="secondary"] {
      background: var(--wcp-panel-raised);
      border-color: var(--wcp-border);
      color: var(--wcp-text);
    }
    button:focus-visible {
      outline: 2px solid var(--wcp-accent);
      outline-offset: 3px;
    }
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  `;
  render() {
    return html`<button
      part="control"
      type="button"
      data-variant=${this.variant}
      ?disabled=${this.disabled}
    >
      <slot></slot>
    </button>`;
  }
}
export class WcpEmpty extends LitElement {
  static styles = css`
    :host {
      display: block;
    }
    div {
      text-align: center;
      border: 1px dashed var(--wcp-border);
      padding: 34px 16px;
      border-radius: var(--wcp-radius);
      color: var(--wcp-muted);
      font: 14px var(--wcp-font);
    }
    strong {
      display: block;
      color: var(--wcp-text);
      margin-block-end: 6px;
    }
  `;
  render() {
    return html`<div part="empty">
      <strong><slot name="title">موردی یافت نشد</slot></strong
      ><slot></slot>
    </div>`;
  }
}
export class WcpAlert extends LitElement {
  static properties = { tone: { type: String } };
  tone = "neutral";
  static styles = css`
    :host {
      display: block;
    }
    div {
      border: 1px solid var(--wcp-border);
      border-inline-start: 4px solid var(--wcp-accent);
      border-radius: 10px;
      color: var(--wcp-text);
      background: var(--wcp-panel-raised);
      padding: 14px;
      font: 14px var(--wcp-font);
    }
    div[data-tone="danger"] {
      border-inline-start-color: var(--wcp-danger);
    }
    div[data-tone="success"] {
      border-inline-start-color: var(--wcp-success);
    }
  `;
  render() {
    return html`<div
      part="alert"
      role=${this.tone === "danger" ? "alert" : "status"}
      data-tone=${this.tone}
    >
      <slot></slot>
    </div>`;
  }
}
export class WcpSkeleton extends LitElement {
  static styles = css`
    :host {
      display: block;
    }
    div {
      background: var(--wcp-panel-raised);
      border-radius: 10px;
      height: var(--wcp-skeleton-height, 48px);
      animation: pulse 1.3s infinite alternate;
    }
    @keyframes pulse {
      from {
        opacity: 0.5;
      }
      to {
        opacity: 1;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      div {
        animation: none;
      }
    }
  `;
  render() {
    return html`<div
      part="placeholder"
      role="status"
      aria-label="در حال بارگذاری"
    ></div>`;
  }
}
for (const [name, element] of [
  ["wcp-card", WcpCard],
  ["wcp-badge", WcpBadge],
  ["wcp-button", WcpButton],
  ["wcp-empty", WcpEmpty],
  ["wcp-alert", WcpAlert],
  ["wcp-skeleton", WcpSkeleton],
] as const)
  if (!customElements.get(name)) customElements.define(name, element);
