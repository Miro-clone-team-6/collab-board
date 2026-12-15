import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, Layers, Lock, MessageSquare, Scissors, Trash2 } from "lucide-react";

import { Kbd, KbdGroup } from "../kbd/Kbd";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuGroupLabel,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "./ContextMenu";

const meta = {
  title: "UI/ContextMenu",
  component: ContextMenuContent,
  parameters: { layout: "centered" },
} satisfies Meta<typeof ContextMenuContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <ContextMenu>
      <ContextMenuTrigger className="flex h-44 w-80 items-center justify-center rounded-xl border border-dashed bg-card text-sm text-muted-foreground select-none">
        Нажмите правой кнопкой мыши здесь
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuGroup>
          <ContextMenuGroupLabel>Элемент</ContextMenuGroupLabel>
          <ContextMenuItem
            shortcut={
              <KbdGroup>
                <Kbd>Ctrl</Kbd>
                <Kbd>X</Kbd>
              </KbdGroup>
            }
          >
            <Scissors aria-hidden="true" />
            Вырезать
          </ContextMenuItem>
          <ContextMenuItem
            shortcut={
              <KbdGroup>
                <Kbd>Ctrl</Kbd>
                <Kbd>C</Kbd>
              </KbdGroup>
            }
          >
            <Copy aria-hidden="true" />
            Копировать
          </ContextMenuItem>
          <ContextMenuItem shortcut={<Kbd>C</Kbd>}>
            <MessageSquare aria-hidden="true" />
            Комментировать
          </ContextMenuItem>
        </ContextMenuGroup>
        <ContextMenuSeparator />
        <ContextMenuItem shortcut={<Kbd>]</Kbd>}>
          <Layers aria-hidden="true" />
          На передний план
        </ContextMenuItem>
        <ContextMenuItem
          shortcut={
            <KbdGroup>
              <Kbd>Ctrl</Kbd>
              <Kbd>L</Kbd>
            </KbdGroup>
          }
        >
          <Lock aria-hidden="true" />
          Заблокировать
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem tone="destructive" shortcut={<Kbd>Del</Kbd>}>
          <Trash2 aria-hidden="true" />
          Удалить
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  ),
};
