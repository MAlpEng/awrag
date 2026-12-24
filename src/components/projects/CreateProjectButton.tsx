"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

interface Project {
  id: string;
  name: string;
  description: string | null;
  document_count: number;
  total_size: number;
  created_at: string;
  updated_at: string;
}

interface CreateProjectButtonProps {
  onProjectCreated?: (project: Project) => void;
  className?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  size?: "sm" | "default" | "lg";
}

export function CreateProjectButton({ 
  onProjectCreated,
  className,
  variant = "outline",
  size = "default"
}: CreateProjectButtonProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [formData, setFormData] = React.useState({
    name: "",
    description: ""
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim()) {
      return;
    }

    try {
      setIsLoading(true);
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: formData.name.trim(),
          description: formData.description.trim() || null
        }),
      });

      const result = await response.json();

      if (result.success) {
        // Reset form
        setFormData({ name: "", description: "" });
        setIsOpen(false);
        
        // Notify parent component
        if (onProjectCreated) {
          onProjectCreated(result.data);
        }
      } else {
        console.error('Project creation failed:', result.error);
      }
    } catch (error) {
      console.error('Project creation error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: 'name' | 'description') => 
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFormData(prev => ({
        ...prev,
        [field]: e.target.value
      }));
    };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant={variant}
          size={size}
          className={cn("", className)}
        >
          <Plus className="w-4 h-4 mr-2" />
          New Project
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create New Project</DialogTitle>
          <DialogDescription>
            Create a new project to organize your documents.
          </DialogDescription>
        </DialogHeader>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label 
              htmlFor="project-name" 
              className="t-small font-medium text-[var(--ink)]"
            >
              Project Name *
            </label>
            <input
              id="project-name"
              type="text"
              required
              placeholder="e.g., Research Papers, Legal Documents"
              value={formData.name}
              onChange={handleInputChange('name')}
              className="h-11 w-full rounded-control border border-[var(--edge-ctl)] bg-[var(--tile-hi)] px-3 t-body-s text-[var(--ink)] transition-[border-color] [transition-duration:var(--dur-2)] placeholder:text-[var(--ink-3)] hover:border-[var(--edge-ctl-hi)] focus-visible:border-[var(--accent-line)] disabled:cursor-not-allowed disabled:border-[var(--edge)] disabled:bg-[var(--row)] disabled:text-[var(--ink-3)]"
              disabled={isLoading}
            />
          </div>

          <div className="space-y-2">
            <label 
              htmlFor="project-description" 
              className="t-small font-medium text-[var(--ink)]"
            >
              Description (Optional)
            </label>
            <textarea
              id="project-description"
              rows={3}
              placeholder="Brief description of what this project contains..."
              value={formData.description}
              onChange={handleInputChange('description')}
              className="w-full resize-none rounded-control border border-[var(--edge-ctl)] bg-[var(--tile-hi)] px-3 py-2 t-body-s text-[var(--ink)] transition-[border-color] [transition-duration:var(--dur-2)] placeholder:text-[var(--ink-3)] hover:border-[var(--edge-ctl-hi)] focus-visible:border-[var(--accent-line)] disabled:cursor-not-allowed disabled:border-[var(--edge)] disabled:bg-[var(--row)] disabled:text-[var(--ink-3)]"
              disabled={isLoading}
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!formData.name.trim() || isLoading}
            >
              {isLoading ? (
                <>
                  <div className="mr-2 h-4 w-4 animate-spin rounded-pill border-2 border-[var(--on-accent)] border-t-transparent" />
                  Creating...
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4 mr-2" />
                  Create Project
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}