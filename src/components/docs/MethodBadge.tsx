import * as React from "react";
import { cn } from "@/lib/utils";

interface MethodBadgeProps {
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  className?: string;
}

/*
 * Vertrag 2.4/2.5: Inline-Badge, Pill, Mono 13/20, Statusfarbe nur wo sie Bedeutung
 * traegt (GET = Akzent-Kontur, POST = Success, DELETE = Danger). Kein Hover-Scale.
 */
export function MethodBadge({ method, className }: MethodBadgeProps) {
  const colors = {
    GET: "border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent-text)]",
    POST: "border-[var(--success)] bg-[var(--success-soft)] text-[var(--success-text)]",
    PUT: "border-[var(--edge)] bg-[var(--tile)] text-[var(--ink-2)]",
    PATCH: "border-[var(--edge)] bg-[var(--tile)] text-[var(--ink-2)]",
    DELETE: "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger-text)]",
  };

  return (
    <span
      className={cn(
        "t-mono inline-flex min-h-6 items-center rounded-pill border px-[9px] font-semibold uppercase",
        colors[method],
        className
      )}
    >
      {method}
    </span>
  );
}
