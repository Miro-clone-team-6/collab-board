"use client";

import { Tabs as Primitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { type ComponentProps, createContext, useContext } from "react";

type TabsVariant = "underline" | "pill" | "segmented";

const TabsVariantContext = createContext<TabsVariant>("underline");

const Tabs = Primitive.Root;

const tabsListVariants = cva("inline-flex items-center", {
  variants: {
    variant: {
      underline: "w-full gap-1 border-b border-border",
      pill: "flex-wrap gap-1.5",
      segmented: "gap-1 rounded-lg bg-muted p-1",
    },
  },
  defaultVariants: {
    variant: "underline",
  },
});

const tabsTriggerVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        underline:
          "-mb-px h-10 border-b-2 border-transparent px-4 text-sm font-medium text-muted-foreground hover:text-foreground data-active:border-primary data-active:font-semibold data-active:text-primary",
        pill: "h-8 rounded-full border border-border bg-card px-4 text-[0.8125rem] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground data-active:border-primary data-active:bg-primary data-active:text-primary-foreground",
        segmented:
          "h-7 flex-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground data-active:bg-card data-active:text-card-foreground data-active:shadow-sm",
      },
    },
    defaultVariants: {
      variant: "underline",
    },
  },
);

type TabsListProps = Omit<ComponentProps<typeof Primitive.List>, "className"> &
  VariantProps<typeof tabsListVariants> & {
    className?: string | undefined;
  };

function TabsList({ className, variant = "underline", ...props }: TabsListProps) {
  const resolvedVariant = variant ?? "underline";

  return (
    <TabsVariantContext value={resolvedVariant}>
      <Primitive.List
        data-slot="tabs-list"
        data-variant={resolvedVariant}
        className={cn(tabsListVariants({ variant: resolvedVariant }), className)}
        {...props}
      />
    </TabsVariantContext>
  );
}

function TabsTrigger({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Tab>, "className"> & {
  className?: string | undefined;
}) {
  const variant = useContext(TabsVariantContext);

  return (
    <Primitive.Tab
      data-slot="tabs-trigger"
      data-variant={variant}
      className={cn(tabsTriggerVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsContent({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Panel>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Panel
      data-slot="tabs-content"
      className={cn("mt-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
export type { TabsListProps, TabsVariant };
