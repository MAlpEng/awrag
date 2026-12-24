"use client";

import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  FolderOpen,
  FileText,
  Calendar,
  MoreVertical,
  Eye,
  Edit,
  Trash2,
  Download
} from "lucide-react";
import { formatDate, formatBytes } from "@/lib/utils";

/*
 * Kartenvertrag als eigener Typ statt Partial<Project>: die Bibliothek reicht
 * Zeilen aus /api/projects weiter, deren description null sein darf.
 */
export interface ProjectCardProject {
  id: string;
  name: string;
  description?: string | null;
  document_count: number;
  total_size: number;
  created_at: string;
}

interface ProjectCardProps {
  project: ProjectCardProject;
  onView?: (project: ProjectCardProject) => void;
  onEdit?: (project: ProjectCardProject) => void;
  onDelete?: (projectId: string) => void;
  onClick?: (project: ProjectCardProject) => void;
}

export function ProjectCard({ 
  project, 
  onView, 
  onEdit, 
  onDelete, 
  onClick 
}: ProjectCardProps) {
  const [showActions, setShowActions] = React.useState(false);

  const handleCardClick = (e: React.MouseEvent) => {
    // Don't trigger card click if clicking on action buttons
    if ((e.target as HTMLElement).closest('[data-action-button]')) {
      return;
    }
    onClick?.(project);
  };

  return (
    <Card 
      className="group cursor-pointer transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]"
      onClick={handleCardClick}
    >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
              <FolderOpen className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <div>
              <CardTitle className="t-h4 leading-tight">{project.name}</CardTitle>
              <div className="mt-1 flex items-center gap-2">
                <Calendar className="h-3 w-3 text-[var(--ink-3)]" />
                <span className="t-caption text-[var(--ink-3)]">
                  Created {formatDate(project.created_at)}
                </span>
              </div>
            </div>
          </div>
          
          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              className="w-8 h-8 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
              onClick={(e) => {
                e.stopPropagation();
                setShowActions(!showActions);
              }}
              data-action-button
            >
              <MoreVertical className="w-4 h-4" />
            </Button>
            
            {showActions && (
              <div className="absolute right-0 top-8 z-10 w-48 rounded-block border border-[var(--menu-border)] bg-[var(--menu-surface)] py-1 [box-shadow:var(--menu-shadow)]">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 w-full justify-start gap-2 px-3 text-[var(--danger-text)] hover:text-[var(--danger-text)]"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete?.(project.id);
                    setShowActions(false);
                  }}
                  data-action-button
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Project
                </Button>
              </div>
            )}
          </div>
        </div>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {project.description && (
          <CardDescription className="line-clamp-2">
            {project.description}
          </CardDescription>
        )}
        
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4 t-small text-[var(--ink-3)]">
            <div className="flex items-center gap-1">
              <FileText className="h-4 w-4" />
              <span>{project.document_count} docs</span>
            </div>
            <div className="t-caption">
              {formatBytes(project.total_size)}
            </div>
          </div>
          
          <Badge variant="secondary" className="t-caption">
            Active
          </Badge>
        </div>

        {/* Progress indicator for recent activity */}
        <div className="space-y-2">
          <div className="flex justify-between t-caption text-[var(--ink-3)]">
            <span>Processing Status</span>
            <span>100%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-pill bg-[var(--row-edge)]">
            <div className="h-full rounded-pill bg-[var(--success)]" style={{ width: "100%" }} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}