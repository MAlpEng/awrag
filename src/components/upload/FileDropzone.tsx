"use client";

import * as React from "react";
import { useDropzone } from "react-dropzone";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Upload, 
  File, 
  FileText, 
  FileImage,
  X,
  Check,
  AlertCircle
} from "lucide-react";
import { cn, formatBytes, validateFileUpload } from "@/lib/utils";
import type { UploadProgress } from "@/types";

interface FileDropzoneProps {
  onFilesSelected?: (files: File[]) => void;
  onUploadFiles?: (files: File[], projectInfo?: { projectId: string | null, projectName: string }) => void;
  maxFiles?: number;
  maxFileSize?: number;
  acceptedFileTypes?: string[];
  disabled?: boolean;
  selectedProjectId?: string | null;
  selectedProjectName?: string;
}

const getFileIcon = (fileType: string) => {
  if (fileType.includes('image')) return FileImage;
  if (fileType.includes('text') || fileType.includes('pdf')) return FileText;
  return File;
};

const getFileTypeColor = (_fileName: string) => {
  // Dateityp traegt keine eigene Farbe mehr (2.5): Bedeutung haben nur
  // Statusanzeigen, der Akzent bleibt CTA und Auswahl.
  return 'bg-[var(--tile)] text-[var(--ink-2)] border-[var(--card-hair)]';
};

