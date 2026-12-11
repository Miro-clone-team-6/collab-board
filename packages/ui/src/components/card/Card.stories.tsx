import type { Meta, StoryObj } from "@storybook/react-vite";

import { Badge } from "../badge/Badge";
import { Button } from "../button/Button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./Card";

const meta = {
  title: "UI/Card",
  component: Card,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const States: Story = {
  render: () => (
    <div className="grid w-[46rem] max-w-full gap-4 sm:grid-cols-3">
      <Card interactive>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Roadmap Q4</CardTitle>
            <Badge variant="primary">Active</Badge>
          </div>
          <CardDescription>Edited 2 hours ago</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Interactive card with hover elevation.</p>
        </CardContent>
        <CardFooter className="justify-end">
          <Button size="sm" variant="secondary">
            Open
          </Button>
        </CardFooter>
      </Card>

      <Card selected>
        <CardHeader>
          <CardTitle>Selected Board</CardTitle>
          <CardDescription>Primary border & ring</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Highlighted active selection state.</p>
        </CardContent>
      </Card>

      <Card disabled>
        <CardHeader>
          <CardTitle>Archived Board</CardTitle>
          <CardDescription>Disabled state</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">Non-interactive dimmed card.</p>
        </CardContent>
      </Card>
    </div>
  ),
};
