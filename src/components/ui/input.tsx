import * as React from "react"

import { cn } from "@/lib/utils"

/*
 * Vertrag 2.4: --r-s, --tile-hi, --edge-ctl, h 44, px 12, Motion --dur-2 auf der Grenze.
 * Fokus kommt aus der globalen :focus-visible-Regel (2.8) — kein outline-none.
 * Disabled: --row / --edge / --ink-3 statt opacity.
 */
const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex min-h-11 w-full rounded-control border border-[var(--edge-ctl)] bg-[var(--tile-hi)] px-3 py-2 t-body-s leading-[22px] text-[var(--ink)] transition-[border-color,background-color,color] [transition-duration:var(--dur-2)] placeholder:text-[var(--ink-3)] hover:border-[var(--edge-ctl-hi)] focus-visible:border-[var(--accent-line)] disabled:cursor-not-allowed disabled:border-[var(--edge)] disabled:bg-[var(--row)] disabled:text-[var(--ink-3)] file:border-0 file:bg-transparent file:t-body-s file:font-medium file:text-[var(--ink)]",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
