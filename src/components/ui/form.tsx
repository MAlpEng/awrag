import * as React from "react";
import { cn } from "@/lib/utils";

/*
 * Form ist reines Layout: 4-px-Raster (space-y-6 = 24, space-y-2 = 8).
 * Fehler- und Erfolgstext tragen Statusfarbe als Text, nie als Flaeche (2.5).
 */
export interface FormProps extends React.FormHTMLAttributes<HTMLFormElement> {}

const Form = React.forwardRef<HTMLFormElement, FormProps>(
  ({ className, ...props }, ref) => {
    return (
      <form ref={ref} className={cn("space-y-6", className)} {...props} />
    );
  }
);
Form.displayName = "Form";

export interface FormFieldProps extends React.HTMLAttributes<HTMLDivElement> {}

const FormField = React.forwardRef<HTMLDivElement, FormFieldProps>(
  ({ className, ...props }, ref) => {
    return <div ref={ref} className={cn("space-y-2", className)} {...props} />;
  }
);
FormField.displayName = "FormField";

export interface FormErrorProps extends React.HTMLAttributes<HTMLParagraphElement> {}

const FormError = React.forwardRef<HTMLParagraphElement, FormErrorProps>(
  ({ className, children, ...props }, ref) => {
    if (!children) return null;

    return (
      <p
        ref={ref}
        className={cn(
          "t-caption leading-[20px] text-[var(--danger-text)]",
          className
        )}
        {...props}
      >
        {children}
      </p>
    );
  }
);
FormError.displayName = "FormError";

export interface FormSuccessProps extends React.HTMLAttributes<HTMLParagraphElement> {}

const FormSuccess = React.forwardRef<HTMLParagraphElement, FormSuccessProps>(
  ({ className, children, ...props }, ref) => {
    if (!children) return null;

    return (
      <p
        ref={ref}
        className={cn(
          "t-caption leading-[20px] text-[var(--success-text)]",
          className
        )}
        {...props}
      >
        {children}
      </p>
    );
  }
);
FormSuccess.displayName = "FormSuccess";

export { Form, FormField, FormError, FormSuccess };
