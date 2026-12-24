"use client";

import * as React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Settings, BookOpen, Briefcase, Scale, Target } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSuccessToast } from "@/hooks/useToast";

interface CreateProjectProps {
  onProjectCreated?: (project: any) => void;
  trigger?: React.ReactNode;
}

const projectTemplates = [
  {
    id: "research",
    name: "Research Papers",
    description: "Academic papers, articles, and research documentation",
    icon: BookOpen,
    settings: {
      chunk_size: 1000,
      chunk_overlap: 200,
      embedding_model: "cohere-embed-v4",
      retrieval_method: "similarity",
    }
  },
  {
    id: "business",
    name: "Business Documents",
    description: "Policies, procedures, and business operations",
    icon: Briefcase,
    settings: {
      chunk_size: 800,
      chunk_overlap: 150,
      embedding_model: "cohere-embed-v4",
      retrieval_method: "hybrid",
    }
  },
  {
    id: "technical",
    name: "Technical Documentation",
    description: "API docs, technical specs, and developer guides",
    icon: Settings,
    settings: {
      chunk_size: 1200,
      chunk_overlap: 100,
      embedding_model: "cohere-embed-v4",
      retrieval_method: "similarity",
    }
  },
  {
    id: "legal",
    name: "Legal & Compliance",
    description: "Contracts, agreements, and legal documentation",
    icon: Scale,
    settings: {
      chunk_size: 600,
      chunk_overlap: 100,
      embedding_model: "cohere-embed-v4",
      retrieval_method: "mmr",
    }
  },
  {
    id: "custom",
    name: "Custom Project",
    description: "Configure your own settings and parameters",
    icon: Target,
    settings: {
      chunk_size: 1000,
      chunk_overlap: 200,
      embedding_model: "cohere-embed-v4",
      retrieval_method: "similarity",
    }
  },
];

export function CreateProject({ onProjectCreated, trigger }: CreateProjectProps) {
  const [open, setOpen] = React.useState(false);
  const [selectedTemplate, setSelectedTemplate] = React.useState<string | null>(null);
  const [projectName, setProjectName] = React.useState("");
  const [projectDescription, setProjectDescription] = React.useState("");
  const [step, setStep] = React.useState<"template" | "details" | "settings">("template");
  const successToast = useSuccessToast();

  const handleTemplateSelect = (templateId: string) => {
    setSelectedTemplate(templateId);
    const template = projectTemplates.find(t => t.id === templateId);
    if (template && templateId !== "custom") {
      setProjectName(template.name);
      setProjectDescription(template.description);
    }
    setStep("details");
  };

  const handleCreateProject = () => {
    const template = projectTemplates.find(t => t.id === selectedTemplate);
    const newProject = {
      id: Math.random().toString(36).substr(2, 9),
      name: projectName,
      description: projectDescription,
      template: selectedTemplate,
      settings: template?.settings,
      document_count: 0,
      total_size: 0,
      created_at: new Date().toISOString(),
    };

    onProjectCreated?.(newProject);
    
    // Show success notification
    successToast(
      "Project created.",
      "Upload documents to start searching."
    );
    
    // Reset form
    setStep("template");
    setSelectedTemplate(null);
    setProjectName("");
    setProjectDescription("");
    setOpen(false);

    console.log("Project created:", newProject);
  };

  const renderTemplateStep = () => (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Choose a Project Template</DialogTitle>
        <DialogDescription>
          Select a template that best matches your use case. You can customize settings later.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4">
        {projectTemplates.map((template) => (
          <Card
            key={template.id}
            className={cn(
              "cursor-pointer transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]",
              selectedTemplate === template.id &&
                "border-[var(--accent-line)] bg-[var(--card-active)] [box-shadow:var(--inner),0_0_0_3px_var(--accent-soft)]"
            )}
            onClick={() => handleTemplateSelect(template.id)}
          >
            <CardContent className="p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
                  <template.icon className="h-5 w-5" strokeWidth={1.8} />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold mb-1">{template.name}</h3>
                  <p className="mb-3 t-small text-[var(--ink-2)]">
                    {template.description}
                  </p>
                  <div className="flex gap-2">
                    <Badge variant="outline" className="t-caption">
                      {template.settings.chunk_size} chunk size
                    </Badge>
                    <Badge variant="outline" className="t-caption">
                      {template.settings.retrieval_method}
                    </Badge>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );

  const renderDetailsStep = () => (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>Project Details</DialogTitle>
        <DialogDescription>
          Give your project a name and description to help organize your documents.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-4">
        <div>
          <label className="t-small font-medium mb-2 block">Project Name</label>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="e.g., Research Papers, Company Policies"
            className="h-11 w-full rounded-control border border-[var(--edge-ctl)] bg-[var(--tile-hi)] px-3 t-body-s text-[var(--ink)] transition-[border-color] [transition-duration:var(--dur-2)] placeholder:text-[var(--ink-3)] hover:border-[var(--edge-ctl-hi)] focus-visible:border-[var(--accent-line)]"
          />
        </div>

        <div>
          <label className="t-small font-medium mb-2 block">Description (Optional)</label>
          <textarea
            value={projectDescription}
            onChange={(e) => setProjectDescription(e.target.value)}
            placeholder="Describe what kind of documents you'll store in this project..."
            rows={3}
            className="w-full resize-none rounded-control border border-[var(--edge-ctl)] bg-[var(--tile-hi)] px-3 py-2 t-body-s text-[var(--ink)] transition-[border-color] [transition-duration:var(--dur-2)] placeholder:text-[var(--ink-3)] hover:border-[var(--edge-ctl-hi)] focus-visible:border-[var(--accent-line)]"
          />
        </div>

        {selectedTemplate && selectedTemplate !== "custom" && (
          <div className="rounded-block border border-[var(--card-hair)] bg-[var(--tile)] p-4">
            <div className="mb-2 flex items-center gap-2">
              <Settings className="h-4 w-4 text-[var(--ink-3)]" />
              <span className="t-small font-medium">Template Settings</span>
            </div>
            <div className="space-y-1 t-small text-[var(--ink-2)]">
              <p>• Optimized for {projectTemplates.find(t => t.id === selectedTemplate)?.name.toLowerCase()}</p>
              <p>• Chunk size: {projectTemplates.find(t => t.id === selectedTemplate)?.settings.chunk_size} characters</p>
              <p>• Retrieval method: {projectTemplates.find(t => t.id === selectedTemplate)?.settings.retrieval_method}</p>
            </div>
          </div>
        )}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={() => setStep("template")}>
          Back
        </Button>
        <Button 
          onClick={handleCreateProject}
          disabled={!projectName.trim()}
        >
          <Plus className="w-4 h-4 mr-2" />
          Create Project
        </Button>
      </DialogFooter>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button>
            <Plus className="w-4 h-4 mr-2" />
            New Project
          </Button>
        )}
      </DialogTrigger>
      
      <DialogContent className="sm:max-w-2xl">
        {step === "template" && renderTemplateStep()}
        {step === "details" && renderDetailsStep()}
      </DialogContent>
    </Dialog>
  );
}