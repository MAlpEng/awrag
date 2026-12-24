import * as React from "react";
import { cn } from "@/lib/utils";

/*
 * Spec v2, 3.3.1: Jede App-Seite ist derselbe Baum. Der Gutter sitzt genau
 * einmal am scrollenden Container in AppShell (`<main id="app-main">`), damit es
 * kein zweites `<main>` und keine doppelte Kante gibt. PageShell liefert nur den
 * Seitenkopf und den Blockabstand — nie Padding, nie eine Flaeche, nie Sticky.
 */

interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({ title, description, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        "page-head mb-6 flex items-start justify-between gap-4",
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="t-page">{title}</h1>
        {description ? <p className="t-small mt-1">{description}</p> : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}

interface PageShellProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function PageShell({
  title,
  description,
  actions,
  children,
  className,
}: PageShellProps) {
  return (
    <div className={cn("page-shell", className)}>
      {title ? (
        <PageHeader title={title} description={description} actions={actions} />
      ) : null}
      <div className="page-body flex flex-col gap-6">{children}</div>
    </div>
  );
}
