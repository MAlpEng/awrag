"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { ProjectSelector } from "@/components/projects/ProjectSelector";
import { ZipImporter } from "@/components/upload/ZipImporter";
import { YouTubeEmbed } from "@/components/how-it-works/YouTubeEmbed";
import { FileText, Download, CheckCircle, AlertCircle, Info } from "lucide-react";

export default function LiteratureImportPage() {
  const [selectedProjectId, setSelectedProjectId] = React.useState<string | null>(null);
  const [selectedProjectName, setSelectedProjectName] = React.useState<string>("");
  const [showUploadNotification, setShowUploadNotification] = React.useState(false);

  const handleProjectSelect = (projectId: string | null, projectName: string) => {
    setSelectedProjectId(projectId);
    setSelectedProjectName(projectName);
  };

  const handleProjectCreated = (project: any) => {
    setSelectedProjectId(project.id);
    setSelectedProjectName(project.name);
    console.log('New project created and selected:', project.name);
  };

  const handleImportCompleted = () => {
    setShowUploadNotification(true);
    console.log('ZIP import completed');
  };

  return (
    <PageShell
      title="Import from reference manager"
      description="Upload a ZIP file containing your citation metadata (RIS/BibTeX) and PDFs from Mendeley, Citavi, EndNote, or other tools"
    >
        {/* Requirements Info */}
        <Card className="p-6">
          <div className="flex items-start gap-3">
            <Info className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--ink-2)]" strokeWidth={1.8} />
            <div className="space-y-3">
              <p className="font-semibold text-[var(--ink)]">
                What you need
              </p>
              <ul className="ml-4 list-disc space-y-2 t-small text-[var(--ink-2)]">
                <li>Export RIS/BibTeX + PDFs from your reference manager as one ZIP file</li>
                <li>Only PDFs with matching metadata will be imported</li>
                <li>A ZIP of plain PDFs without citation metadata is not supported here</li>
                <li><strong>Upload one ZIP per collection/folder</strong>; use the project selector below to choose or create the destination folder in awRAG</li>
              </ul>
            </div>
          </div>
        </Card>

        {/* Project Selector */}
        <div className="space-y-2">
          <p className="t-small text-[var(--ink-2)]">
            <strong>Choose destination folder:</strong> All documents from your ZIP will be imported into the selected project.
            <span className="italic"> (RIS/BibTeX files don't include folder structure, so upload one ZIP per collection)</span>
          </p>
          <ProjectSelector
            selectedProjectId={selectedProjectId}
            onProjectSelect={handleProjectSelect}
            onProjectCreated={handleProjectCreated}
          />
        </div>

        {/* ZIP Uploader */}
        <ZipImporter
          selectedProjectId={selectedProjectId}
          selectedProjectName={selectedProjectName}
          onImportStarted={() => {
            console.log('ZIP import started');
          }}
          onImportCompleted={handleImportCompleted}
        />

        {/* Tutorial Video */}
        <Card>
          <CardHeader className="text-center space-y-2">
            <CardTitle className="t-h3">
              Watch RIS/BibTeX Import in Action
            </CardTitle>
            <p className="text-center text-[var(--ink-2)]">
              See how to export from your reference manager and import to awRAG
            </p>
          </CardHeader>
          <CardContent>
            <YouTubeEmbed
              videoId="2_Ov7jr8qv8"
              title="RIS/BibTeX Import Tutorial - awRAG.io"
            />
          </CardContent>
        </Card>

        {/* Upload Notification Box - appears after ZIP upload completes */}
        {showUploadNotification && (
          <Card className="border-[var(--edge-2)] bg-[var(--tile)]">
            <CardContent className="p-6">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-5 w-5 text-[var(--ink-2)]" strokeWidth={1.8} />
                <div className="flex-1">
                  <h3 className="mb-2 font-semibold text-[var(--ink)]">
                    ZIP Upload Completed - Processing in Background
                  </h3>
                  <p className="mb-3 t-small text-[var(--ink-2)]">
                    Your ZIP file was successfully uploaded. Now we're parsing citation metadata (RIS/BibTeX), matching PDFs to metadata, and creating vector embeddings. Only PDFs with matching metadata will be imported. This process runs in the background and may take a few minutes.
                  </p>
                  <div className="space-y-1 t-small text-[var(--ink-2)]">
                    <p>• You can safely navigate away from this page</p>
                    <p>• Matched documents will appear in your project as they're processed</p>
                    <p>• Check your projects page to see imported documents</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Export Instructions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              How to export from your reference manager
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Mendeley Instructions */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 t-h4 font-semibold">
                <Download className="h-4 w-4 text-[var(--ink-2)]" />
                Mendeley
              </h3>
              <p className="t-small text-[var(--ink-3)]">Manual assembly required</p>
              <ol className="ml-6 list-decimal space-y-2 t-small text-[var(--ink-2)]">
                <li>Open Mendeley Desktop</li>
                <li>Go to <strong>File → Export</strong> → Choose <strong>RIS format</strong> and save the .ris file</li>
                <li>Manually gather all PDFs from your Mendeley folder</li>
                <li>Create a ZIP file containing the .ris file and all PDFs</li>
                <li>Upload the ZIP file above</li>
              </ol>
            </div>

            {/* Citavi Instructions */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 t-h4 font-semibold">
                <Download className="h-4 w-4 text-[var(--ink-2)]" />
                Citavi (Recommended)
              </h3>
              <p className="rounded-control border border-[color:var(--success)] bg-[var(--success-soft)] p-2 t-small font-medium text-[var(--success-text)]">
                Built-in combined export.
              </p>
              <ol className="ml-6 list-decimal space-y-2 t-small text-[var(--ink-2)]">
                <li>Open your Citavi project</li>
                <li>Go to <strong>File → Export → Export Project</strong></li>
                <li>Choose <strong>RIS format</strong></li>
                <li>Enable <strong>"Include linked files"</strong> option (this includes PDFs)</li>
                <li>Select <strong>ZIP as output format</strong> → Upload the ZIP file above</li>
              </ol>
            </div>

            {/* EndNote Instructions */}
            <div className="space-y-3">
              <h3 className="flex items-center gap-2 t-h4 font-semibold">
                <Download className="h-4 w-4 text-[var(--ink-2)]" />
                EndNote
              </h3>
              <p className="t-small text-[var(--ink-3)]">Manual assembly required</p>
              <ol className="ml-6 list-decimal space-y-2 t-small text-[var(--ink-2)]">
                <li>Open your EndNote library</li>
                <li>Go to <strong>File → Export</strong> → Choose <strong>BibTeX format</strong> and save the .bib file</li>
                <li>Manually gather all PDF attachments from your EndNote folder</li>
                <li>Create a ZIP file containing the .bib file and all PDFs</li>
                <li>Upload the ZIP file above</li>
              </ol>
            </div>

            {/* General Note */}
            <div className="mt-6 rounded-block border border-[var(--edge-2)] bg-[var(--tile)] p-4">
              <div className="flex items-start gap-3">
                <CheckCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-[var(--ink-2)]" strokeWidth={1.8} />
                <div className="space-y-2">
                  <p className="t-small font-medium text-[var(--ink)]">
                    Important Requirements
                  </p>
                  <ul className="ml-4 list-disc space-y-1 t-small text-[var(--ink-2)]">
                    <li>
                      Your ZIP must contain <strong>both</strong> a citation file (.ris or .bib) <strong>and</strong> PDF files
                    </li>
                    <li>
                      Only PDFs with matching metadata entries will be imported
                    </li>
                    <li>
                      <strong>Upload one ZIP per collection/folder</strong> from your reference manager; all documents will go to your selected project
                    </li>
                    <li>
                      PDF filenames should match what's in your reference manager (e.g., "Smith_2020.pdf")
                    </li>
                    <li>
                      awRAG automatically normalizes filenames (spaces, underscores, and dashes don't matter)
                    </li>
                    <li>
                      After upload, check the import status to see how many documents were matched and imported
                    </li>
                    <li>
                      For plain PDF uploads without metadata, use the <strong>regular Upload page</strong> instead
                    </li>
                  </ul>
                  <p className="mt-2 t-small text-[var(--ink-2)]">
                    The exact export steps may vary depending on your software version. If you need help, please contact our support team.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
    </PageShell>
  );
}
