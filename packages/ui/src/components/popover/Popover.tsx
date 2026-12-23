"use client";

import { Popover as Primitive } from "@base-ui/react/popover";
import { cn } from "cn";
import type { ComponentProps } from "react";

const Popover = Primitive.Root;
const PopoverTrigger = Primitive.Trigger;
const PopoverDescription = Primitive.Description;

type PopoverContentProps = ComponentProps<typeof Primitive.Popup> & {
  positionerProps?: Pick<
    ComponentProps<typeof Primitive.Positioner>,
    "side" | "align" | "sideOffset" | "alignOffset" | "collisionPadding"
  >;
};

function PopoverContent({ className, positionerProps, ...props }: PopoverContentProps) {
  return (
    <Primitive.Portal>
      <Primitive.Positioner align="end" sideOffset={8} {...positionerProps} className="z-50">
        <Primitive.Popup
          data-slot="popover-content"
          className={cn(
            "w-72 max-w-[var(--available-width)] rounded-lg border bg-popover p-3 text-sm text-popover-foreground shadow-md outline-none",
            className,
          )}
          {...props}
        />
      </Primitive.Positioner>
    </Primitive.Portal>
  );
}

export { Popover, PopoverContent, PopoverDescription, PopoverTrigger };
