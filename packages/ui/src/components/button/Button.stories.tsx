import type { Meta, StoryObj } from "@storybook/react-vite";
import { Clock, Ellipsis, Plus, Trash2 } from "lucide-react";

import { Button } from "./Button";

const meta = {
  title: "UI/Button",
  component: Button,
  parameters: { layout: "centered" },
  args: {
    children: "Create Board",
    variant: "default",
    size: "default",
    disabled: false,
    loading: false,
  },
  argTypes: {
    children: { name: "Text", control: "text" },
    variant: {
      control: "select",
      options: ["default", "outline", "secondary", "ghost", "destructive", "link"],
    },
    size: {
      control: "select",
      options: ["default", "xs", "sm", "lg", "icon", "icon-xs", "icon-sm", "icon-lg"],
    },
    disabled: { control: "boolean" },
    loading: { control: "boolean" },
    onClick: { action: "click", table: { disable: true } },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Variants: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button>Create Board</Button>
        <Button disabled>Create Board</Button>
        <Button loading>Creating...</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary">Cancel</Button>
        <Button variant="secondary" disabled>
          Cancel
        </Button>
        <Button variant="secondary" loading>
          Cancelling...
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline">Outline</Button>
        <Button variant="outline" disabled>
          Outline
        </Button>
        <Button variant="outline" loading>
          Loading...
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost">View All</Button>
        <Button variant="ghost" disabled>
          View All
        </Button>
        <Button variant="ghost" loading>
          Loading...
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive">Delete</Button>
        <Button variant="destructive" disabled>
          Delete
        </Button>
        <Button variant="destructive" loading>
          Deleting...
        </Button>
      </div>
    </div>
  ),
};

export const Sizes: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm">Small</Button>
      <Button>Default</Button>
      <Button size="lg">Large</Button>
    </div>
  ),
};

export const Icons: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button>
        <Plus />
        Create Board
      </Button>
      <Button variant="ghost" size="icon" aria-label="History">
        <Clock />
      </Button>
      <Button variant="ghost" size="icon" aria-label="More">
        <Ellipsis />
      </Button>
      <Button variant="destructive" size="icon" aria-label="Delete">
        <Trash2 />
      </Button>
    </div>
  ),
};

export const Outline: Story = {
  args: { variant: "outline", children: "Cancel" },
};

export const Ghost: Story = {
  args: { variant: "ghost", children: "View All" },
};

export const Destructive: Story = {
  args: { variant: "destructive", children: "Delete" },
};

export const Disabled: Story = {
  args: { disabled: true },
};

export const Loading: Story = {
  args: { loading: true, children: "Creating..." },
};
