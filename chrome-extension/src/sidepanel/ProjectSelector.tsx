import React from 'react';
import { ChevronDown, ChevronRight, FolderOpen } from 'lucide-react';
import type { Project } from '../types';

interface ProjectSelectorProps {
  projects: Project[];
  selectedProjectIds: string[];
  selectAll: boolean;
  onSelectAll: (checked: boolean) => void;
  onToggleProject: (projectId: string) => void;
  isLoading: boolean;
  isExpanded: boolean;
  onToggleExpanded: () => void;
}

export const ProjectSelector: React.FC<ProjectSelectorProps> = ({
  projects,
  selectedProjectIds,
  selectAll,
  onSelectAll,
  onToggleProject,
  isLoading,
  isExpanded,
  onToggleExpanded,
}) => {
  // Calculate summary text
  const summaryText = selectAll
    ? 'All Projects'
    : selectedProjectIds.length === 0
    ? 'No projects selected'
    : `${selectedProjectIds.length} ${selectedProjectIds.length === 1 ? 'project' : 'projects'}`;

  return (
    <div className="project-selector-section">
      {/* Collapsible Header */}
      <div
        className="project-selector-header"
        onClick={onToggleExpanded}
        title="Show or hide the project filter"
      >
        <div className="project-selector-title">
          <FolderOpen size={13} />
          <span>Search Scope</span>
        </div>
        <div className="project-selector-actions">
          <span className="project-selector-summary">{summaryText}</span>
          <button
            className="expand-btn"
            aria-label={isExpanded ? 'Collapse the project list' : 'Expand the project list'}
            aria-expanded={isExpanded}
            title={isExpanded ? 'Collapse the project list' : 'Expand the project list'}
          >
            {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        </div>
      </div>

      {/* Expanded Project List */}
      {isExpanded && (
        <div className="project-list">
          {/* Loading State */}
          {isLoading && (
            <div className="project-loading">Loading projects...</div>
          )}

          {/* Empty State */}
          {!isLoading && projects.length === 0 && (
            <div className="project-empty">No projects found</div>
          )}

          {/* Project Checkboxes */}
          {!isLoading && projects.length > 0 && (
            <>
              {/* "All Projects" Master Checkbox */}
              <label className="project-item" title="Search across all projects">
                <input
                  type="checkbox"
                  checked={selectAll}
                  onChange={(e) => onSelectAll(e.target.checked)}
                />
                <strong>All Projects</strong>
              </label>

              <hr className="project-separator" />

              {/* Individual Project Checkboxes */}
              {projects.map(project => (
                <label
                  key={project.id}
                  className={`project-item ${selectAll ? 'disabled' : ''}`}
                  title={
                    selectAll
                      ? 'Uncheck "All Projects" to search single projects'
                      : `Search only in ${project.name}`
                  }
                >
                  <input
                    type="checkbox"
                    checked={selectedProjectIds.includes(project.id)}
                    onChange={() => onToggleProject(project.id)}
                    disabled={selectAll}
                    aria-disabled={selectAll ? true : undefined}
                  />
                  <span>
                    {project.name} ({project.document_count} docs)
                  </span>
                </label>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
};
