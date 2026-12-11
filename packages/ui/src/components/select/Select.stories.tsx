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
