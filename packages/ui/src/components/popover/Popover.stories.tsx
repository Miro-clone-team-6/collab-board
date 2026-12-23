import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../button/Button";
import { Popover, PopoverContent, PopoverDescription, PopoverTrigger } from "./Popover";

const meta = {
  title: "UI/Popover",
  component: PopoverContent,
  parameters: { layout: "centered" },
} satisfies Meta<typeof PopoverContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>Show details</PopoverTrigger>
      <PopoverContent aria-label="Details">
        <PopoverDescription>Press Escape or click outside to close.</PopoverDescription>
      </PopoverContent>
    </Popover>
  ),
};

export const Dismissal: Story = {
  render: () => (
    <div className="flex gap-2">
      <Popover>
        <PopoverTrigger render={<Button variant="outline" />}>Show details</PopoverTrigger>
        <PopoverContent aria-label="Details" positionerProps={{ side: "top", sideOffset: 12 }}>
          <PopoverDescription>Details appear above the trigger.</PopoverDescription>
        </PopoverContent>
      </Popover>
      <Button variant="outline">Outside control</Button>
    </div>
  ),
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Show details" });
    const outside = canvas.getByRole("button", { name: "Outside control" });
    const { ownerDocument } = trigger;

    await userEvent.click(trigger);
    await canvas.findByRole("button", { name: "Show details", expanded: true });
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const popup = ownerDocument.getElementById(trigger.getAttribute("aria-controls") ?? "");
    if (!popup || popup.dataset.side !== "top" || ownerDocument.activeElement !== popup) {
      throw new Error("The focused popover should open above the trigger");
    }

    await userEvent.keyboard("{Escape}");
    await canvas.findByRole("button", { name: "Show details", expanded: false });
    await canvas.findByText("Show details", { selector: ":focus" });

    await userEvent.click(trigger);
    await canvas.findByRole("button", { name: "Show details", expanded: true });
    await userEvent.click(outside);
    await canvas.findByRole("button", { name: "Show details", expanded: false });
    await canvas.findByText("Outside control", { selector: ":focus" });
  },
};
