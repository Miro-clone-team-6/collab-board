"use client";

import { Toast as Primitive } from "@base-ui/react/toast";
import { cn } from "cn";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

type ToastType = "info" | "success" | "warning" | "error";

const toastTypeConfig: Record<ToastType, { icon: ReactNode; iconClass: string }> = {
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
};

function resolveToastType(type: string | undefined): ToastType {
  if (type === "success" || type === "warning" || type === "error") {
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
        className="fixed right-6 bottom-6 z-50 flex w-[calc(100%-3rem)] max-w-sm flex-col gap-2 outline-none"
      >
        {toasts.map((toast) => {
          const kind = resolveToastType(toast.type);
          const { icon, iconClass } = toastTypeConfig[kind];

          return (
            <Primitive.Root
              key={toast.id}
              toast={toast}
              data-slot="toast"
              data-type={kind}
              className={cn(
                "flex items-start gap-3 rounded-xl border bg-card px-4 py-3 text-card-foreground shadow-2xl transition-all duration-300 ease-out data-ending-style:translate-x-full data-ending-style:opacity-0 data-starting-style:translate-x-full data-starting-style:opacity-0",
              )}
            >
              <span className={cn("mt-0.5 shrink-0", iconClass)}>{icon}</span>
              <Primitive.Content className="flex min-w-0 flex-1 flex-col gap-0.5">
                {toast.title ? (
                  <Primitive.Title className="text-sm font-medium text-foreground">
                    {toast.title}
                  </Primitive.Title>
                ) : null}
                {toast.description ? (
                  <Primitive.Description className="text-xs text-muted-foreground">
                    {toast.description}
                  </Primitive.Description>
                ) : null}
              </Primitive.Content>
              <Primitive.Close
                aria-label="Закрыть уведомление"
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 outline-none"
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
