"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/*
 * Vertrag 2.4/2.5: Track --row-edge, Fuellung --accent-solid, ab 85 % --warning,
 * ab 95 % --danger. Kein Glow, kein animate-pulse-ring — Statusfarbe traegt
 * allein der Strich, die Zahl bleibt --ink-2.
 */
interface CircularGaugeProps {
  value: number;
  max: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
  showPercentage?: boolean;
}

const gaugeStroke = (percentage: number) => {
  if (percentage >= 95) return "var(--danger)";
  if (percentage >= 85) return "var(--warning)";
  return "var(--accent-solid)";
};

export function CircularGauge({
  value,
  max,
  size = 120,
  strokeWidth = 10,
  className,
  showPercentage = true,
}: CircularGaugeProps) {
  const percentage = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;

  return (
    <div className={cn("flex flex-col items-center", className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="transform -rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="var(--row-edge)"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={gaugeStroke(percentage)}
            strokeWidth={strokeWidth}
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{
              transition:
                "stroke-dashoffset var(--dur-3) var(--ease), stroke var(--dur-2) var(--ease)",
            }}
          />
        </svg>

        {showPercentage && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="t-h3 font-semibold leading-[30px] tabular-nums text-[var(--ink-2)]">
              {Math.round(percentage)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
