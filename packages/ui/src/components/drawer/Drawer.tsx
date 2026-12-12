"use client";

import { Dialog } from "@base-ui/react/dialog";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

const Drawer = Dialog.Root;
const DrawerTrigger = Dialog.Trigger;
const DrawerClose = Dialog.Close;

const drawerContentVariants = cva(
  "fixed z-50 flex overflow-y-auto bg-card text-card-foreground shadow-lg outline-none transition-transform duration-200 ease-out",
  {
    variants: {
      side: {
        left: "inset-y-0 left-0 max-w-[85vw] border-r data-ending-style:-translate-x-full data-starting-style:-translate-x-full",
        right:
          "inset-y-0 right-0 max-w-[85vw] border-l data-ending-style:translate-x-full data-starting-style:translate-x-full",
        bottom:
          "inset-x-0 bottom-0 max-h-[85dvh] flex-col rounded-t-2xl border-t data-ending-style:translate-y-full data-starting-style:translate-y-full",
      },
    },
    defaultVariants: {
      side: "left",
    },
  },
);

type DrawerSide = NonNullable<VariantProps<typeof drawerContentVariants>["side"]>;

/** Выезжающая панель (`left`, `right`, `bottom`). `title` слышит скринридер. */
function DrawerContent({
  className,
  side = "left",
  title,
  children,
  ...props
}: Omit<ComponentProps<typeof Dialog.Popup>, "className" | "title"> & {
  className?: string | undefined;
  side?: DrawerSide | undefined;
  title: string;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop
        data-slot="drawer-backdrop"
        className="fixed inset-0 z-50 bg-overlay transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
      />
      <Dialog.Popup
        data-slot="drawer-content"
        data-side={side}
        className={cn(drawerContentVariants({ side }), className)}
        {...props}
      >
        <Dialog.Title className="sr-only">{title}</Dialog.Title>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

export { Drawer, DrawerClose, DrawerContent, DrawerTrigger };
export type { DrawerSide };
