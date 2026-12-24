import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/*
 * Vertrag 2.4: Badge standalone = --r-pill, --tile/status-soft, h 24, px 9, Motion none.
 * Statusfarben tragen Bedeutung (2.5), der Markenakzent bleibt Kontur + Soft-Fill.
 * Variantennamen sind Markup-Vertrag und bleiben unveraendert.
 */
const badgeVariants = cva(
  "inline-flex min-h-6 items-center gap-1 rounded-pill border px-[9px] t-caption font-semibold leading-none",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[var(--accent-solid)] text-[var(--on-accent)]",
        secondary:
          "border-[var(--edge)] bg-[var(--tile)] text-[var(--ink)]",
        destructive:
          "border-transparent bg-[var(--danger-solid)] text-destructive-foreground",
        outline: "border-[var(--edge-2)] bg-transparent text-[var(--ink-2)]",
        success:
          "border-[var(--success)] bg-[var(--success-soft)] text-[var(--success-text)]",
        warning:
          "border-[var(--warning)] bg-[var(--warning-soft)] text-[var(--warning-text)]",
        ragbox:
          "border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent-text)]",
        mission:
          "border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent-text)] tracking-[.09em]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
