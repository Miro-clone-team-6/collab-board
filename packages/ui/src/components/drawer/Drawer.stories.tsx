import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../button/Button";
import { Drawer, DrawerContent, DrawerTrigger } from "./Drawer";

const meta = {
  title: "UI/Drawer",
  component: DrawerContent,
  parameters: { layout: "centered" },
} satisfies Meta<typeof DrawerContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { title: "Menu" },
  render: (args) => (
    <Drawer>
      <DrawerTrigger render={<Button variant="outline" />}>Open drawer</DrawerTrigger>
      <DrawerContent {...args}>
        <p className="w-60 p-4 text-sm">Drawer content. Press Escape or click outside to close.</p>
      </DrawerContent>
    </Drawer>
  ),
};
