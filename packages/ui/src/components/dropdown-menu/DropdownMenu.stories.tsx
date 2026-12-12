import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, EllipsisVertical, ExternalLink, FolderInput, Pencil, Trash2 } from "lucide-react";

import { Button } from "../button/Button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuGroupLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./DropdownMenu";

const meta = {
  title: "UI/DropdownMenu",
  component: DropdownMenuContent,
  parameters: { layout: "centered" },
} satisfies Meta<typeof DropdownMenuContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BoardActions: Story = {
  render: () => (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="secondary" size="icon" aria-label="Действия с доской" />}
      >
        <EllipsisVertical />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuGroupLabel>Действия</DropdownMenuGroupLabel>
          <DropdownMenuItem>
            <ExternalLink />
            Открыть
          </DropdownMenuItem>
          <DropdownMenuItem>
            <Pencil />
            Переименовать
          </DropdownMenuItem>
          <DropdownMenuItem>
            <Copy />
            Дублировать
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <FolderInput />
            Переместить…
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem tone="destructive">
          <Trash2 />
          Удалить
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  ),
};
