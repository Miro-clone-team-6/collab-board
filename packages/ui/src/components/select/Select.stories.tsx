import type { Meta, StoryObj } from "@storybook/react-vite";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./Select";

const meta = {
  title: "UI/Select",
  component: SelectTrigger,
  parameters: { layout: "centered" },
} satisfies Meta<typeof SelectTrigger>;

export default meta;
type Story = StoryObj<typeof meta>;

const sortOptions = {
  updated: "По дате изменения",
  created: "По дате создания",
  name: "По названию (А–Я)",
} as const;

const timezoneOptions = Object.fromEntries(
  Array.from({ length: 12 }, (_, index) => [
    `utc-${index}`,
    `UTC+${index}:00 — Часовой пояс региона ${index + 1}`,
  ]),
);

export const Default: Story = {
  render: () => (
    <div className="w-64">
      <Select defaultValue="updated" items={sortOptions}>
        <SelectTrigger aria-label="Сортировка досок">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectGroup>
            <SelectGroupLabel>Сортировка</SelectGroupLabel>
            <SelectItem value="updated">{sortOptions.updated}</SelectItem>
            <SelectItem value="created">{sortOptions.created}</SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectItem value="name">{sortOptions.name}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
};

export const StatesAndLongList: Story = {
  render: () => (
    <div className="flex w-64 flex-col gap-4">
      <Select items={timezoneOptions}>
        <SelectTrigger aria-label="Часовой пояс">
          <SelectValue placeholder="Выберите часовой пояс…" />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(timezoneOptions).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select items={sortOptions}>
        <SelectTrigger aria-label="Поле с ошибкой" aria-invalid="true">
          <SelectValue placeholder="Обязательное поле" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="updated">{sortOptions.updated}</SelectItem>
          <SelectItem value="created">{sortOptions.created}</SelectItem>
          <SelectItem value="name">{sortOptions.name}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
};
