"use client"

import * as React from "react"
import * as CheckboxPrimitive from "@radix-ui/react-checkbox"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

/*
 * Vertrag 2.4: Box 22x22, --r-xs, --tile-hi / --accent-solid, --edge-ctl,
 * Trefferflaeche 44 (ueber after-Pseudoelement), Motion --dur-1.
 * Disabled: --row / --edge statt opacity.
 */
const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>
>(({ className, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "peer relative h-[22px] w-[22px] shrink-0 rounded-tick border-[1.5px] border-[var(--edge-ctl)] bg-[var(--tile-hi)] text-[var(--on-accent)] transition-[border-color,background-color,color] [transition-duration:var(--dur-1)] after:absolute after:-inset-[11px] after:content-[''] hover:border-[var(--edge-ctl-hi)] data-[state=checked]:border-[var(--accent-solid)] data-[state=checked]:bg-[var(--accent-solid)] data-[state=checked]:text-[var(--on-accent)] disabled:cursor-not-allowed disabled:border-[var(--edge)] disabled:bg-[var(--row)]",
      className
    )}
    {...props}
  >
    <CheckboxPrimitive.Indicator
      className={cn("flex items-center justify-center text-current")}
    >
      <Check className="h-3.5 w-3.5" />
    </CheckboxPrimitive.Indicator>
  </CheckboxPrimitive.Root>
))
Checkbox.displayName = CheckboxPrimitive.Root.displayName

export { Checkbox }
