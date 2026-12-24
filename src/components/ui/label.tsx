import * as React from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/*
 * Vertrag 2.4 / 2.8: Label ist Meta-Text (--ink-2, 13/20), disabled wird
 * ueber --ink-3 gedaempft, nicht ueber opacity.
 */
const labelVariants = cva(
  "t-caption font-medium leading-[20px] text-[var(--ink-2)] peer-disabled:cursor-not-allowed peer-disabled:text-[var(--ink-3)]"
);

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> &
    VariantProps<typeof labelVariants>
>(({ className, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(labelVariants(), className)}
    {...props}
  />
));
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
