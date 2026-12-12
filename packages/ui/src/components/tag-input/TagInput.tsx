"use client";

import { cn } from "cn";
import { type ClipboardEvent, type KeyboardEvent, useState } from "react";

import { Badge } from "../badge/Badge";

type TagInputProps = {
  id?: string | undefined;
  value?: readonly string[] | undefined;
  defaultValue?: readonly string[] | undefined;
  onValueChange?: ((tags: string[]) => void) | undefined;
  validate?: ((tag: string) => boolean) | undefined;
  onInvalidTag?: ((tag: string) => void) | undefined;
  allowDuplicates?: boolean | undefined;
  maxTags?: number | undefined;
  placeholder?: string | undefined;
  disabled?: boolean | undefined;
  invalid?: boolean | undefined;
  className?: string | undefined;
  "aria-label"?: string | undefined;
};

function TagInput({
  id,
  value: controlledValue,
  defaultValue = [],
  onValueChange,
  validate,
  onInvalidTag,
  allowDuplicates = false,
  maxTags,
  placeholder = "Добавьте значение и нажмите Enter…",
  disabled = false,
  invalid = false,
  className,
  "aria-label": ariaLabel,
}: TagInputProps) {
  const [uncontrolledValue, setUncontrolledValue] = useState<string[]>(() => [...defaultValue]);
  const [draft, setDraft] = useState("");

  const isControlled = controlledValue !== undefined;
  const tags = isControlled ? [...controlledValue] : uncontrolledValue;
  const atLimit = maxTags !== undefined && tags.length >= maxTags;

  function commit(next: string[]) {
    if (!isControlled) {
      setUncontrolledValue(next);
    }
    onValueChange?.(next);
  }

  function addCandidates(rawItems: string[]) {
    if (disabled) return;
    const next = [...tags];
    let changed = false;

    for (const rawItem of rawItems) {
      const candidate = rawItem.trim();
      if (!candidate) continue;
      if (maxTags !== undefined && next.length >= maxTags) break;
      if (!allowDuplicates && next.includes(candidate)) continue;
      if (validate && !validate(candidate)) {
        onInvalidTag?.(candidate);
        continue;
      }
      next.push(candidate);
      changed = true;
    }

    if (changed) {
      commit(next);
    }
  }

  function removeAt(index: number) {
    if (disabled) return;
    commit(tags.filter((_, currentIndex) => currentIndex !== index));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      if (draft.trim()) {
        addCandidates([draft]);
        setDraft("");
      }
      return;
    }

    if (event.key === "Backspace" && draft.length === 0 && tags.length > 0) {
      event.preventDefault();
      removeAt(tags.length - 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData("text");
    if (!/[,;\n\r\t]/.test(pasted)) return;

    event.preventDefault();
    const parts = pasted.split(/[,;\n\r\t]+/);
    addCandidates(parts);
    setDraft("");
  }

  return (
    <div
      data-slot="tag-input"
      data-disabled={disabled ? "true" : undefined}
      aria-invalid={invalid || undefined}
      className={cn(
        "flex min-h-11 w-full flex-wrap items-center gap-1.5 rounded-lg border border-input bg-card px-2.5 py-1.5 text-sm transition-colors hover:border-border-hover focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50",
        className,
      )}
    >
      {tags.map((tag, index) => (
        <Badge
          key={`${tag}-${index}`}
          variant="primary"
          onRemove={disabled ? undefined : () => removeAt(index)}
          removeLabel={`Удалить ${tag}`}
        >
          {tag}
        </Badge>
      ))}
      <input
        id={id}
        type="text"
        value={draft}
        disabled={disabled || atLimit}
        placeholder={tags.length === 0 ? placeholder : undefined}
        aria-label={ariaLabel}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onBlur={() => {
          if (draft.trim()) {
            addCandidates([draft]);
            setDraft("");
          }
        }}
        className="min-w-28 flex-1 bg-transparent py-0.5 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
      />
    </div>
  );
}

export { TagInput };
export type { TagInputProps };
