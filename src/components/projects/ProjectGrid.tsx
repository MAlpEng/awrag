"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProjectCard, type ProjectCardProject } from "./ProjectCard";
import { CreateProjectButton } from "./CreateProjectButton";
import { ProjectDeleteConfirmDialog } from "./ProjectDeleteConfirmDialog";
import { Search, Filter, Folder, RefreshCw } from "lucide-react";

interface Project {
  id: string;
  name: string;
  description: string | null;
  document_count: number;
  total_size: number;
  created_at: string;
  updated_at: string;
}

interface ProjectGridProps {
  onProjectClick?: (project: ProjectCardProject) => void;
  onProjectCreated?: (project: Project) => void;
}

export function ProjectGrid({ onProjectClick, onProjectCreated }: ProjectGridProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [filteredProjects, setFilteredProjects] = React.useState<Project[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  // Delete dialog state
  const [deleteDialog, setDeleteDialog] = React.useState<{
    isOpen: boolean;
    project: Project | null;
    isDeleting: boolean;
  }>({
    isOpen: false,
    project: null,
    isDeleting: false,
  });

  // Fetch projects from API
  const fetchProjects = React.useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await fetch('/api/projects');
      const result = await response.json();

      if (result.success) {
        setProjects(result.data || []);
      } else {
        setError(result.error || 'Failed to load projects');
      }
    } catch (err) {
      setError('Network error. Please try again.');
      console.error('Failed to fetch projects:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load projects on mount
  React.useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  // Filter projects based on search query
  React.useEffect(() => {
    if (searchQuery.trim()) {
      const filtered = projects.filter(project =>
        project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        project.description?.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredProjects(filtered);
    } else {
      setFilteredProjects(projects);
    }
  }, [searchQuery, projects]);

  const handleProjectView = (project: any) => {
    console.log('View project:', project);
  };

  const handleProjectEdit = (project: any) => {
    console.log('Edit project:', project);
  };

  const handleProjectDelete = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (project) {
      setDeleteDialog({
        isOpen: true,
        project: project,
        isDeleting: false,
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteDialog.project) return;

    setDeleteDialog(prev => ({ ...prev, isDeleting: true }));

    try {
      const response = await fetch(`/api/projects/${deleteDialog.project.id}`, {
        method: 'DELETE',
      });

      const result = await response.json();

      if (result.success) {
        // Remove project from local state
        setProjects(prev => prev.filter(p => p.id !== deleteDialog.project!.id));

        // Close dialog
        setDeleteDialog({
          isOpen: false,
          project: null,
          isDeleting: false,
        });

        // Show success message (could add toast here)
        console.log('Project deleted successfully:', result.message);
      } else {
        console.error('Failed to delete project:', result.error);
        alert(`Failed to delete project: ${result.error}`);
      }
    } catch (error) {
      console.error('Delete request failed:', error);
      alert('Network error. Please try again.');
    } finally {
      setDeleteDialog(prev => ({ ...prev, isDeleting: false }));
    }
  };

  const handleDeleteCancel = () => {
    setDeleteDialog({
      isOpen: false,
      project: null,
      isDeleting: false,
    });
  };

  const handleProjectCreated = (newProject: Project) => {
    // Add new project to local state
    setProjects(prev => [newProject, ...prev]);

    // Call parent callback if provided
    if (onProjectCreated) {
      onProjectCreated(newProject);
    }
  };

  // Removed document search functionality - projects tab only searches project names/descriptions

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <div className="space-y-4">
        {/* Title + Actions */}
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="t-h3 font-bold tracking-tight">Projects</h2>
            <p className="text-[var(--ink-2)]">
              Organize your documents into projects for better management
            </p>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={fetchProjects}
              disabled={isLoading}
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <CreateProjectButton
              onProjectCreated={handleProjectCreated}
              variant="outline"
            />
          </div>
        </div>

        {/* Search and Filter */}
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex gap-2 flex-1 max-w-2xl">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
              <input
                type="text"
                placeholder="Search projects by name or description..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-11 w-full rounded-control border border-[var(--edge-ctl)] bg-[var(--tile-hi)] pl-10 pr-4 t-body-s text-[var(--ink)] transition-[border-color] [transition-duration:var(--dur-2)] placeholder:text-[var(--ink-3)] hover:border-[var(--edge-ctl-hi)] focus-visible:border-[var(--accent-line)]"
              />
            </div>
          </div>

          <Button variant="outline">
            <Filter className="w-4 h-4 mr-2" />
            Filter
          </Button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <Card className="border-[color:var(--danger)] bg-[var(--danger-soft)]">
          <CardContent className="flex flex-col items-center justify-center py-8 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-control bg-[var(--danger-soft)] text-[var(--danger-text)]">
              <Folder className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <h3 className="mb-2 t-h4 font-semibold text-[var(--danger-text)]">
              Failed to load projects
            </h3>
            <p className="mb-4 max-w-sm text-[var(--ink-2)]">
              {error}
            </p>
            <Button onClick={fetchProjects} variant="outline">
              <RefreshCw className="w-4 h-4 mr-2" />
              Try Again
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Loading State */}
      {isLoading && !error && (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="mb-2 h-4 w-3/4 rounded-tick bg-[var(--tile)]"></div>
                <div className="mb-4 h-3 w-1/2 rounded-tick bg-[var(--tile)]"></div>
                <div className="flex items-center justify-between">
                  <div className="h-3 w-16 rounded-tick bg-[var(--tile)]"></div>
                  <div className="h-3 w-12 rounded-tick bg-[var(--tile)]"></div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Projects Grid */}
      {!isLoading && !error && filteredProjects.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onClick={onProjectClick}
              onView={handleProjectView}
              onEdit={handleProjectEdit}
              onDelete={handleProjectDelete}
            />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && filteredProjects.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
              <Folder className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <h3 className="mb-2 t-h4 font-semibold">
              {searchQuery ? "No projects found." : "No projects yet."}
            </h3>
            <p className="mb-4 max-w-sm text-[var(--ink-2)]">
              {searchQuery 
                ? `Nothing matches “${searchQuery}”.`
                : "Create a project to group your documents."
              }
            </p>
            {!searchQuery && (
              <CreateProjectButton
                onProjectCreated={handleProjectCreated}
                variant="outline"
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* Sticky Project Stats Footer */}
      {!isLoading && !error && filteredProjects.length > 0 && (
        <div className="sticky bottom-0 z-20 mt-4 grid grid-cols-2 gap-4 border-t border-[var(--edge)] bg-[var(--glass-2)] pb-3 pt-4 [backdrop-filter:var(--blur-l)] md:grid-cols-4">
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--ink)]">
              {filteredProjects.length}
            </div>
            <div className="t-small text-[var(--ink-3)]">Projects</div>
          </div>
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--ink)]">
              {filteredProjects.reduce((sum, p) => sum + p.document_count, 0)}
            </div>
            <div className="t-small text-[var(--ink-3)]">Documents</div>
          </div>
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--ink)]">
              {Math.round(filteredProjects.reduce((sum, p) => sum + p.total_size, 0) / (1024 * 1024))}MB
            </div>
            <div className="t-small text-[var(--ink-3)]">Total Size</div>
          </div>
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--success-text)]">100%</div>
            <div className="t-small text-[var(--ink-3)]">Processed</div>
          </div>
        </div>
      )}

      {/* Project Delete Confirmation Dialog */}
      <ProjectDeleteConfirmDialog
        isOpen={deleteDialog.isOpen}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        projectName={deleteDialog.project?.name || ""}
        isDeleting={deleteDialog.isDeleting}
        documentCount={deleteDialog.project?.document_count || 0}
      />
    </div>
  );
}