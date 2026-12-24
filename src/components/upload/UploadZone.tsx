"use client";

import * as React from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FileDropzone } from "./FileDropzone";
import { ProjectSelector } from "../projects/ProjectSelector";
import { CreateProjectButton } from "../projects/CreateProjectButton";
import {
  Zap,
  Shield,
  Globe,
  Info,
  FileArchive,
  ArrowRight
} from "lucide-react";

interface UploadZoneProps {
  onFilesUploaded?: (files: File[]) => void;
}

export function UploadZone({ onFilesUploaded }: UploadZoneProps) {
  const [uploadedFiles, setUploadedFiles] = React.useState<File[]>([]);
  const [selectedProjectId, setSelectedProjectId] = React.useState<string | null>(null);
  const [selectedProjectName, setSelectedProjectName] = React.useState<string>("");
  const [showUploadNotification, setShowUploadNotification] = React.useState(false);

  const handleProjectSelect = (projectId: string | null, projectName: string) => {
    setSelectedProjectId(projectId);
    setSelectedProjectName(projectName);
  };

  const handleProjectCreated = (project: any) => {
    // Auto-select the newly created project
    setSelectedProjectId(project.id);
    setSelectedProjectName(project.name);
    console.log('New project created and selected:', project.name);
  };

  const handleFilesSelected = (files: File[], projectInfo?: { projectId: string | null, projectName: string }) => {
    // Files are selected but not uploaded yet - no state change needed
    console.log('Files selected for review:', files.map(f => f.name));
  };

  const handleFilesUploaded = (files: File[], projectInfo?: { projectId: string | null, projectName: string }) => {
    setUploadedFiles(prev => [...prev, ...files]);
    setShowUploadNotification(true);
    // Pass project information along with files
    onFilesUploaded?.(files);
    console.log('Files uploaded and processed:', files.map(f => f.name));
  };



  return (
    <div className="w-full space-y-8">

      {/* Import Link Card */}
      <div className="max-w-4xl mx-auto">
        <Card className="border border-[var(--card-edge)] transition-[border-color,background-color] [transition-duration:var(--dur-2)] hover:border-[var(--edge-2)] hover:bg-[var(--card-hover)]">
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-pill bg-[var(--tile)] text-[var(--ink-2)]">
                <FileArchive className="h-6 w-6" strokeWidth={1.8} />
              </div>

              <div className="flex-1">
                <h3 className="mb-1 t-h4 font-semibold">
                  Import from Zotero, Mendeley, Citavi, EndNote, etc
                </h3>
                <p className="t-small text-[var(--ink-2)]">
                  Import your literature collections from reference management software
                </p>
              </div>

              <Link href="/app/import">
                <Button className="group" size="lg">
                  Import
                  <ArrowRight className="ml-2 h-4 w-4 opacity-80 transition-opacity group-hover:opacity-100" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Divider */}
      <div className="max-w-4xl mx-auto">
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-[var(--card-hair)]"></div>
          </div>
          <div className="relative flex justify-center t-caption uppercase">
            <span className="bg-[var(--paper)] px-2 text-[var(--ink-3)]">Or</span>
          </div>
        </div>
      </div>

      {/* Project Selector & Create Button */}
      <div className="max-w-4xl mx-auto">
        <ProjectSelector
          selectedProjectId={selectedProjectId}
          onProjectSelect={handleProjectSelect}
          onProjectCreated={handleProjectCreated}
        />
      </div>

      {/* Main Upload Area */}
      <div className="max-w-4xl mx-auto">
        <FileDropzone
          onFilesSelected={handleFilesSelected}
          onUploadFiles={handleFilesUploaded}
          maxFiles={100}
          selectedProjectId={selectedProjectId}
          selectedProjectName={selectedProjectName}
        />
      </div>

      {/* Upload Notification Box - appears after files are uploaded */}
      {showUploadNotification && (
        <div className="max-w-4xl mx-auto">
          <Card className="border-[var(--edge-2)] bg-[var(--tile)]">
            <CardContent className="p-6">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.8} />
                <div className="flex-1">
                  <h3 className="mb-2 font-semibold text-[var(--ink)]">
                    Vector Embeddings Running in Background
                  </h3>
                  <p className="mb-3 t-small text-[var(--ink-2)]">
                    Your documents were successfully uploaded. Now we're creating vector embeddings - this enables you to retrieve relevant pieces of context from your documents super fast using semantic search. This process runs in the background and may take a few minutes.
                  </p>
                  <div className="space-y-1 t-small text-[var(--ink-2)]">
                    <p>• You can safely navigate away from this page</p>
                    <p>• Documents will appear in your projects as they're processed</p>
                    <p>• Check your projects page to see processed documents</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Features Grid */}
      <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-4">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
              <Globe className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <CardTitle className="t-h4">Ask Questions</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>
              Search through your documents by asking questions in plain English. 
              Get instant answers.
            </CardDescription>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
              <Zap className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <CardTitle className="t-h4">Lightning Fast</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>
              Find information in your documents instantly. 
              No waiting, just fast results.
            </CardDescription>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-4">
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
              <Shield className="h-5 w-5" strokeWidth={1.8} />
            </div>
            <CardTitle className="t-h4">Secure & Private</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>
              Your documents stay private and secure. 
              Only you can access your files.
            </CardDescription>
          </CardContent>
        </Card>
      </div>


      {/* Simple Features */}
      <div className="flex justify-center">
        <div className="flex items-center gap-8 t-small text-[var(--ink-3)]">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-pill bg-[var(--success)]"></div>
            <span>Always Available</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-pill bg-[var(--ink-3)]"></div>
            <span>Easy to Use</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-pill bg-[var(--ink-3)]"></div>
            <span>Secure & Private</span>
          </div>
        </div>
      </div>
    </div>
  );
}