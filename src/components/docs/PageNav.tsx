import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface PageNavLink {
  title: string;
  href: string;
}

interface PageNavProps {
  prev?: PageNavLink;
  next?: PageNavLink;
  className?: string;
}

export function PageNav({ prev, next, className }: PageNavProps) {
  return (
    <div className={cn("mt-12 grid grid-cols-1 gap-3 border-t border-[var(--card-hair)] pt-6 sm:grid-cols-2 sm:gap-4 md:mt-16 md:pt-8", className)}>
      {prev ? (
        <Link
          href={prev.href}
          className="flex flex-col gap-1 rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-5 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]"
        >
          <span className="t-label">Previous</span>
          <span className="t-small font-semibold text-[var(--ink)]">
            ← {prev.title}
          </span>
        </Link>
      ) : (
        <div />
      )}
      {next && (
        <Link
          href={next.href}
          className="ml-auto flex flex-col gap-1 rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-5 text-right transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]"
        >
          <span className="t-label">Next</span>
          <span className="t-small font-semibold text-[var(--ink)]">
            {next.title} →
          </span>
        </Link>
      )}
    </div>
  );
}
