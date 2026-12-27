import type { StorybookConfig } from "@storybook/web-components-vite";
const config: StorybookConfig = {
  core: { disableTelemetry: true },
  stories: ["../stories/**/*.stories.ts"],
  framework: { name: "@storybook/web-components-vite", options: {} },
};
export default config;
