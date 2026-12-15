"use client";

import { cn } from "cn";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";

import { Input } from "../input/Input";
import { typographyVariants } from "../typography/Typography";

const DEFAULT_COLOR_PRESETS = [
  "#2563EB",
  "#7C3AED",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#0F172A",
  "#FEF3C7",
  "#FCE7F3",
  "#DBEAFE",
  "#D1FAE5",
  "#EDE9FE",
  "#FFEDD5",
] as const;

const HEX_PATTERN = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function normalizeHex(raw: string): string | null {
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (!HEX_PATTERN.test(withHash)) return null;

  if (withHash.length === 4) {
    const [, r, g, b] = withHash;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return withHash.toUpperCase();
}

function isLightHex(hex: string) {
  const normalized = normalizeHex(hex);
  if (!normalized) return false;
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.72;
}

type ColorPickerProps = {
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((hex: string) => void) | undefined;
  presets?: readonly string[] | undefined;
  label?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
};

function ColorPicker({
  value: controlledValue,
  defaultValue = "#2563EB",
  onValueChange,
  presets = DEFAULT_COLOR_PRESETS,
  label,
  disabled = false,
  className,
}: ColorPickerProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(
    () => normalizeHex(defaultValue) ?? "#2563EB",
  );
  const isControlled = controlledValue !== undefined;
  const currentHex = normalizeHex(isControlled ? controlledValue : uncontrolledValue) ?? "#2563EB";
  const [inputText, setInputText] = useState(currentHex);

  useEffect(() => {
    setInputText(currentHex);
  }, [currentHex]);

  function commitHex(next: string) {
    const normalized = normalizeHex(next);
    if (!normalized) return;
    if (!isControlled) {
      setUncontrolledValue(normalized);
    }
    setInputText(normalized);
    onValueChange?.(normalized);
  }

  return (
    <div
      data-slot="color-picker"
      data-disabled={disabled ? "true" : undefined}
      className={cn(
        "flex w-full flex-col gap-3 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
        className,
      )}
    >
      {label ? (
        <span
          className={cn(typographyVariants({ variant: "section-label" }), "text-muted-foreground")}
        >
          {label}
        </span>
      ) : null}

      <fieldset
        aria-label={label ?? "Палитра цветов"}
        className="m-0 grid grid-cols-6 gap-2 border-0 p-0"
      >
        {presets.map((preset) => {
          const normalizedPreset = normalizeHex(preset) ?? preset;
          const selected = normalizedPreset === currentHex;
          const light = isLightHex(normalizedPreset);

          return (
            <button
              key={normalizedPreset}
              type="button"
              disabled={disabled}
              aria-label={`Цвет ${normalizedPreset}`}
              aria-pressed={selected}
              onClick={() => commitHex(normalizedPreset)}
              style={{ backgroundColor: normalizedPreset }}
              className={cn(
                "flex size-8 cursor-pointer items-center justify-center rounded-lg border border-foreground/15 transition-transform duration-150 outline-none hover:scale-105 focus-visible:ring-3 focus-visible:ring-ring/50",
                selected && "ring-2 ring-primary ring-offset-2 ring-offset-card",
              )}
            >
              {selected ? (
                <Check
                  aria-hidden="true"
                  className={cn("size-4", light ? "text-slate-900" : "text-white")}
                />
              ) : null}
            </button>
          );
        })}
      </fieldset>

      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          style={{ backgroundColor: currentHex }}
          className="size-10 shrink-0 rounded-lg border border-foreground/15 shadow-sm"
        />
        <Input
          aria-label="HEX-код цвета"
          value={inputText}
          disabled={disabled}
          maxLength={7}
          onChange={(event) => {
            const nextText = event.target.value;
            setInputText(nextText);
            if (nextText.length === 7) {
              commitHex(nextText);
            }
          }}
          onBlur={() => {
            const normalized = normalizeHex(inputText);
            if (normalized) {
              commitHex(normalized);
            } else {
              setInputText(currentHex);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              const normalized = normalizeHex(inputText);
              if (normalized) {
                commitHex(normalized);
              } else {
                setInputText(currentHex);
              }
            }
          }}
          className={cn(typographyVariants({ variant: "mono" }), "h-10 uppercase")}
        />
      </div>
    </div>
  );
}

export { ColorPicker, DEFAULT_COLOR_PRESETS };
export type { ColorPickerProps };
