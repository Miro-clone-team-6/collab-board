import type { Meta, StoryObj } from "@storybook/react-vite";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "./Tabs";

const meta = {
  title: "UI/Tabs",
  component: Tabs,
  parameters: { layout: "centered" },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Underline: Story = {
  render: () => (
    <Tabs defaultValue="all" className="w-96">
      <TabsList variant="underline">
        <TabsTrigger value="all">Все доски</TabsTrigger>
        <TabsTrigger value="mine">Мои</TabsTrigger>
        <TabsTrigger value="shared">Общие</TabsTrigger>
        <TabsTrigger value="archived" disabled>
          Архив
        </TabsTrigger>
      </TabsList>
      <TabsContent value="all">
        <p className="text-sm text-muted-foreground">Все доступные доски пространства.</p>
      </TabsContent>
      <TabsContent value="mine">
        <p className="text-sm text-muted-foreground">Доски, созданные вами.</p>
      </TabsContent>
      <TabsContent value="shared">
        <p className="text-sm text-muted-foreground">Доски с совместным доступом.</p>
      </TabsContent>
      <TabsContent value="archived">
        <p className="text-sm text-muted-foreground">Архивные доски.</p>
      </TabsContent>
    </Tabs>
  ),
};

export const Pill: Story = {
  render: () => (
    <Tabs defaultValue="all" className="w-96">
      <TabsList variant="pill">
        <TabsTrigger value="all">Все доски</TabsTrigger>
        <TabsTrigger value="mine">Мои</TabsTrigger>
        <TabsTrigger value="shared">Общие</TabsTrigger>
        <TabsTrigger value="recent">Недавние</TabsTrigger>
      </TabsList>
      <TabsContent value="all">
        <p className="text-sm text-muted-foreground">Показаны все доски.</p>
      </TabsContent>
      <TabsContent value="mine">
        <p className="text-sm text-muted-foreground">Показаны ваши доски.</p>
      </TabsContent>
      <TabsContent value="shared">
        <p className="text-sm text-muted-foreground">Показаны общие доски.</p>
      </TabsContent>
      <TabsContent value="recent">
        <p className="text-sm text-muted-foreground">Недавно открытые доски.</p>
      </TabsContent>
    </Tabs>
  ),
};

export const Segmented: Story = {
  render: () => (
    <Tabs defaultValue="open" className="w-72">
      <TabsList variant="segmented" className="w-full">
        <TabsTrigger value="all">Все</TabsTrigger>
        <TabsTrigger value="open">Открытые</TabsTrigger>
        <TabsTrigger value="resolved">Решённые</TabsTrigger>
      </TabsList>
      <TabsContent value="all">
        <p className="text-sm text-muted-foreground">Все комментарии.</p>
      </TabsContent>
      <TabsContent value="open">
        <p className="text-sm text-muted-foreground">Открытые обсуждения.</p>
      </TabsContent>
      <TabsContent value="resolved">
        <p className="text-sm text-muted-foreground">Решённые обсуждения.</p>
      </TabsContent>
    </Tabs>
  ),
};
