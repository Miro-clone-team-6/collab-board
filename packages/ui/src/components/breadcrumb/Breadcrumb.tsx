import { cn } from "cn";
import type { BreadcrumbProps } from "./types";

function Breadcrumb<Href extends string>({
  items,
  renderLink = ({ children, ...props }) => <a {...props}>{children}</a>,
  className,
  ...props
}: BreadcrumbProps<Href>) {
  return (
    <nav
      aria-label="Breadcrumb"
      data-slot="breadcrumb"
      className={cn("text-sm font-medium text-muted-foreground", className)}
      {...props}
    >
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {items.map(({ id, label, href }, index) => {
          const current = index === items.length - 1;

          return (
            <li key={id} className="inline-flex items-center gap-1.5">
              {index > 0 ? <span aria-hidden="true">/</span> : null}
              {current ? (
                <span aria-current="page" className="text-primary">
                  {label}
                </span>
              ) : (
                renderLink({
                  href,
                  children: label,
                  className:
                    "rounded-sm transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                })
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export { Breadcrumb };
