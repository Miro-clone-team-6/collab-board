"use client";

import { Dialog } from "@base-ui/react/dialog";
import { cn } from "cn";
import type { ComponentProps } from "react";

const Drawer = Dialog.Root;
const DrawerTrigger = Dialog.Trigger;

/** Панель, выезжающая слева поверх страницы. `title` слышит только скринридер. */
function DrawerContent({
  className,
  title,
  children,
  ...props
}: Omit<ComponentProps<typeof Dialog.Popup>, "className" | "title"> & {
  className?: string;
  title: string;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Backdrop
        data-slot="drawer-backdrop"
        className="fixed inset-0 z-50 bg-black/50 transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0"
      />
      <Dialog.Popup
        data-slot="drawer-content"
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex max-w-[85vw] overflow-y-auto bg-background shadow-lg outline-none transition-transform data-ending-style:-translate-x-full data-starting-style:-translate-x-full",
          className,
        )}
        {...props}
      >
        <Dialog.Title className="sr-only">{title}</Dialog.Title>
        {children}
      </Dialog.Popup>
    </Dialog.Portal>
  );
}

export { Drawer, DrawerContent, DrawerTrigger };
