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

  function addCandidates(rawItems: string[]): { added: number; rejected: string[] } {
    if (disabled) return { added: 0, rejected: rawItems };
    const next = [...tags];
    const rejected: string[] = [];
    let added = 0;

    for (const rawItem of rawItems) {
      const candidate = rawItem.trim();
      if (!candidate) continue;
      if (maxTags !== undefined && next.length >= maxTags) {
        rejected.push(candidate);
        continue;
      }
      if (!allowDuplicates && next.includes(candidate)) continue;
      if (validate && !validate(candidate)) {
        onInvalidTag?.(candidate);
        rejected.push(candidate);
        continue;
      }
      next.push(candidate);
      added += 1;
    }

    if (added > 0) {
      commit(next);
    }
    return { added, rejected };
  }

  function removeAt(index: number) {
    if (disabled) return;
    commit(tags.filter((_, currentIndex) => currentIndex !== index));
  }

  function commitDraft() {
    if (!draft.trim()) return;
    const { rejected } = addCandidates([draft]);
    if (rejected.length === 0) {
      setDraft("");
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commitDraft();
      return;
    }

    if (event.key === "Backspace" && draft.length === 0 && tags.length > 0) {
      event.preventDefault();
      removeAt(tags.length - 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    if (disabled || atLimit) {
      event.preventDefault();
      return;
    }

    const pasted = event.clipboardData.getData("text");
    if (!/[,;\n\r\t]/.test(pasted)) return;

    event.preventDefault();
    const start = event.currentTarget.selectionStart ?? draft.length;
    const end = event.currentTarget.selectionEnd ?? draft.length;
    const combined = `${draft.slice(0, start)}${pasted}${draft.slice(end)}`;
    const parts = combined.split(/[,;\n\r\t]+/);
    const { rejected } = addCandidates(parts);
    setDraft(rejected.join(", "));
  }

  return (
    <div
      data-slot="tag-input"
      data-disabled={disabled ? "true" : undefined}
      data-invalid={invalid ? "true" : undefined}
      className={cn(
        "flex min-h-11 w-full flex-wrap items-center gap-1.5 rounded-lg border border-input bg-card px-2.5 py-1.5 text-sm transition-colors hover:border-border-hover focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-[invalid=true]:border-destructive data-[invalid=true]:ring-3 data-[invalid=true]:ring-destructive/20",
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
        disabled={disabled}
        readOnly={atLimit}
        aria-invalid={invalid || undefined}
        placeholder={tags.length === 0 ? placeholder : undefined}
        aria-label={ariaLabel}
        onChange={(event) => {
          if (atLimit) return;
          setDraft(event.target.value);
        }}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onBlur={commitDraft}
        className="min-w-28 flex-1 bg-transparent py-0.5 text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
      />
    </div>
  );
}

export { TagInput };
export type { TagInputProps };
