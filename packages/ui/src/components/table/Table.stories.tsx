import type { Meta, StoryObj } from "@storybook/react-vite";

import { Badge } from "../badge/Badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./Table";

const meta = {
  title: "UI/Table",
  component: Table,
  parameters: { layout: "padded" },
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

const rows = [
  {
    name: "Q4 Planning & OKRs",
    owner: "Анна Соколова",
    updated: "2 часа назад",
    status: "Активна",
  },
  { name: "Customer Journey Map", owner: "Иван Петров", updated: "Вчера", status: "Активна" },
  {
    name: "Архитектура синхронизации",
    owner: "Дмитрий Орлов",
    updated: "3 дня назад",
    status: "Черновик",
  },
];

export const Default: Story = {
  render: () => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Название</TableHead>
          <TableHead>Владелец</TableHead>
          <TableHead>Изменено</TableHead>
          <TableHead>Статус</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.name}>
            <TableCell className="font-medium">{row.name}</TableCell>
            <TableCell className="text-muted-foreground">{row.owner}</TableCell>
            <TableCell className="text-muted-foreground">{row.updated}</TableCell>
            <TableCell>
              <Badge variant={row.status === "Активна" ? "success" : "secondary"}>
                {row.status}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  ),
};
