"use client";

import { cn } from "cn";
import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, type ReactNode, useState } from "react";

import { Button } from "../button/Button";
import { Input } from "../input/Input";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type"> & {
  icon?: ReactNode;
  showLabel?: string;
  hideLabel?: string;
};

function PasswordInput({
  className,
  icon,
  showLabel = "Show password",
  hideLabel = "Hide password",
  disabled,
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div data-slot="password-input" className="relative">
      {icon ? (
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
        >
          {icon}
        </span>
      ) : null}
      <Input
        type={visible ? "text" : "password"}
        disabled={disabled}
        className={cn("h-10 pr-10", icon && "pl-8", className)}
        {...props}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={visible ? hideLabel : showLabel}
        aria-pressed={visible}
        className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  );
}

export { PasswordInput };
