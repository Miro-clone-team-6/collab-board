"use client";

import { AlertDialog as Primitive } from "@base-ui/react/alert-dialog";
import { cn } from "cn";
import type { ComponentProps } from "react";

import { typographyVariants } from "../typography/Typography";

const AlertDialog = Primitive.Root;
const AlertDialogTrigger = Primitive.Trigger;
const AlertDialogClose = Primitive.Close;

type AlertDialogContentProps = Omit<ComponentProps<typeof Primitive.Popup>, "className"> & {
  className?: string | undefined;
};

function AlertDialogContent({ className, children, ...props }: AlertDialogContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Backdrop
        data-slot="alert-dialog-backdrop"
        className="fixed inset-0 z-50 bg-overlay backdrop-blur-[4px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
      />
      <Primitive.Popup
        data-slot="alert-dialog-content"
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-2xl outline-none transition-all duration-200 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        {children}
      </Primitive.Popup>
    </Primitive.Portal>
  );
}

function AlertDialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn("flex shrink-0 flex-col gap-1.5 px-6 pt-6", className)}
      {...props}
    />
  );
}

function AlertDialogTitle({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Title>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Title
      data-slot="alert-dialog-title"
      className={cn(typographyVariants({ variant: "h3" }), "text-foreground", className)}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: Omit<ComponentProps<typeof Primitive.Description>, "className"> & {
  className?: string | undefined;
}) {
  return (
    <Primitive.Description
      data-slot="alert-dialog-description"
      className={cn(typographyVariants({ variant: "body" }), "text-muted-foreground", className)}
      {...props}
    />
  );
}

function AlertDialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-body"
      className={cn("min-h-0 flex-1 overflow-y-auto px-6 py-4", className)}
      {...props}
    />
  );
}

function AlertDialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        "flex shrink-0 flex-col-reverse flex-wrap gap-3 border-t px-6 py-4 sm:flex-row sm:items-center sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogBody,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
};
export type { AlertDialogContentProps };
