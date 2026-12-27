import { html } from "lit";
import type { Meta, StoryObj } from "@storybook/web-components-vite";
const meta: Meta = {
  title: "CorePlatform/Foundation",
  parameters: {
    docs: {
      description: {
        component:
          "Framework-neutral custom elements, RTL/LTR, design tokens, dark/light themes.",
      },
    },
  },
};
export default meta;
export const RTL: StoryObj = {
  render: () =>
    html`<div dir="rtl" style="width:min(420px,90vw);display:grid;gap:14px">
      <wcp-card
        ><h3 slot="title">مدیریت سرویس‌ها</h3>
        <wcp-badge tone="success">فعال</wcp-badge>
        <wcp-badge tone="warning">در انتظار</wcp-badge>
        <p>پیکربندی و کنترل دسترسی مستقل</p>
        <wcp-button>ذخیره</wcp-button>
        <wcp-button variant="secondary">انصراف</wcp-button>
        <wcp-button disabled>غیرفعال</wcp-button></wcp-card
      ><wcp-alert tone="danger">دسترسی مجاز نیست</wcp-alert
      ><wcp-empty>اطلاعاتی برای نمایش وجود ندارد</wcp-empty
      ><wcp-skeleton></wcp-skeleton>
    </div>`,
};
export const LTR: StoryObj = {
  render: () =>
    html`<div dir="ltr" style="width:min(420px,90vw);display:grid;gap:14px">
      <wcp-card
        ><h3 slot="title">Service status</h3>
        <wcp-badge tone="success">Connected</wcp-badge>
        <p>Native controls and theme tokens.</p>
        <wcp-button>Save</wcp-button>
        <wcp-button variant="secondary">Cancel</wcp-button></wcp-card
      ><wcp-alert tone="success">Saved</wcp-alert
      ><wcp-empty
        ><span slot="title">No records yet</span>Start by creating
        one.</wcp-empty
      >
    </div>`,
};
