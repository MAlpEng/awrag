"use client";

import * as React from "react";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MobileNavButtonProps {
  onClick: () => void;
  className?: string;
}

export function MobileNavButton({ onClick, className }: MobileNavButtonProps) {
  return (
    <Button
      variant="secondary"
      size="icon"
      onClick={onClick}
      className={cn(
        "h-14 w-14 rounded-pill [backdrop-filter:var(--blur-s)] xl:hidden",
        className
      )}
      aria-label="Open navigation menu"
    >
      <BookOpen className="h-6 w-6" strokeWidth={1.75} />
    </Button>
  );
}
