"use client";

import { Slider as Primitive } from "@base-ui/react/slider";
import { cn } from "cn";
import type { ComponentProps } from "react";

import { typographyVariants } from "../typography/Typography";

type SliderProps<Value extends number | readonly number[] = number | readonly number[]> = Omit<
  ComponentProps<typeof Primitive.Root<Value>>,
  "className"
> & {
  className?: string | undefined;
  label?: string | undefined;
  showValue?: boolean | undefined;
  formatValue?: ((value: number) => string) | undefined;
  getAriaLabel?: ((index: number) => string) | undefined;
  getAriaValueText?: ((formattedValue: string, value: number, index: number) => string) | undefined;
};

function Slider<Value extends number | readonly number[] = number | readonly number[]>({
  className,
  label,
  showValue = false,
  formatValue,
  getAriaLabel,
  getAriaValueText,
  value,
  defaultValue,
  "aria-label": ariaLabel,
  ...props
}: SliderProps<Value>) {
  const current = value ?? defaultValue;
  const thumbCount = Array.isArray(current) ? current.length : 1;
  const resolvedGetAriaLabel =
    getAriaLabel ??
    (!label && ariaLabel
      ? (index: number) => (thumbCount > 1 ? `${ariaLabel} (${index + 1})` : ariaLabel)
      : undefined);

  return (
    <Primitive.Root
      data-slot="slider"
      value={value}
      defaultValue={defaultValue}
      aria-label={ariaLabel}
      className={cn("flex w-full flex-col gap-2 data-disabled:opacity-50", className)}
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
                typographyVariants({ variant: "mono" }),
                "text-xs tabular-nums text-muted-foreground",
              )}
            >
              {formatValue
                ? (_formattedValues, rawValues) => rawValues.map(formatValue).join(" – ")
                : undefined}
            </Primitive.Value>
          ) : null}
        </div>
      ) : null}
      <Primitive.Control
        data-slot="slider-control"
        className="flex w-full touch-none items-center py-1.5 select-none"
      >
        <Primitive.Track
          data-slot="slider-track"
          className="relative h-1.5 w-full rounded-full bg-muted"
        >
          <Primitive.Indicator data-slot="slider-indicator" className="rounded-full bg-primary" />
          {Array.from({ length: thumbCount }, (_, index) => (
            <Primitive.Thumb
              key={index}
              index={index}
              getAriaLabel={resolvedGetAriaLabel}
              getAriaValueText={getAriaValueText}
              data-slot="slider-thumb"
              className="size-4 cursor-pointer rounded-full border-2 border-primary bg-card shadow-sm outline-none transition-transform duration-150 hover:scale-110 focus-visible:ring-3 focus-visible:ring-ring/50 data-dragging:scale-110"
            />
          ))}
        </Primitive.Track>
      </Primitive.Control>
    </Primitive.Root>
  );
}

export { Slider };
export type { SliderProps };
