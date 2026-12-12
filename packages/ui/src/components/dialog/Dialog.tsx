"use client";

import { Dialog as Primitive } from "@base-ui/react/dialog";
import { cn } from "cn";
import { X } from "lucide-react";
import type { ComponentProps } from "react";

import { Button } from "../button/Button";
import { typographyVariants } from "../typography/Typography";

const Dialog = Primitive.Root;
const DialogTrigger = Primitive.Trigger;
const DialogClose = Primitive.Close;

type DialogContentProps = Omit<ComponentProps<typeof Primitive.Popup>, "className"> & {
  className?: string | undefined;
  showCloseButton?: boolean | undefined;
  closeLabel?: string | undefined;
};

function DialogContent({
  className,
  showCloseButton = true,
  closeLabel = "Закрыть",
  children,
  ...props
}: DialogContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Backdrop
        data-slot="dialog-backdrop"
        className="fixed inset-0 z-50 bg-overlay backdrop-blur-[4px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
      />
      <Primitive.Popup
        data-slot="dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-2xl outline-none transition-all duration-200 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <Primitive.Close
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={closeLabel}
                className="absolute top-4 right-4 rounded-full"
              />
            }
          >
            <X aria-hidden="true" />
          </Primitive.Close>
        ) : null}
      </Primitive.Popup>
    </Primitive.Portal>
  );
}

function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex shrink-0 flex-col gap-1.5 px-6 pt-6 pr-14", className)}
      {...props}
    />
  );
}

function DialogTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Title>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Title
      data-slot="dialog-title"
      className={cn(typographyVariants({ variant: "h3" }), "text-foreground", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Description>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Description
      data-slot="dialog-description"
      className={cn(typographyVariants({ variant: "body" }), "text-muted-foreground", className)}
      {...props}
    />
  );
}

function DialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-body"
      className={cn("min-h-0 flex-1 overflow-y-auto px-6 py-5", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex shrink-0 flex-col-reverse flex-wrap gap-3 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
};
export type { DialogContentProps };
