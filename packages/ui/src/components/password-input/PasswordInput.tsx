"use client";

import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, type ReactNode, useState } from "react";

import { Button } from "../button/Button";
import { Input } from "../input/Input";

type PasswordInputProps = Omit<ComponentProps<typeof Input>, "type" | "startIcon" | "endAction"> & {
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
    <Input
      type={visible ? "text" : "password"}
      disabled={disabled}
      startIcon={icon}
      endAction={
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={disabled}
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          onClick={() => setVisible((current) => !current)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      }
      className={className}
      {...props}
    />
  );
}

export { PasswordInput };
