import * as React from "react";
import { cn } from "@/lib/utils";

interface Parameter {
  name: string;
  type: string;
  required: boolean;
  default?: string;
  description: string;
}

interface ParamTableProps {
  parameters: Parameter[];
  className?: string;
}

export function ParamTable({ parameters, className }: ParamTableProps) {
  return (
    <div className={cn("my-6 overflow-x-auto rounded-surface border border-[var(--card-edge)] bg-[var(--card)]", className)}>
      <table className="w-full min-w-[640px] border-collapse">
        <thead>
          <tr>
            <th className="t-label whitespace-nowrap border-b border-[var(--edge)] px-3 py-2 text-left">Parameter</th>
            <th className="t-label whitespace-nowrap border-b border-[var(--edge)] px-3 py-2 text-left">Type</th>
            <th className="t-label whitespace-nowrap border-b border-[var(--edge)] px-3 py-2 text-left">Required</th>
            <th className="t-label whitespace-nowrap border-b border-[var(--edge)] px-3 py-2 text-left">Default</th>
            <th className="t-label border-b border-[var(--edge)] px-3 py-2 text-left">Description</th>
          </tr>
        </thead>
        <tbody>
          {parameters.map((param) => (
            <tr
              key={param.name}
              className="border-b border-[var(--card-hair)] transition-colors [transition-duration:var(--dur-1)] last:border-b-0 hover:bg-[var(--row)]"
            >
              <td className="px-3 py-[14px]">
                <code className="t-mono whitespace-nowrap rounded-tick border border-[var(--edge)] bg-[var(--tile)] px-[6px] font-semibold text-[var(--ink)]">{param.name}</code>
              </td>
              <td className="px-3 py-[14px]">
                <code className="t-mono whitespace-nowrap rounded-tick border border-[var(--edge)] bg-[var(--tile)] px-[6px] text-[var(--ink-2)]">{param.type}</code>
              </td>
              <td className="px-3 py-[14px]">
                <span
                  className={cn(
                    "t-caption inline-flex min-h-6 items-center rounded-pill border px-[9px] font-semibold",
                    param.required
                      ? "border-[var(--edge-2)] bg-[var(--tile)] text-[var(--ink)]"
                      : "border-[var(--edge)] bg-[var(--tile)] text-[var(--ink-3)]"
                  )}
                >
                  {param.required ? "Yes" : "No"}
                </span>
              </td>
              <td className="px-3 py-[14px]">
                {param.default ? (
                  <code className="t-mono rounded-tick border border-[var(--edge)] bg-[var(--tile)] px-[6px] text-[var(--ink-2)]">{param.default}</code>
                ) : (
                  <span className="t-caption text-[var(--ink-3)]">-</span>
                )}
              </td>
              <td className="t-small px-3 py-[14px]">{param.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
