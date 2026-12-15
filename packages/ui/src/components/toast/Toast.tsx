"use client";

import { Toast as Primitive } from "@base-ui/react/toast";
import { cn } from "cn";
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { typographyVariants } from "../typography/Typography";

type ToastType = "info" | "success" | "warning" | "error";

const toastTypeConfig: Record<ToastType | "loading", { icon: ReactNode; iconClass: string }> = {
  info: { icon: <Info aria-hidden="true" className="size-4" />, iconClass: "text-primary" },
  success: {
    icon: <CheckCircle2 aria-hidden="true" className="size-4" />,
    iconClass: "text-success",
  },
  warning: {
    icon: <AlertTriangle aria-hidden="true" className="size-4" />,
    iconClass: "text-warning",
  },
  error: {
    icon: <XCircle aria-hidden="true" className="size-4" />,
    iconClass: "text-destructive",
  },
  loading: {
    icon: <Loader2 aria-hidden="true" className="size-4 shrink-0 animate-spin text-primary" />,
    iconClass: "text-primary",
  },
};

function resolveToastType(type: string | undefined): ToastType | "loading" {
  if (type === "success" || type === "warning" || type === "error" || type === "loading") {
    return type;
  }
  return "info";
}

function ToastList() {
  const { toasts } = Primitive.useToastManager();

  return (
    <Primitive.Portal>
      <Primitive.Viewport
        data-slot="toast-viewport"
        aria-label="Уведомления"
        className="fixed right-6 bottom-6 z-[100] flex w-[calc(100%-3rem)] max-w-sm flex-col gap-2 outline-none"
      >
        {toasts.map((toast) => {
          const kind = resolveToastType(toast.type);
          const { icon, iconClass } = toastTypeConfig[kind];

          return (
            <Primitive.Root
              key={toast.id}
              toast={toast}
              swipeDirection="right"
              data-slot="toast"
              data-type={toast.type ?? "info"}
              className={cn(
                "flex items-start gap-3 rounded-xl border bg-card px-4 py-3 text-card-foreground shadow-2xl outline-none transition-all duration-300 ease-out focus-visible:ring-3 focus-visible:ring-ring/50 data-ending-style:translate-x-full data-ending-style:opacity-0 data-limited:hidden data-starting-style:translate-x-full data-starting-style:opacity-0",
              )}
            >
              <span className={cn("mt-0.5 shrink-0", iconClass)}>{icon}</span>
              <Primitive.Content className="flex min-w-0 flex-1 flex-col gap-0.5">
                {toast.title ? (
                  <Primitive.Title
                    className={cn(
                      typographyVariants({ variant: "body-medium" }),
                      "text-foreground",
                    )}
                  >
                    {toast.title}
                  </Primitive.Title>
                ) : null}
                {toast.description ? (
                  <Primitive.Description
                    className={cn(
                      typographyVariants({ variant: "caption" }),
                      "text-muted-foreground",
                    )}
                  >
                    {toast.description}
                  </Primitive.Description>
                ) : null}
                <Primitive.Action className="mt-1.5 self-start rounded-sm text-xs font-medium text-primary outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50" />
              </Primitive.Content>
              <Primitive.Close
                aria-label="Закрыть уведомление"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <X aria-hidden="true" className="size-3.5" />
              </Primitive.Close>
            </Primitive.Root>
          );
        })}
      </Primitive.Viewport>
    </Primitive.Portal>
  );
}

function ToastProvider({
  timeout = 5000,
  children,
  ...props
}: ComponentProps<typeof Primitive.Provider>) {
  return (
    <Primitive.Provider timeout={timeout} {...props}>
      {children}
      <ToastList />
    </Primitive.Provider>
  );
}

const useToast = Primitive.useToastManager;
const createToastManager = Primitive.createToastManager;

export { createToastManager, ToastProvider, useToast };
export type { ToastType };
