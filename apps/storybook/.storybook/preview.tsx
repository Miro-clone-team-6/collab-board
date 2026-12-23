import type { Preview } from "@storybook/react-vite";
import { type ReactNode, useEffect } from "react";
import "@packages/ui/globals.css";

function ThemeClass({ theme, children }: { theme: string; children: ReactNode }) {
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return children;
}

const preview: Preview = {
  globalTypes: {
    theme: {
      toolbar: {
        title: "Theme",
        icon: "paintbrush",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light" },
  decorators: [
    (Story, { globals }) => (
      <ThemeClass theme={String(globals.theme)}>
        <Story />
      </ThemeClass>
    ),
  ],
  parameters: {
    backgrounds: { disable: true },
  },
};

export default preview;
