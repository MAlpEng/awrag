"use client";

import * as React from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { ProjectGrid } from "@/components/projects/ProjectGrid";
import { ProjectDetails } from "@/components/projects/ProjectDetails";
import { PageShell } from "@/components/layout/PageShell";

function LibraryContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const projectId = searchParams.get("project");
  const docId = searchParams.get("doc");

  const [projects, setProjects] = React.useState<any[]>([]);
  const [selectedProject, setSelectedProject] = React.useState<any | null>(null);

  React.useEffect(() => {
    if (!projectId) {
      setSelectedProject(null);
      return;
    }
    let active = true;
    fetch("/api/projects")
      .then((r) => r.json())
      .then((result) => {
        if (!active) return;
        if (result?.success) {
          const found = (result.data || []).find(
            (p: any) => p.id === projectId
          );
          setSelectedProject(found ?? null);
        }
      })
      .catch((err) => console.error("Failed to fetch projects for deep-link:", err));
    return () => {
      active = false;
    };
  }, [projectId]);

  const handleProjectClick = (project: any) => {
    setSelectedProject(project);
    const params = new URLSearchParams({ project: project.id });
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleBack = () => {
    setSelectedProject(null);
    router.push(pathname);
  };

  const handleProjectCreated = (newProject: any) => {
    setProjects((prev) => [newProject, ...prev]);
  };

  if (selectedProject) {
    return (
      <PageShell title="Library">
        <ProjectDetails
          project={selectedProject}
          onBack={handleBack}
          selectedDocumentId={docId || undefined}
        />
      </PageShell>
    );
  }

  return (
    <PageShell title="Library">
      <ProjectGrid
        onProjectClick={handleProjectClick}
        onProjectCreated={handleProjectCreated}
      />
    </PageShell>
  );
}

export default function LibraryPage() {
  return (
    <React.Suspense fallback={<div className="min-h-[40vh]" />}>
      <LibraryContent />
    </React.Suspense>
  );
}
