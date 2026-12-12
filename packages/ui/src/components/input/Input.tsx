import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

type InputProps = ComponentProps<"input"> & {
  startIcon?: ReactNode | undefined;
  endAction?: ReactNode | undefined;
  wrapperClassName?: string | undefined;
};

function Input({ className, wrapperClassName, type, startIcon, endAction, ...props }: InputProps) {
  return (
    <div
      data-slot="input-wrapper"
      className={cn(
        "flex h-11 w-full min-w-0 items-center gap-2 rounded-lg border border-input bg-card px-3 text-foreground transition-colors duration-150 not-has-[input:disabled]:hover:border-border-hover has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/50 has-[input:disabled]:cursor-not-allowed has-[input:disabled]:bg-muted has-[input:disabled]:text-muted-foreground has-[input:disabled]:opacity-50 has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:ring-3 has-[input[aria-invalid=true]]:ring-destructive/20 dark:bg-input/30 dark:has-[input:disabled]:bg-input/80 dark:has-[input[aria-invalid=true]]:border-destructive/50 dark:has-[input[aria-invalid=true]]:ring-destructive/40",
        endAction && "pr-2",
        wrapperClassName,
        className,
      )}
    >
      {startIcon ? (
        <span
          aria-hidden="true"
          className="pointer-events-none flex size-4 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4"
        >
          {startIcon}
        </span>
      ) : null}
      <InputPrimitive
        type={type}
        data-slot="input"
        className="h-full min-w-0 flex-1 bg-transparent text-base outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none md:text-sm"
        {...props}
      />
      {endAction ? <div className="flex shrink-0 items-center">{endAction}</div> : null}
    </div>
  );
}

export { Input };
export type { InputProps };
