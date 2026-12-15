"use client";

import { Progress as Primitive } from "@base-ui/react/progress";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import type { ComponentProps } from "react";

import { typographyVariants } from "../typography/Typography";

const progressTrackVariants = cva("relative w-full overflow-hidden rounded-full bg-muted", {
  variants: {
    size: {
      sm: "h-1.5",
      default: "h-2",
      lg: "h-3",
    },
  },
  defaultVariants: {
    size: "default",
  },
});

const progressIndicatorVariants = cva(
  "h-full rounded-full transition-all duration-300 ease-out data-[indeterminate]:w-1/3 data-[indeterminate]:animate-pulse",
  {
    variants: {
      tone: {
        primary: "bg-primary",
        success: "bg-success",
        warning: "bg-warning",
        destructive: "bg-destructive",
      },
    },
    defaultVariants: {
      tone: "primary",
    },
  },
);

type ProgressProps = Omit<ComponentProps<typeof Primitive.Root>, "className"> &
  VariantProps<typeof progressTrackVariants> &
  VariantProps<typeof progressIndicatorVariants> & {
    className?: string | undefined;
    label?: string | undefined;
    showValue?: boolean | undefined;
  };

function Progress({
  className,
  size,
  tone,
  label,
  showValue = false,
  value,
  ...props
}: ProgressProps) {
  return (
    <Primitive.Root
      data-slot="progress"
      value={value}
      className={cn("flex w-full flex-col gap-1.5", className)}
      {...props}
    >
      {label || showValue ? (
        <div className="flex items-center justify-between gap-2">
          {label ? (
            <Primitive.Label
              className={cn(typographyVariants({ variant: "label" }), "text-foreground")}
            >
              {label}
            </Primitive.Label>
          ) : (
            <span />
          )}
          {showValue ? (
            <Primitive.Value
              className={cn(
                typographyVariants({ variant: "caption" }),
                "tabular-nums text-muted-foreground",
              )}
            />
          ) : null}
        </div>
      ) : null}
      <Primitive.Track data-slot="progress-track" className={progressTrackVariants({ size })}>
        <Primitive.Indicator
          data-slot="progress-indicator"
          className={progressIndicatorVariants({ tone })}
        />
      </Primitive.Track>
    </Primitive.Root>
  );
}

export { Progress };
export type { ProgressProps };
