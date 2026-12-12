import type { Meta, StoryObj } from "@storybook/react-vite";
import { FolderPlus, SearchX } from "lucide-react";

import { Button } from "../button/Button";
import {
  EmptyState,
  EmptyStateActions,
  EmptyStateDescription,
  EmptyStateIcon,
  EmptyStateTitle,
} from "./EmptyState";

const meta = {
  title: "UI/EmptyState",
  component: EmptyState,
  parameters: { layout: "centered" },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <div className="w-[460px]">
      <EmptyState surface="card">
        <EmptyStateIcon>
          <FolderPlus aria-hidden="true" />
        </EmptyStateIcon>
        <EmptyStateTitle>В пространстве пока нет досок</EmptyStateTitle>
        <EmptyStateDescription>
          Создайте первую доску с нуля или импортируйте существующую схему команды.
        </EmptyStateDescription>
        <EmptyStateActions>
          <Button>Новая доска</Button>
          <Button variant="secondary">Импортировать</Button>
        </EmptyStateActions>
      </EmptyState>
    </div>
  ),
};

export const SearchEmpty: Story = {
  render: () => (
    <div className="w-[420px]">
      <EmptyState size="sm">
        <EmptyStateIcon>
          <SearchX aria-hidden="true" />
        </EmptyStateIcon>
        <EmptyStateTitle>Ничего не найдено</EmptyStateTitle>
        <EmptyStateDescription>
          Попробуйте изменить запрос или сбросить активные фильтры.
        </EmptyStateDescription>
        <EmptyStateActions>
          <Button variant="secondary" size="sm">
            Сбросить фильтры
          </Button>
        </EmptyStateActions>
      </EmptyState>
    </div>
  ),
};
