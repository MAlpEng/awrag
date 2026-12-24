"use client";

import * as React from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Folder } from "lucide-react";
import { cn } from "@/lib/utils";
import { CreateProjectButton } from "./CreateProjectButton";

interface Project {
  id: string;
  name: string;
  description: string | null;
  document_count?: number;
  created_at: string;
}

interface ProjectSelectorProps {
  selectedProjectId: string | null;
  onProjectSelect: (projectId: string | null, projectName: string) => void;
  onProjectCreated?: (project: any) => void;
  className?: string;
}

export function ProjectSelector({ 
  selectedProjectId, 
  onProjectSelect,
  onProjectCreated,
  className 
}: ProjectSelectorProps) {
  const [projects, setProjects] = React.useState<Project[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [defaultProject, setDefaultProject] = React.useState<Project | null>(null);

  // Fetch existing projects
  React.useEffect(() => {
    const fetchProjects = async () => {
      try {
        setIsLoading(true);
        const response = await fetch('/api/projects');
        if (response.ok) {
          const result = await response.json();
          if (result.success) {
            const projectList = result.data || [];
            console.log('✅ API SUCCESS - Loaded projects from database:', projectList.length);
            setProjects(projectList);
            
            // Find and set the default project
            const defaultProj = projectList.find((p: Project) => p.name === 'Default Project');
            if (defaultProj) {
              console.log('✅ REAL Default Project found:', defaultProj.id);
              setDefaultProject(defaultProj);
            }
          }
        }
      } catch (error) {
        console.error('Failed to fetch projects:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchProjects();
  }, []);

  // Set default selection to Default Project on mount
  React.useEffect(() => {
    if (!selectedProjectId && defaultProject) {
      onProjectSelect(defaultProject.id, defaultProject.name);
    }
  }, [defaultProject]); // Remove selectedProjectId from deps to avoid preventing initial selection

  const handleProjectChange = (value: string) => {
    const selectedProject = projects.find(p => p.id === value);
    if (selectedProject) {
      onProjectSelect(selectedProject.id, selectedProject.name);
    }
  };

  const handleProjectCreated = (newProject: Project) => {
    console.log('✅ NEW PROJECT CREATED:', newProject.id, newProject.name);
    
    // Add new project to the projects list
    setProjects(prev => [newProject, ...prev]);
    
    // Auto-select the newly created project
    onProjectSelect(newProject.id, newProject.name);
    
    // Call the parent callback if provided
    if (onProjectCreated) {
      onProjectCreated(newProject);
    }
  };

  const getSelectedValue = () => {
    // If we have a selectedProjectId, use it
    if (selectedProjectId) return selectedProjectId;
    // If we have a default project, use its ID
    if (defaultProject) return defaultProject.id;
    // Otherwise, empty string (shows placeholder)
    return "";
  };

  const formatProjectDescription = (project: Project) => {
    const docCount = project.document_count || 0;
    const date = new Date(project.created_at).toLocaleDateString();
    return `${docCount} documents • Created ${date}`;
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Centered Title */}
      <h3 className="t-h4 font-semibold text-center">
        Project Selection
      </h3>
      
      {/* 75%-25% Grid: Project Selection + New Project Button */}
      <div className="max-w-2xl mx-auto">
        <div className="grid grid-cols-4 gap-4 items-start">
          {/* Left Column: Project Selection (75% width) */}
          <div className="col-span-3 space-y-2 flex justify-end">
            <div className="max-w-md w-full">
              <Select
                value={getSelectedValue()}
                onValueChange={handleProjectChange}
                disabled={isLoading}
              >
                <SelectTrigger className="w-full h-10 text-left">
                  <SelectValue placeholder="Select project..." />
                </SelectTrigger>
                <SelectContent>
                  {/* Existing Projects */}
                  {projects.length > 0 && (
                    <>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id}>
                          <div className="flex items-center gap-3 py-1">
                            <div className="flex h-4 w-4 items-center justify-center text-[var(--ink-3)]">
                              <Folder className="w-4 h-4" />
                            </div>
                            <div>
                              <div className="font-medium t-small">
                                {project.name}
                              </div>
                              <div className="t-caption text-[var(--ink-3)]">
                                {formatProjectDescription(project)}
                              </div>
                            </div>
                          </div>
                        </SelectItem>
                      ))}
                    </>
                  )}

                  {/* Loading State */}
                  {isLoading && (
                    <SelectItem value="loading" disabled>
                      <div className="flex items-center gap-3 py-1 text-[var(--ink-3)]">
                        <div className="h-4 w-4 animate-spin rounded-pill border-2 border-[var(--edge)] border-t-[var(--ink-3)]" />
                        Loading projects...
                      </div>
                    </SelectItem>
                  )}

                  {/* No Projects State */}
                  {!isLoading && projects.length === 0 && (
                    <div className="px-3 py-2 t-small text-[var(--ink-3)]">
                      No projects yet.
                    </div>
                  )}
                </SelectContent>
              </Select>
              
              {/* Description centered under dropdown box */}
              <p className="mt-1 text-center t-caption text-[var(--ink-3)]">
                Files will be organized into this project
              </p>
            </div>
          </div>

          {/* Right Column: New Project Button (25% width) */}
          <div className="col-span-1 flex items-start justify-start">
            <CreateProjectButton
              onProjectCreated={handleProjectCreated}
              variant="outline"
              className="h-10 w-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}