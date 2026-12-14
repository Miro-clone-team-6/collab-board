"use client";

import { cn } from "cn";
import { type ClipboardEvent, type KeyboardEvent, useRef, useState } from "react";

import { typographyVariants } from "../typography/Typography";

type OtpInputProps = {
  length?: number | undefined;
  value?: string | undefined;
  defaultValue?: string | undefined;
  onValueChange?: ((value: string) => void) | undefined;
  onComplete?: ((value: string) => void) | undefined;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  name?: string | undefined;
  className?: string | undefined;
  "aria-label"?: string | undefined;
};

function sanitizeDigits(raw: string, length: number) {
  return raw.replace(/\D/g, "").slice(0, length);
}

function OtpInput({
  length = 6,
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  onComplete,
  disabled = false,
  invalid = false,
  name,
  className,
  "aria-label": ariaLabel = "Код подтверждения",
}: OtpInputProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState(() =>
    sanitizeDigits(defaultValue, length),
  );
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const isControlled = controlledValue !== undefined;
  const currentValue = sanitizeDigits(isControlled ? controlledValue : uncontrolledValue, length);
  const chars = Array.from({ length }, (_, index) => currentValue[index] ?? "");

  function commit(nextRaw: string) {
    const next = sanitizeDigits(nextRaw, length);
    if (!isControlled) {
      setUncontrolledValue(next);
    }
    onValueChange?.(next);
    if (next.length === length) {
      onComplete?.(next);
    }
  }

  function focusSlot(index: number) {
    const clamped = Math.max(0, Math.min(length - 1, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  }

  function applyDigits(index: number, rawDigits: string) {
    const digits = rawDigits.replace(/\D/g, "");
    if (!digits) return;

    if (digits.length >= length) {
      commit(digits.slice(0, length));
      focusSlot(length - 1);
      return;
    }

    const startIndex = Math.min(index, currentValue.length);
    const next = [...chars];
    for (let offset = 0; offset < digits.length && startIndex + offset < length; offset += 1) {
      next[startIndex + offset] = digits[offset] ?? "";
    }
    commit(next.join(""));
    focusSlot(Math.min(startIndex + digits.length, length - 1));
  }

  function handleChange(index: number, raw: string) {
    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      const next = [...chars];
      next[index] = "";
      commit(next.join(""));
      return;
    }

    applyDigits(index, digits);
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      event.preventDefault();
      const next = [...chars];
      if (chars[index]) {
        next[index] = "";
        commit(next.join(""));
        return;
      }
      if (index > 0) {
        next[index - 1] = "";
        commit(next.join(""));
        focusSlot(index - 1);
      }
      return;
    }

    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusSlot(index - 1);
      return;
    }

    if (event.key === "ArrowRight" && index < length - 1) {
      event.preventDefault();
      focusSlot(index + 1);
    }
  }

  function handlePaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    applyDigits(index, event.clipboardData.getData("text"));
  }

  return (
    <fieldset
      data-slot="otp-input"
      aria-label={ariaLabel}
      disabled={disabled}
      className={cn("m-0 flex items-center gap-2 border-0 p-0", className)}
    >
      {name ? <input type="hidden" name={name} value={currentValue} /> : null}
      {chars.map((char, index) => (
        <input
          key={index}
          ref={(element) => {
            inputRefs.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          maxLength={length}
          value={char}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-label={`Цифра ${index + 1} из ${length}`}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={(event) => handlePaste(index, event)}
          onFocus={(event) => event.currentTarget.select()}
          className={cn(
            typographyVariants({ variant: "mono" }),
            "h-12 w-11 rounded-lg border border-input bg-card text-center text-lg font-semibold text-foreground outline-none transition-colors hover:border-border-hover focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          )}
        />
      ))}
    </fieldset>
  );
}

export { OtpInput };
export type { OtpInputProps };
