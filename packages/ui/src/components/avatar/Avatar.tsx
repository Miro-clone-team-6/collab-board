"use client";

import { Avatar as AvatarPrimitive } from "@base-ui/react/avatar";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

const avatarVariants = cva(
  "group/avatar relative flex shrink-0 rounded-full select-none after:absolute after:inset-0 after:rounded-full after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten",
  {
    variants: {
      size: {
        xs: "size-5",
        sm: "size-6",
        md: "size-8",
        default: "size-9",
        lg: "size-12",
        xl: "size-20",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);

type AvatarSize = NonNullable<VariantProps<typeof avatarVariants>["size"]>;

function Avatar({
  className,
  size = "default",
  ...props
}: AvatarPrimitive.Root.Props & {
  size?: AvatarSize | undefined;
}) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      data-size={size}
      className={cn(avatarVariants({ size }), className)}
      {...props}
    />
  );
}

function AvatarImage({ className, ...props }: AvatarPrimitive.Image.Props) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn("aspect-square size-full rounded-full object-cover", className)}
      {...props}
    />
  );
}

function AvatarFallback({ className, ...props }: AvatarPrimitive.Fallback.Props) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "flex size-full items-center justify-center rounded-full bg-primary-light text-sm font-medium text-accent-foreground",
        "group-data-[size=xs]/avatar:text-[10px]",
        "group-data-[size=sm]/avatar:text-xs",
        "group-data-[size=md]/avatar:text-xs",
        "group-data-[size=lg]/avatar:text-base",
        "group-data-[size=xl]/avatar:text-2xl",
        className,
      )}
      {...props}
    />
  );
}

const avatarBadgeVariants = cva(
  "absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full ring-2 ring-card select-none",
  {
    variants: {
      status: {
        primary: "bg-primary text-primary-foreground",
        online: "bg-success text-success-foreground",
        offline: "bg-muted-foreground text-background",
        busy: "bg-destructive text-destructive-foreground",
      },
    },
    defaultVariants: {
      status: "primary",
    },
  },
);

function AvatarBadge({
  className,
  status = "primary",
  ...props
}: ComponentProps<"span"> & VariantProps<typeof avatarBadgeVariants>) {
  return (
    <span
      data-slot="avatar-badge"
      data-status={status}
      className={cn(
        avatarBadgeVariants({ status }),
        "group-data-[size=xs]/avatar:size-1.5 group-data-[size=xs]/avatar:[&>svg]:hidden",
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=md]/avatar:size-2 group-data-[size=md]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        "group-data-[size=xl]/avatar:right-1 group-data-[size=xl]/avatar:bottom-1 group-data-[size=xl]/avatar:size-4 group-data-[size=xl]/avatar:[&>svg]:size-2.5",
        className,
      )}
      {...props}
    />
  );
}

function AvatarGroup({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        "flex items-center -space-x-2 [&_[data-slot=avatar]]:ring-2 [&_[data-slot=avatar]]:ring-card",
        className,
      )}
      {...props}
    />
  );
}

function AvatarGroupCount({
  className,
  size = "default",
  ...props
}: ComponentProps<"span"> & { size?: AvatarSize | undefined }) {
  return (
    <span
      data-slot="avatar-group-count"
      data-size={size}
      className={cn(
        avatarVariants({ size }),
        "items-center justify-center bg-secondary font-medium text-muted-foreground ring-2 ring-card",
        "data-[size=xs]:text-[10px] data-[size=sm]:text-xs data-[size=md]:text-xs data-[size=default]:text-sm data-[size=lg]:text-base data-[size=xl]:text-2xl",
        className,
      )}
      {...props}
    />
  );
}

export { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage };
export type { AvatarSize };
