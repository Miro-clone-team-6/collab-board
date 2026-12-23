"use client";

import { Tooltip as Primitive } from "@base-ui/react/tooltip";
import { cn } from "cn";
import type { ComponentProps } from "react";

function TooltipProvider({ delay = 300, ...props }: ComponentProps<typeof Primitive.Provider>) {
  return <Primitive.Provider delay={delay} {...props} />;
}

const Tooltip = Primitive.Root;
const TooltipTrigger = Primitive.Trigger;

type TooltipContentProps = Omit<ComponentProps<typeof Primitive.Popup>, "className"> & {
  className?: string | undefined;
  shortcut?: string | undefined;
  positionerProps?:
    | Pick<
        ComponentProps<typeof Primitive.Positioner>,
        "side" | "align" | "sideOffset" | "alignOffset" | "collisionPadding"
      >
    | undefined;
};

function TooltipContent({
  className,
  shortcut,
  positionerProps,
  children,
  ...props
}: TooltipContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner side="top" sideOffset={6} {...positionerProps} className="z-50">
        <Primitive.Popup
          data-slot="tooltip-content"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-md transition-opacity duration-150 data-ending-style:opacity-0 data-instant:transition-none data-starting-style:opacity-0",
            className,
          )}
          {...props}
        >
          <span>{children}</span>
          {shortcut ? (
            <>
              <span className="sr-only"> (</span>
              <kbd className="rounded bg-background/15 px-1 py-0.5 font-mono text-[10px] leading-none">
                {shortcut}
              </kbd>
              <span className="sr-only">)</span>
            </>
          ) : null}
        </Primitive.Popup>
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
export type { TooltipContentProps };
