"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CircularGauge } from "./CircularGauge";
import { formatNumber } from "@/lib/utils";

interface UsageGaugeCardProps {
  title: string;
  value: number;
  max: number;
  iconName: "file" | "search";
  unit?: string;
}

export function UsageGaugeCard({
  title,
  value,
  max,
  iconName,
  unit = "items",
}: UsageGaugeCardProps) {
  const icons = {
    file: (
      <svg className="w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
      </svg>
    ),
    search: (
      <svg className="w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
      </svg>
    ),
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 t-body-s font-semibold leading-[24px]">
          <span className="text-[var(--ink-2)]">{icons[iconName]}</span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex justify-center">
          <CircularGauge value={value} max={max} />
        </div>
        <div className="space-y-1 text-center">
          <p className="t-body-s leading-[24px] font-medium tabular-nums text-[var(--ink)]">
            {formatNumber(value)} / {formatNumber(max)}
          </p>
          <p className="t-caption leading-[20px] text-[var(--ink-3)]">{unit}</p>
        </div>
      </CardContent>
    </Card>
  );
}
