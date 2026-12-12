import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bell, CircleHelp, Search } from "lucide-react";

import { Avatar, AvatarFallback } from "../avatar/Avatar";
import { Button } from "../button/Button";
import { Input } from "../input/Input";
import { Navbar, NavbarActions } from "./Navbar";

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
      <Input
        aria-label="Поиск досок"
        startIcon={<Search />}
        placeholder="Search boards, cards, tags..."
        wrapperClassName="min-w-0 flex-1"
        className="h-9 border-transparent bg-muted focus-visible:border-ring dark:bg-muted"
      />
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
