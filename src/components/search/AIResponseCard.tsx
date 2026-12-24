"use client";

import * as React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, Sparkles, Loader2 } from "lucide-react";
import Image from "next/image";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";

interface AIResponseCardProps {
  query: string;
  response: string;
  isStreaming: boolean;
  error: string | null;
}

export function AIResponseCard({
  query,
  response,
  isStreaming,
  error,
}: AIResponseCardProps) {
  if (error) {
    return (
      <Card className="border-[color:var(--danger)] bg-[var(--danger-soft)]">
        <CardContent className="p-5">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--danger-text)]" />
            <div className="flex-1 space-y-1">
              <h4 className="t-small font-medium text-[var(--danger-text)]">
                Response Failed
              </h4>
              <p className="t-small text-[var(--danger-text)]">{error}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!response && !isStreaming) {
    return null;
  }

  return (
    <Card>
      <CardContent className="p-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="rounded-control bg-[var(--tile)] p-2">
                <Image
                  src="/media/RAGBox_Logo_v3_white.svg"
                  alt="RAGBox"
                  width={20}
                  height={20}
                  className="w-5 h-5 brightness-0 dark:brightness-100"
                />
              </div>
              <div>
                <h3 className="flex items-center gap-2 font-semibold text-[var(--ink)]">
                  Intelligent Summary
                  {isStreaming && (
                    <Sparkles className="h-4 w-4 animate-pulse text-[var(--ink-2)]" />
                  )}
                </h3>
                <p className="t-caption text-[var(--ink-3)]">
                  Generated from your documents
                </p>
              </div>
            </div>
            {isStreaming && (
              <Badge variant="outline" className="t-caption">
                Generating...
              </Badge>
            )}
          </div>

          <div className="border-t border-[var(--card-hair)] pt-4">
            <div className="mb-3 t-small text-[var(--ink-2)]">
              <span className="font-medium">Your question:</span> "{query}"
            </div>

            <div className="prose prose-sm max-w-none dark:prose-invert">
              {!response && isStreaming && (
                <div className="flex items-center gap-2 text-[var(--ink-2)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--ink-2)]" />
                  <span className="t-small">Analyzing your documents...</span>
                </div>
              )}

              {response && (
                <div className="leading-relaxed text-[var(--ink)]">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    rehypePlugins={[rehypeHighlight]}
                  >
                    {response}
                  </ReactMarkdown>
                  {isStreaming && (
                    <span className="ml-1 inline-block h-4 w-2 animate-blink bg-[var(--ink)]" />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
