import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/*
 * Vertrag 2.4 / 2.8: Pille, h 44 (sm 36), px 18, Motion nur Farbe/Shadow.
 * Disabled ist eine Flaechen-/Text-Stufe, kein opacity.
 * Labels duerfen umbrechen (2.6) — deshalb min-h statt fester Hoehe.
 */
const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-pill px-[18px] py-2 text-center t-body-s font-semibold leading-[22px] [hyphens:auto] transition-[background-color,border-color,color,box-shadow] [transition-duration:var(--dur-2)] disabled:cursor-not-allowed disabled:shadow-none",
  {
    variants: {
      variant: {
        default:
          "border border-[var(--accent-solid)] bg-[var(--accent-solid)] text-[var(--on-accent)] [box-shadow:var(--inner),var(--shadow-s)] hover:border-[var(--accent-solid-hover)] hover:bg-[var(--accent-solid-hover)] active:border-[var(--accent-solid-active)] active:bg-[var(--accent-solid-active)] active:[box-shadow:var(--inner)] disabled:border-[var(--edge)] disabled:bg-[var(--row)] disabled:text-[var(--ink-3)]",
        destructive:
          "border border-[var(--danger-solid)] bg-[var(--danger-solid)] text-destructive-foreground [box-shadow:var(--inner),var(--shadow-s)] hover:border-[var(--danger-solid-hover)] hover:bg-[var(--danger-solid-hover)] active:border-[var(--danger-solid-active)] active:bg-[var(--danger-solid-active)] active:[box-shadow:var(--inner)] disabled:border-[var(--edge)] disabled:bg-[var(--row)] disabled:text-[var(--ink-3)]",
        outline:
          "border border-[var(--edge-2)] bg-transparent text-[var(--ink)] [box-shadow:var(--inner)] hover:bg-[var(--glass-2)] active:bg-[var(--tile)] disabled:border-[var(--edge)] disabled:bg-[var(--row)] disabled:text-[var(--ink-3)]",
        secondary:
          "border border-[var(--edge-2)] bg-[var(--glass-2)] text-[var(--ink)] [box-shadow:var(--inner),var(--shadow-s)] hover:bg-[var(--glass-3)] active:bg-[var(--tile)] active:[box-shadow:var(--inner)] disabled:border-[var(--edge)] disabled:bg-[var(--row)] disabled:text-[var(--ink-3)]",
        ghost:
          "border border-transparent bg-transparent text-[var(--ink-2)] transition-colors [transition-duration:var(--dur-1)] hover:bg-[var(--row)] hover:text-[var(--ink)] active:bg-[var(--tile)] active:text-[var(--ink)] disabled:bg-transparent disabled:text-[var(--ink-3)]",
        link:
          "border border-transparent bg-transparent px-0 text-[var(--accent-text)] underline-offset-4 transition-colors [transition-duration:var(--dur-1)] hover:underline disabled:text-[var(--ink-3)] disabled:no-underline",
      },
      size: {
        default: "min-h-11 px-[18px]",
        sm: "min-h-9 px-3 t-caption leading-[20px]",
        lg: "min-h-12 px-6 t-body leading-[24px]",
        icon: "h-11 w-11 min-h-11 px-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
