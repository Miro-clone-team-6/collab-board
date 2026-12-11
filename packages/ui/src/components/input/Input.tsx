import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

type InputProps = ComponentProps<"input"> & {
  startIcon?: ReactNode;
  endAction?: ReactNode;
  wrapperClassName?: string;
};

function Input({ className, wrapperClassName, type, startIcon, endAction, ...props }: InputProps) {
  const input = (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground transition-colors duration-150 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-border-hover focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        startIcon && "pl-10",
        endAction && "pr-10",
        className,
      )}
      {...props}
    />
  );

  if (!startIcon && !endAction) {
    return input;
  }

  return (
    <div data-slot="input-wrapper" className={cn("relative w-full", wrapperClassName)}>
      {startIcon ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 flex size-4 -translate-y-1/2 items-center justify-center text-muted-foreground [&_svg]:size-4"
        >
          {startIcon}
        </span>
      ) : null}
      {input}
      {endAction ? (
        <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center">
          {endAction}
        </div>
      ) : null}
    </div>
  );
}

export { Input };
export type { InputProps };
