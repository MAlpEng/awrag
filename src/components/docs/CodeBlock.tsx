"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

interface CodeBlockProps {
  code?: string;
  language: string;
  title?: string;
  className?: string;
  /** Aufrufer in docsContentData uebergeben den Code als Kind statt als Prop. */
  children?: React.ReactNode;
}

export function CodeBlock({ code, language, title, className, children }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const source = code ?? (typeof children === "string" ? children : "");

  const handleCopy = async () => {
    await navigator.clipboard.writeText(source);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className={cn("my-6 overflow-hidden rounded-control border border-[var(--edge)] bg-[var(--tile)]", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-[var(--edge)] px-4 py-2">
        <div className="flex items-center gap-3">
          {title && <span className="t-caption text-[var(--ink-2)]">{title}</span>}
          <span className="t-mono inline-flex min-h-5 items-center rounded-tick border border-[var(--edge)] bg-[var(--card)] px-[6px] font-semibold uppercase text-[var(--ink-2)]">
            {language}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          className={cn("h-7", copied && "text-[var(--success-text)]")}
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[var(--success)]" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy
            </>
          )}
        </Button>
      </div>

      <pre className="t-mono overflow-x-auto bg-[var(--tile)] p-4">
        <code className={cn(
          `language-${language} t-mono block whitespace-pre`,
          "text-[var(--ink)]"
        )}>{source}</code>
      </pre>
    </div>
  );
}
