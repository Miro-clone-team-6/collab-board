import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../button/Button";
import { Drawer, DrawerClose, DrawerContent, DrawerTrigger } from "./Drawer";

const meta = {
  title: "UI/Drawer",
  component: DrawerContent,
  parameters: { layout: "centered" },
  argTypes: {
    side: {
      control: "select",
      options: ["left", "right", "bottom"],
    },
  },
} satisfies Meta<typeof DrawerContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { title: "Menu", side: "left" },
  render: (args) => (
    <Drawer>
      <DrawerTrigger render={<Button variant="secondary" />}>Open left drawer</DrawerTrigger>
      <DrawerContent {...args}>
        <div className="flex w-72 flex-col gap-3 p-4">
          <p className="text-sm">Left drawer content. Press Escape or click outside to close.</p>
          <DrawerClose render={<Button variant="secondary" size="sm" />}>Close</DrawerClose>
        </div>
      </DrawerContent>
    </Drawer>
  ),
};

export const Sides: Story = {
  args: { title: "Panel" },
  render: () => (
    <div className="flex flex-wrap gap-2">
      {(["left", "right", "bottom"] as const).map((side) => (
        <Drawer key={side}>
          <DrawerTrigger render={<Button variant="secondary" />}>Open {side}</DrawerTrigger>
          <DrawerContent side={side} title={`Drawer ${side}`}>
            <div className="flex w-80 max-w-full flex-col gap-3 p-4">
              <p className="text-sm">Drawer side: {side}</p>
              <DrawerClose render={<Button variant="secondary" size="sm" />}>Close</DrawerClose>
            </div>
          </DrawerContent>
        </Drawer>
      ))}
    </div>
  ),
};
