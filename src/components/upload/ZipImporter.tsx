"use client";

import * as React from "react";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileArchive, Upload, Loader2, Check } from "lucide-react";
import { cn, formatBytes } from "@/lib/utils";

interface ZipImporterProps {
  selectedProjectId: string | null;
  selectedProjectName: string;
  onImportStarted?: () => void;
  onImportCompleted?: () => void;
}

export function ZipImporter({
  selectedProjectId,
  selectedProjectName,
  onImportStarted,
  onImportCompleted
}: ZipImporterProps) {
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadComplete, setUploadComplete] = React.useState(false);
  const [fileName, setFileName] = React.useState<string>("");
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileSelect = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Reset states
    setErrorMessage(null);
    setUploadComplete(false);

    // Validate file type
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setErrorMessage('Please select a ZIP file (.zip extension)');
      return;
    }

    // Validate file size (max 500MB)
    const maxSize = 500 * 1024 * 1024;
    if (file.size > maxSize) {
      setErrorMessage(`ZIP file must be smaller than ${formatBytes(maxSize)}`);
      return;
    }

    try {
      setIsUploading(true);
      setFileName(file.name);

      // Upload to Supabase Storage
      const storagePath = await uploadZipToStorage(file);

      // Start ZIP import processing
      await startZipImport(storagePath, file.size);

      // Mark as complete
      setUploadComplete(true);
      setIsUploading(false);

      // Trigger callbacks
      onImportStarted?.();
      onImportCompleted?.();
    } catch (error: any) {
      console.error('ZIP import error:', error);
      setErrorMessage(error.message || 'Failed to import ZIP file');
      setIsUploading(false);
      setUploadComplete(false);
    } finally {
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const uploadZipToStorage = async (file: File): Promise<string> => {
    try {
      const supabase = createClient();

      // Get authenticated user
      const { data: { user }, error: authError } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error('Authentication required');
      }

      // Generate storage path: {userId}/imports/{uuid}.zip
      const fileId = crypto.randomUUID();
      const storagePath = `${user.id}/imports/${fileId}.zip`;

      // Upload to Supabase Storage
      console.log(`Uploading ZIP to Supabase Storage: ${storagePath}`);
      const { error: uploadError } = await supabase.storage
        .from('ragbox-docs')
        .upload(storagePath, file);

      if (uploadError) {
        throw new Error(`Storage upload failed: ${uploadError.message}`);
      }

      console.log(`ZIP uploaded to storage: ${storagePath}`);
      return storagePath;
    } catch (error: any) {
      console.error('Storage upload error:', error);
      throw error;
    }
  };

  const startZipImport = async (storagePath: string, fileSize: number) => {
    try {
      const response = await fetch('/api/import/zip/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          storage_path: storagePath,
          file_size: fileSize,
          // Send either projectId OR projectName (mutually exclusive)
          ...(selectedProjectId ? { projectId: selectedProjectId } : { projectName: selectedProjectName })
        }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(result.error || 'Failed to start ZIP import');
      }

      console.log('ZIP import started');
    } catch (error) {
      throw error;
    }
  };

  const clearUpload = () => {
    setUploadComplete(false);
    setFileName("");
    setErrorMessage(null);
  };

  return (
    <div className="w-full space-y-4">
      {/* File Input (hidden) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip"
        onChange={handleFileChange}
        className="hidden"
      />

      {/* ZIP Import Card */}
      <Card className={cn(
        "border-2 transition-[border-color,background-color] [transition-duration:var(--dur-2)]",
        uploadComplete
          ? "border-[var(--success)] bg-[var(--success-soft)]"
          : "border-[var(--card-edge)] hover:border-[var(--edge-2)] hover:bg-[var(--tile-hi)]"
      )}>
        <CardContent className="p-6">
          <div className="flex items-center gap-4">
            <div className={cn(
              "h-12 w-12 rounded-pill flex items-center justify-center",
              uploadComplete ? "bg-[var(--success-soft)] text-[var(--success-text)]" :
              isUploading ? "bg-[var(--row)] text-[var(--ink-3)]" :
              "bg-[var(--tile)] text-[var(--ink-2)]"
            )}>
              {uploadComplete ? (
                <Check className="h-6 w-6" strokeWidth={1.8} />
              ) : (
                <FileArchive className="h-6 w-6" strokeWidth={1.8} />
              )}
            </div>

            <div className="flex-1">
              <h3 className={cn(
                "t-h4 font-semibold mb-1 text-[var(--ink)]",
                uploadComplete && "text-[var(--success-text)]"
              )}>
                {uploadComplete
                  ? `Imported: ${fileName}`
                  : "Import literature collections from Mendeley, Citavi, EndNote, etc"
                }
              </h3>
              <p className={cn(
                "t-small",
                uploadComplete ? "text-[var(--success-text)]" : "text-[var(--ink-2)]"
              )}>
                {uploadComplete
                  ? "Documents are being processed in the background. Check your projects page to see imported documents."
                  : "Upload a ZIP file containing PDFs exported from your reference management software"
                }
              </p>
            </div>

            <div className="flex items-center gap-2">
              {uploadComplete && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={clearUpload}
                >
                  Import Another
                </Button>
              )}
              <Button
                onClick={handleFileSelect}
                disabled={isUploading || uploadComplete}
                className="min-w-[140px]"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Uploading...
                  </>
                ) : uploadComplete ? (
                  <>
                    <Check className="w-4 h-4 mr-2" />
                    Imported
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4 mr-2" />
                    Select ZIP File
                  </>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Error Message */}
      {errorMessage && (
        <Card className="border-2 border-[color:var(--danger)] bg-[var(--danger-soft)]">
          <CardContent className="p-4">
            <p className="t-small text-[var(--danger-text)]">
              <strong>Error:</strong> {errorMessage}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
