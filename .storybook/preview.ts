import "../packages/design-system/src/tokens.css";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/600.css";
import "../packages/design-system/src/index";
import type { Preview } from "@storybook/web-components-vite";
const preview: Preview = {
  parameters: { layout: "centered" },
  globalTypes: {
    theme: { description: "Theme", toolbar: { items: ["dark", "light"] } },
  },
  initialGlobals: { theme: "dark" },
  decorators: [
    (story, context) => {
      document.documentElement.dataset.theme = context.globals.theme;
      document.documentElement.style.background = "var(--wcp-bg)";
      document.documentElement.style.color = "var(--wcp-text)";
      document.documentElement.style.fontFamily = "var(--wcp-font)";
      return story();
    },
  ],
};
export default preview;
