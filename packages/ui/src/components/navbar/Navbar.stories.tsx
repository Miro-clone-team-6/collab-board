import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bell, CircleHelp } from "lucide-react";

import { Avatar, AvatarFallback } from "../avatar/Avatar";
import { Button } from "../button/Button";
import { Navbar, NavbarActions, NavbarSearch } from "./Navbar";

const meta = {
  title: "UI/Navbar",
  component: Navbar,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Navbar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Navbar>
      <NavbarSearch placeholder="Search boards, cards, tags..." />
      <NavbarActions>
        <span className="relative">
          <Button variant="ghost" size="icon" aria-label="Notifications">
            <Bell className="size-4" />
          </Button>
          <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-destructive" />
        </span>
        <Button variant="ghost" size="icon" aria-label="Help">
          <CircleHelp className="size-4" />
        </Button>
        <Avatar className="bg-primary after:border-transparent">
          <AvatarFallback className="bg-primary text-xs text-primary-foreground">A</AvatarFallback>
        </Avatar>
      </NavbarActions>
    </Navbar>
  ),
};

export const Compact: Story = {
  render: () => (
    <Navbar>
      <NavbarSearch placeholder="Search boards, canvases, or teammates..." />
      <NavbarActions>
        <Button variant="ghost" size="icon" aria-label="Notifications">
          <Bell className="size-4" />
        </Button>
        <Avatar className="bg-primary after:border-transparent">
          <AvatarFallback className="bg-primary text-xs text-primary-foreground">JD</AvatarFallback>
        </Avatar>
      </NavbarActions>
    </Navbar>
  ),
};
