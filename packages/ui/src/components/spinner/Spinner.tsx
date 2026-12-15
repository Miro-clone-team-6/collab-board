import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Loader2 } from "lucide-react";
import type { ComponentProps } from "react";

const spinnerVariants = cva("animate-spin text-current", {
  variants: {
    size: {
      xs: "size-3",
      sm: "size-4",
      default: "size-5",
      lg: "size-6",
      xl: "size-8",
    },
  },
  defaultVariants: {
    size: "default",
  },
});

type SpinnerProps = Omit<ComponentProps<typeof Loader2>, "size"> &
  VariantProps<typeof spinnerVariants> & {
    label?: string | undefined;
  };

function Spinner({ className, size, label = "Загрузка", ...props }: SpinnerProps) {
  return (
    <Loader2
      role="status"
      aria-label={label}
      data-slot="spinner"
      className={cn(spinnerVariants({ size }), className)}
      {...props}
    />
  );
}

export { Spinner, spinnerVariants };
export type { SpinnerProps };