export function FileDropzone({ 
  onFilesSelected,
  onUploadFiles,
  maxFiles = 100,
  maxFileSize = 50 * 1024 * 1024, // 50MB
  acceptedFileTypes = ['pdf', 'doc', 'docx', 'txt', 'md', 'csv', 'xlsx', 'xls'],
  disabled = false,
  selectedProjectId,
  selectedProjectName
}: FileDropzoneProps) {
  const [selectedFiles, setSelectedFiles] = React.useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = React.useState<UploadProgress[]>([]);
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadComplete, setUploadComplete] = React.useState(false);

  // Check if all files are completed
  const allFilesCompleted = uploadProgress.length > 0 && uploadProgress.every(p => p.status === 'completed');

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    isDragReject,
    fileRejections
  } = useDropzone({
    onDrop: (acceptedFiles: File[]) => {
      const validFiles = acceptedFiles.filter(file => {
        const validation = validateFileUpload(file);
        return validation.isValid;
      });

      if (validFiles.length > 0) {
        setSelectedFiles(prev => [...prev, ...validFiles].slice(0, maxFiles));
        onFilesSelected?.(validFiles);
      }
    },
    accept: {
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
      'text/markdown': ['.md'],
      'text/csv': ['.csv'],
      'application/vnd.ms-excel': ['.xls'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
    },
    maxFiles,
    maxSize: maxFileSize,
    disabled
  });

  const removeFile = (fileToRemove: File) => {
    setSelectedFiles(prev => prev.filter(file => file !== fileToRemove));
    setUploadProgress(prev => prev.filter(p => p.file !== fileToRemove));
  };

  const clearAll = () => {
    setSelectedFiles([]);
    setUploadProgress([]);
    setUploadComplete(false);
  };

  const handleUploadFiles = async () => {
    if (selectedFiles.length === 0) return;
    
    setIsUploading(true);
    
    // Initialize progress for all files
    const newProgress = selectedFiles.map(file => ({
      file,
      progress: 0,
      status: 'waiting' as const,
    }));
    setUploadProgress(newProgress);
    
    // Process each file with real API call
    for (let index = 0; index < selectedFiles.length; index++) {
      const file = selectedFiles[index];
      
      // Small delay for staggered processing (reduced for better performance)
      if (index > 0) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      
      // Update status to uploading
      setUploadProgress(prev => 
        prev.map(p => 
          p.file === file ? { ...p, status: 'uploading', progress: 10 } : p
        )
      );

      try {
        // Initialize Supabase client for direct storage upload
        const supabase = createClient();

        // Get authenticated user
        const { data: { user }, error: authError } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error('Authentication required');
        }

        // Start with 10% progress to show upload started
        setUploadProgress(prev =>
          prev.map(p =>
            p.file === file ? { ...p, progress: 10 } : p
          )
        );

        // Generate storage path with user isolation
        const projectSlug = selectedProjectName ?
          selectedProjectName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') :
          'default-project';

        const fileId = crypto.randomUUID();
        const fileExtension = file.name.split('.').pop()?.toLowerCase() || 'pdf';
        const storagePath = `${user.id}/${projectSlug}/${fileId}.${fileExtension}`;

        // Upload file directly to Supabase Storage (bypasses Next.js body size limit)
        console.log('Uploading file to Supabase Storage:', storagePath);
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('ragbox-docs')
          .upload(storagePath, file, {
            contentType: file.type,
            upsert: false
          });

        if (uploadError) {
          console.error('Storage upload error:', uploadError);
          throw new Error(`Storage upload failed: ${uploadError.message}`);
        }

        console.log('File uploaded to storage:', uploadData.path);

        // Update progress to 50% after storage upload
        setUploadProgress(prev =>
          prev.map(p =>
            p.file === file ? { ...p, progress: 50 } : p
          )
        );

        // Call API to START upload processing (returns immediately with uploadId)
        // Changed from /api/upload to /api/upload/start for async processing
        const response = await fetch('/api/upload/start', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            storage_path: uploadData.path,
            file_size: file.size,
            original_name: file.name,
            projectId: selectedProjectId,
            projectName: selectedProjectName
          }),
        });

        const result = await response.json();

        if (!result.success) {
          // Handle immediate errors (auth, validation, document limit, etc.)
          setUploadProgress(prev =>
            prev.map(p =>
              p.file === file ? { ...p, status: 'error', progress: 0 } : p
            )
          );
          return;
        }

        // Got uploadId - processing will continue in background
        const { uploadId, documentId } = result.data;

        // Mark as completed - storage upload finished
        setUploadProgress(prev =>
          prev.map(p =>
            p.file === file ? { ...p, status: 'completed', progress: 100, document_id: documentId } : p
          )
        );

      } catch (uploadError) {
        console.error('Upload error:', uploadError);

        // Update to error status
        setUploadProgress(prev =>
          prev.map(p =>
            p.file === file ? { ...p, status: 'error', progress: 0 } : p
          )
        );
      }
    }
    
    setIsUploading(false);
    setUploadComplete(true);
    
    // Trigger callback if provided
    onUploadFiles?.(selectedFiles, { projectId: selectedProjectId ?? null, projectName: selectedProjectName || '' });
    
    // Don't remove completed files - keep them in uploaded state
    // setTimeout(() => {
    //   setSelectedFiles(prev => prev.filter(file => {
    //     const progress = uploadProgress.find(p => p.file === file);
    //     return progress?.status !== 'completed';
    //   }));
    // }, 2000);
  };

  return (
    <div className="w-full space-y-6">
      {/* Dropzone */}
      <Card className={cn(
        "min-h-[168px] border-2 border-dashed bg-[var(--tile)] transition-[border-color,background-color,box-shadow] [transition-duration:var(--dur-2)]",
        isDragActive && !isDragReject && "border-[var(--accent-line)] bg-[var(--accent-soft)] [box-shadow:0_0_0_3px_var(--accent-soft)]",
        isDragReject && "border-[color:var(--danger)] bg-[var(--danger-soft)]",
        disabled && "cursor-not-allowed border-[var(--edge)] bg-[var(--row)] text-[var(--ink-3)]",
        !isDragActive && !disabled && "hover:border-[var(--edge-2)] hover:bg-[var(--tile-hi)]"
      )}>
        <CardContent className="p-12">
          <div
            {...getRootProps({
              onDrop: (event) => event.preventDefault()
            })}
            className={cn(
              "flex flex-col items-center justify-center text-center space-y-6 cursor-pointer",
              disabled && "cursor-not-allowed"
            )}
          >
            <input {...getInputProps()} />
            
            <div className={cn(
              "h-16 w-16 rounded-pill flex items-center justify-center transition-colors [transition-duration:var(--dur-2)]",
              isDragActive && !isDragReject
                ? "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                : "bg-[var(--tile-hi)] text-[var(--ink-2)]"
            )}>
              <Upload className="w-8 h-8" strokeWidth={1.8} />
            </div>

            <div className="space-y-2">
              <h3 className="t-h4 font-semibold">
                {isDragActive 
                  ? isDragReject 
                    ? "Some files are not supported" 
                    : "Drop your files here"
                  : "Upload your documents"
                }
              </h3>
              <p className="max-w-sm text-[var(--ink-2)]">
                Drag and drop your files here, or click to browse.
                Supports PDF, Word, Excel, CSV, and text files up to {formatBytes(maxFileSize)}.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 justify-center">
              {acceptedFileTypes.map(type => (
                <Badge key={type} variant="outline" className="uppercase">
                  {type}
                </Badge>
              ))}
            </div>

            <Button 
              type="button" 
              variant="outline" 
              className="mt-4"
              disabled={disabled || isUploading}
            >
              {selectedFiles.length > 0 ? 'Add More Files' : 'Browse Files'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Error Messages */}
      {fileRejections.length > 0 && (
        <Card className="border-[color:var(--danger)] bg-[var(--danger-soft)]">
          <CardContent className="p-4">
            <div className="mb-2 flex items-center gap-2 text-[var(--danger-text)]">
              <AlertCircle className="h-4 w-4" />
              <span className="font-medium">Some files were rejected:</span>
            </div>
            <ul className="space-y-1 t-small">
              {fileRejections.map(({ file, errors }) => (
                <li key={file.name} className="text-[var(--danger-text)]">
                  <strong>{file.name}:</strong> {errors.map(e => e.message).join(', ')}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Selected Files */}
      {selectedFiles.length > 0 && (
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-semibold">
                {uploadComplete 
                  ? `Uploaded Files (${selectedFiles.length})`
                  : isUploading 
                    ? `Uploading Files (${selectedFiles.length})` 
                    : `Selected Files (${selectedFiles.length})`
                }
              </h4>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={clearAll} disabled={isUploading}>
                  {uploadComplete ? "Start Over" : "Clear All"}
                </Button>
                <Button 
                  onClick={handleUploadFiles}
                  disabled={isUploading || selectedFiles.length === 0 || uploadComplete}
                  className="relative"
                >
                  {isUploading ? (
                    <div className="absolute inset-0 flex items-center justify-center rounded-pill bg-[var(--accent-solid)]">
                      <div className="flex items-center">
                        <div className="mr-2 h-5 w-5 animate-spin rounded-pill border-2 border-[var(--on-accent)] border-t-transparent" />
                        <span className="text-[var(--on-accent)]">Uploading</span>
                      </div>
                    </div>
                  ) : null}
                  
                  <span className={cn(isUploading && "invisible")}>
                    {uploadComplete 
                      ? "Uploaded" 
                      : `Upload ${selectedFiles.length} File${selectedFiles.length > 1 ? 's' : ''}`
                    }
                  </span>
                </Button>
              </div>
            </div>
            
            <div className="space-y-3">
              {selectedFiles.map((file, index) => {
                const progress = uploadProgress.find(p => p.file === file);
                const FileIcon = getFileIcon(file.type);
                
                return (
                  <div
                    key={`${file.name}-${index}`}
                    className="flex animate-slide-up items-center gap-3 rounded-control border border-[var(--card-hair)] bg-[var(--tile)] p-3"
                    style={{ animationDelay: `${index * 0.1}s` }}
                  >
                    <div className={cn(
                      "flex h-10 w-10 items-center justify-center rounded-control border",
                      getFileTypeColor(file.name)
                    )}>
                      <FileIcon className="h-5 w-5" strokeWidth={1.8} />
                    </div>
                    
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <p className="truncate font-medium text-[var(--ink)]">{file.name}</p>
                        <div className="flex items-center gap-2">
                          <span className="t-small text-[var(--ink-3)]">
                            {formatBytes(file.size)}
                          </span>
                          {progress?.status === 'completed' && (
                            <Check className="h-4 w-4 text-[var(--success-text)]" />
                          )}
                          {progress?.status === 'error' && (
                            <AlertCircle className="h-4 w-4 text-[var(--danger-text)]" />
                          )}
                          {progress?.status === 'waiting' && (
                            <div className="flex h-4 w-4 items-center justify-center rounded-pill bg-[var(--row-edge)]">
                              <div className="h-2 w-2 rounded-pill bg-[var(--ink-3)]" />
                            </div>
                          )}
                          {!uploadComplete && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="w-6 h-6"
                              onClick={() => removeFile(file)}
                              disabled={isUploading}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                      
                      {progress && progress.status !== 'waiting' && (
                        <div className="mt-2">
                          <div className="flex items-center gap-2 t-caption">
                            {progress.status === 'uploading' && (
                              <>
                                <div className="h-3 w-3 animate-spin rounded-pill border border-[var(--accent-line)] border-t-transparent" />
                                <span className="font-medium text-[var(--warning-text)]">
                                  Uploading Document
                                </span>
                              </>
                            )}
                            {progress.status === 'completed' && (
                              <span className="font-medium text-[var(--success-text)]">
                                Document uploaded
                              </span>
                            )}
                            {progress.status === 'error' && (
                              <span className="font-medium text-[var(--danger-text)]">
                                Error occurred
                              </span>
                            )}
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-pill bg-[var(--row-edge)]">
                            <div
                              className="h-full rounded-pill bg-[var(--accent-solid)] transition-[width] [transition-duration:var(--dur-3)]"
                              style={{ width: `${progress.progress}%` }}
                            />
                          </div>
                        </div>
                      )}
                      
                      {!progress && (
                        <div className="mt-2">
                          <div className="flex items-center gap-1 t-caption text-[var(--ink-3)]">
                            <div className="h-2 w-2 rounded-pill bg-[var(--ink-3)]" />
                            Ready to upload
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}