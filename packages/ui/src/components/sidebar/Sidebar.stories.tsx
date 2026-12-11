import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Bell,
  Clock,
  LayoutGrid,
  Plus,
  Settings,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Workflow,
} from "lucide-react";

import { Badge } from "../badge/Badge";
import { Button } from "../button/Button";
import {
  Sidebar,
  SidebarBrand,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarItem,
} from "./Sidebar";

const meta = {
  title: "UI/Sidebar",
  component: Sidebar,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Sidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

function BrandMark() {
  return (
    <SidebarBrand>
      <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <Workflow className="size-4" />
      </span>
      CollabBoard
    </SidebarBrand>
  );
}

export const Boards: Story = {
  render: () => (
    <div className="h-[40rem] bg-canvas-bg">
      <Sidebar>
        <SidebarHeader>
          <BrandMark />
          <Button className="w-full" size="lg">
            <Plus className="size-4" />
            New Board
          </Button>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspaces</SidebarGroupLabel>
            <SidebarItem>
              <LayoutGrid className="size-4" />
              All Boards
            </SidebarItem>
            <SidebarItem active>
              <Clock className="size-4" />
              Recent Activity
            </SidebarItem>
            <SidebarItem>
              <Star className="size-4" />
              Starred
            </SidebarItem>
            <SidebarItem>
              <Share2 className="size-4" />
              Shared Workspaces
            </SidebarItem>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel>Archive & tools</SidebarGroupLabel>
            <SidebarItem>
              <Trash2 className="size-4" />
              Trash
            </SidebarItem>
            <SidebarItem>
              <Settings className="size-4" />
              Workspace Settings
            </SidebarItem>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <div className="rounded-xl bg-generation-subtle px-3 py-3 text-sm text-foreground">
            <p className="flex items-center gap-1.5 font-medium">
              <Sparkles className="size-4 text-generation" />
              CollabBoard AI
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Generate mindmaps, diagrams, and auto-layouts instantly.
            </p>
          </div>
        </SidebarFooter>
      </Sidebar>
    </div>
  ),
};

export const SettingsNav: Story = {
  render: () => (
    <div className="h-[40rem] bg-canvas-bg">
      <Sidebar className="border-r-transparent bg-canvas-bg">
        <SidebarHeader>
          <BrandMark />
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Workspaces</SidebarGroupLabel>
            <SidebarItem>Design Team</SidebarItem>
            <SidebarItem>Engineering</SidebarItem>
            <SidebarItem>Marketing</SidebarItem>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupLabel>System</SidebarGroupLabel>
            <SidebarItem active appearance="solid">
              <Settings className="size-4" />
              Settings
            </SidebarItem>
            <SidebarItem>
              <Trash2 className="size-4" />
              Trash
            </SidebarItem>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <div className="rounded-xl bg-primary px-3 py-3 text-sm text-primary-foreground">
            <p className="flex items-center gap-1.5 font-medium">
              <Sparkles className="size-4" />
              AI Pro Plan
            </p>
            <p className="mt-1 text-xs opacity-80">Active Sync</p>
          </div>
        </SidebarFooter>
      </Sidebar>
    </div>
  ),
};

export const AsLink: Story = {
  render: () => (
    <Sidebar className="h-64">
      <SidebarItem
        active
        render={
          <a href="#boards">
            <LayoutGrid className="size-4" />
            All Boards
          </a>
        }
      />
      <SidebarItem
        render={
          <a href="#recent">
            <Clock className="size-4" />
            Recent
          </a>
        }
      />
    </Sidebar>
  ),
};

export const WithBadge: Story = {
  render: () => (
    <Sidebar className="h-64">
      <SidebarItem>
        <Bell className="size-4" />
        Notifications
        <Badge className="ml-auto" variant="destructive">
          3
        </Badge>
      </SidebarItem>
    </Sidebar>
  ),
};
