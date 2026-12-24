"use client";

import * as React from "react";
import { FolderOpen, FileText, Database, CheckCircle2 } from "lucide-react";
import { formatBytes } from "@/lib/utils";

interface StatsData {
  totalProjects: number;
  totalDocuments: number;
  totalStorage: number;
  processedDocuments: number;
}

type IconName = "folder" | "file" | "storage" | "check";

const ICONS: Record<IconName, { component: typeof FolderOpen; color: string }> = {
  folder: { component: FolderOpen, color: "var(--ink-2)" },
  file: { component: FileText, color: "var(--ink-2)" },
  storage: { component: Database, color: "var(--ink-2)" },
  check: { component: CheckCircle2, color: "var(--success)" },
};

function StatItem({
  value,
  title,
  iconName,
}: {
  value: string | number;
  title: string;
  iconName: IconName;
}) {
  const { component: Icon, color } = ICONS[iconName];

  return (
    <div className="flex items-center gap-1.5 whitespace-nowrap">
      <span className="font-mono t-mono leading-[20px] tabular-nums text-[var(--ink)]">
        {value}
      </span>
      <span className="t-caption leading-[20px] text-[var(--ink-2)]">
        {title}
      </span>
      <div style={{ color }}>
        <Icon className="h-3.5 w-3.5" />
      </div>
    </div>
  );
}

export function StatsBar() {
  const [stats, setStats] = React.useState<StatsData | null>(null);

  React.useEffect(() => {
    fetch("/api/stats")
      .then((r) => r.json())
      .then((res) => {
        if (res.success) setStats(res.data);
      })
      .catch(() => {});
  }, []);

  if (!stats) return null;

  const processPercent =
    stats.totalDocuments > 0
      ? `${Math.round((stats.processedDocuments / stats.totalDocuments) * 100)}%`
      : "—";

  return (
    <div className="flex items-center gap-6 md:gap-8 overflow-x-auto">
      <StatItem
        value={stats.totalProjects}
        title="Total Projects"
        iconName="folder"
      />
      <StatItem
        value={stats.totalDocuments}
        title="Total Documents"
        iconName="file"
      />
      <StatItem
        value={formatBytes(stats.totalStorage)}
        title="Storage Used"
        iconName="storage"
      />
      <StatItem value={processPercent} title="Processed" iconName="check" />
    </div>
  );
}
