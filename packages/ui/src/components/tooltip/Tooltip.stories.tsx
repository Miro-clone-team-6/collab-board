import type { Meta, StoryObj } from "@storybook/react-vite";
import { Share2, StickyNote } from "lucide-react";

import { Button } from "../button/Button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./Tooltip";

const meta = {
  title: "UI/Tooltip",
  component: TooltipContent,
  parameters: { layout: "centered" },
} satisfies Meta<typeof TooltipContent>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <TooltipProvider delay={150}>
      <div className="flex items-center gap-3">
        <Tooltip>
          <TooltipTrigger render={<Button variant="secondary" size="icon" aria-label="Стикер" />}>
            <StickyNote />
          </TooltipTrigger>
          <TooltipContent shortcut="S">Добавить стикер</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger render={<Button variant="secondary" />}>
            <Share2 />
            Поделиться
          </TooltipTrigger>
          <TooltipContent positionerProps={{ side: "bottom" }}>
            Скопировать ссылку на доску
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  ),
};
