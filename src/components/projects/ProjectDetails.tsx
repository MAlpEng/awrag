"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Download,
  FileText,
  FolderOpen,
  Package,
  RefreshCw,
  CheckSquare,
  Square,
  Trash2,
  CheckCircle2
} from "lucide-react";
import { formatDate, formatBytes, cn } from "@/lib/utils";
import { DocumentDetailPermanentPanel } from "./DocumentDetailPermanentPanel";

interface Document {
  id: string;
  filename: string;
  original_name: string;
  file_size: number;
  status: string;
  created_at: string;
  storage_path: string;
  document_summary?: string | null;
  metadata?: {
    source: string;
    normalized: {
      title: string;
      authors?: string[];
      year?: number;
      doi?: string | null;
      journal?: string | null;
      tags?: string[];
      // Extended fields
      itemType?: string | null;
      abstract?: string | null;
      publicationTitle?: string | null;
      conferenceName?: string | null;
      proceedingsTitle?: string | null;
      publisher?: string | null;
      series?: string | null;
      edition?: string | null;
      volume?: string | null;
      issue?: string | null;
      pages?: string | null;
      startPage?: string | null;
      endPage?: string | null;
      place?: string | null;
      date?: string | null;
      accessDate?: string | null;
      isbn?: string | null;
      issn?: string | null;
      callNumber?: string | null;
      url?: string | null;
      archiveLocation?: string | null;
      language?: string | null;
      rights?: string | null;
      zoteroKey?: string | null;
      zoteroVersion?: number | null;
      extra?: string | null;
      shortTitle?: string | null;
      fileReference?: string | null;
      fileUuid?: string | null;
      secondaryTitle?: string | null;
      dateAdded?: string | null;
      dateModified?: string | null;
      [key: string]: any;
    };
  } | null;
}

interface Project {
  id: string;
  name: string;
  description?: string;
  document_count?: number;
  total_size?: number;
}

interface ProjectDetailsProps {
  project: Project;
  onBack: () => void;
  selectedDocumentId?: string;
}

export function ProjectDetails({ project, onBack, selectedDocumentId }: ProjectDetailsProps) {
  const [documents, setDocuments] = React.useState<Document[]>([]);
  const [selectedDocs, setSelectedDocs] = React.useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [downloadingDoc, setDownloadingDoc] = React.useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = React.useState(false);
  const [deletingDoc, setDeletingDoc] = React.useState<string | null>(null);
  const [deletingSelected, setDeletingSelected] = React.useState(false);
  const [selectedDocument, setSelectedDocument] = React.useState<Document | null>(null);

  // Fetch documents for the project
  const fetchDocuments = React.useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);

      const response = await fetch(`/api/projects/${project.id}/documents`);
      const result = await response.json();

      if (result.success) {
        setDocuments(result.data.documents || []);
      } else {
        setError(result.error || 'Failed to load documents');
      }
    } catch (err) {
      setError('Network error. Please try again.');
      console.error('Failed to fetch documents:', err);
    } finally {
      setIsLoading(false);
    }
  }, [project.id]);

  React.useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Auto-select document from prop or fall back to first document
  React.useEffect(() => {
    if (documents.length > 0 && !selectedDocument) {
      const matched = selectedDocumentId
        ? documents.find(d => d.id === selectedDocumentId)
        : documents[0];
      if (matched) {
        setSelectedDocument(matched);
      }
    }
  }, [documents, selectedDocument, selectedDocumentId]);

  // Toggle individual document selection
  const toggleDocSelection = (docId: string) => {
    const newSelected = new Set(selectedDocs);
    if (newSelected.has(docId)) {
      newSelected.delete(docId);
    } else {
      newSelected.add(docId);
    }
    setSelectedDocs(newSelected);
  };

  // Toggle all documents selection
  const toggleSelectAll = () => {
    if (selectedDocs.size === documents.length) {
      setSelectedDocs(new Set());
    } else {
      setSelectedDocs(new Set(documents.map(d => d.id)));
    }
  };

  // Download single document
  const downloadDocument = async (doc: Document) => {
    try {
      setDownloadingDoc(doc.id);

      const response = await fetch(`/api/documents/${doc.id}/download`);
      if (!response.ok) {
        throw new Error('Download failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.original_name;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download error:', error);
      alert('Failed to download file. Please try again.');
    } finally {
      setDownloadingDoc(null);
    }
  };

  // Download selected documents as ZIP
  const downloadSelected = async () => {
    if (selectedDocs.size === 0) return;

    try {
      setDownloadingAll(true);

      const response = await fetch(`/api/projects/${project.id}/download-zip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentIds: Array.from(selectedDocs) })
      });

      if (!response.ok) {
        throw new Error('Download failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name}-selected.zip`;
      a.click();
      window.URL.revokeObjectURL(url);

      // Clear selection after download
      setSelectedDocs(new Set());
    } catch (error) {
      console.error('Download error:', error);
      alert('Failed to download files. Please try again.');
    } finally {
      setDownloadingAll(false);
    }
  };

  // Download all documents as ZIP
  const downloadAll = async () => {
    try {
      setDownloadingAll(true);

      const response = await fetch(`/api/projects/${project.id}/download-zip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}) // Empty body means download all
      });

      if (!response.ok) {
        throw new Error('Download failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${project.name}.zip`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Download error:', error);
      alert('Failed to download project. Please try again.');
    } finally {
      setDownloadingAll(false);
    }
  };

  // Delete single document
  const deleteDocument = async (doc: Document) => {
    if (!confirm(`Delete "${doc.original_name}"? This cannot be undone.`)) {
      return;
    }

    try {
      setDeletingDoc(doc.id);

      const response = await fetch(`/api/documents/${doc.id}`, {
        method: 'DELETE'
      });

      if (!response.ok) {
        throw new Error('Delete failed');
      }

      // If deleted document was selected, select next document
      if (selectedDocument?.id === doc.id) {
        const currentIndex = documents.findIndex(d => d.id === doc.id);
        const nextDoc = documents[currentIndex + 1] || documents[currentIndex - 1];
        setSelectedDocument(nextDoc || null);
      }

      // Refresh document list
      await fetchDocuments();
    } catch (error) {
      console.error('Delete error:', error);
      alert('Failed to delete file. Please try again.');
    } finally {
      setDeletingDoc(null);
    }
  };

  // Delete selected documents
  const deleteSelected = async () => {
    if (selectedDocs.size === 0) return;

    if (!confirm(`Delete ${selectedDocs.size} document(s)? This cannot be undone.`)) {
      return;
    }

    try {
      setDeletingSelected(true);

      // Delete each selected document
      await Promise.all(
        Array.from(selectedDocs).map(docId =>
          fetch(`/api/documents/${docId}`, { method: 'DELETE' })
        )
      );

      // If current document was deleted, clear selection
      if (selectedDocument && selectedDocs.has(selectedDocument.id)) {
        setSelectedDocument(null);
      }

      // Clear selection and refresh
      setSelectedDocs(new Set());
      await fetchDocuments();
    } catch (error) {
      console.error('Batch delete error:', error);
      alert('Failed to delete some files. Please try again.');
    } finally {
      setDeletingSelected(false);
    }
  };

  const allSelected = documents.length > 0 && selectedDocs.size === documents.length;
  const someSelected = selectedDocs.size > 0 && selectedDocs.size < documents.length;

  return (
    <div className="flex flex-col min-h-[calc(100vh-8rem)]">
      {/* Header Section */}
      <div className="space-y-4 mb-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={onBack}
            className="hover:bg-[var(--row)]"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex-1">
            <h2 className="flex items-center gap-3 t-h3 font-bold tracking-tight">
              <FolderOpen className="h-7 w-7 text-[var(--ink-2)]" strokeWidth={1.8} />
              {project.name}
            </h2>
            {project.description && (
              <p className="mt-1 text-[var(--ink-2)]">{project.description}</p>
            )}
          </div>
        </div>

        {/* Action Bar */}
        <Card>
          <CardContent className="py-4">
            <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
              <div className="flex items-center gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={toggleSelectAll}
                  disabled={documents.length === 0}
                >
                  {allSelected ? (
                    <>
                      <CheckSquare className="w-4 h-4 mr-2" />
                      Deselect All
                    </>
                  ) : (
                    <>
                      <Square className="w-4 h-4 mr-2" />
                      Select All
                    </>
                  )}
                </Button>

                {selectedDocs.size > 0 && (
                  <Badge variant="secondary">
                    {selectedDocs.size} selected
                  </Badge>
                )}
              </div>

              <div className="flex gap-2">
                {selectedDocs.size > 0 && (
                  <Button
                    variant="destructive"
                    onClick={deleteSelected}
                    disabled={deletingSelected}
                  >
                    {deletingSelected ? (
                      <>
                        <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                        Deleting...
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-4 h-4 mr-2" />
                        Delete Selected ({selectedDocs.size})
                      </>
                    )}
                  </Button>
                )}

                <Button
                  onClick={downloadSelected}
                  disabled={selectedDocs.size === 0 || downloadingAll}
                >
                  {downloadingAll && selectedDocs.size > 0 ? (
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 mr-2" />
                  )}
                  Download Selected ({selectedDocs.size})
                </Button>

                <Button
                  onClick={downloadAll}
                  variant="outline"
                  disabled={documents.length === 0 || downloadingAll}
                >
                  {downloadingAll && selectedDocs.size === 0 ? (
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Package className="w-4 h-4 mr-2" />
                  )}
                  Download All as ZIP
                </Button>

                <Button
                  variant="outline"
                  onClick={fetchDocuments}
                  disabled={isLoading}
                >
                  <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Error State */}
      {error && (
        <Card className="border-[color:var(--danger)] bg-[var(--danger-soft)]">
          <CardContent className="py-6 text-center">
            <p className="text-[var(--danger-text)]">{error}</p>
          </CardContent>
        </Card>
      )}

      {/* Loading State */}
      {isLoading && !error && (
        <Card>
          <CardContent className="py-12 text-center">
            <RefreshCw className="mx-auto mb-4 h-8 w-8 animate-spin text-[var(--ink-3)]" />
            <p className="text-[var(--ink-2)]">Loading documents...</p>
          </CardContent>
        </Card>
      )}

      {/* Responsive container for split layout */}
      {!isLoading && !error && documents.length > 0 && (
        <div className="grid lg:grid-cols-2 mb-8">
          {/* Document List - 55% on desktop, full width on mobile */}
          <div className="lg:mr-8 lg:max-h-[calc(100vh-12rem)]">
            <Card className="lg:h-full lg:flex lg:flex-col">
          <CardHeader className="pb-3 lg:shrink-0">
            <CardTitle className="t-h4">Documents ({documents.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0 lg:flex-1 lg:overflow-y-auto">
            <div className="space-y-1 p-2">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className={cn(
                    "flex min-h-14 items-center gap-3 rounded-control p-3 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)]",
                    "hover:bg-[var(--row)]",
                    selectedDocument?.id === doc.id && "bg-[var(--tile)] shadow-[inset_0_0_0_1px_var(--card-hair)]"
                  )}
                >
                  <Checkbox
                    checked={selectedDocs.has(doc.id)}
                    onCheckedChange={() => toggleDocSelection(doc.id)}
                    className="flex-shrink-0"
                  />

                  <FileText className="h-5 w-5 flex-shrink-0 text-[var(--ink-3)]" strokeWidth={1.8} />

                  <div
                    className="min-w-0 flex-1 cursor-pointer"
                    onClick={() => setSelectedDocument(doc)}
                  >
                    {/* Always show title (from metadata or filename) + filename */}
                    <p className="truncate font-medium text-[var(--ink)]">
                      {doc.metadata?.normalized?.title || doc.original_name.replace(/\.[^/.]+$/, '')}
                    </p>
                    <p className="mt-0.5 truncate t-caption text-[var(--ink-3)]">{doc.original_name}</p>

                    <div className="mt-1 flex items-center gap-3 t-caption text-[var(--ink-3)]">
                      <span>{formatBytes(doc.file_size)}</span>
                      <span>•</span>
                      <span>{formatDate(doc.created_at)}</span>
                      {doc.status === 'completed' && (
                        <>
                          <span>•</span>
                          <Badge variant="success" className="gap-1 t-caption font-medium">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Ready
                          </Badge>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => downloadDocument(doc)}
                      disabled={downloadingDoc === doc.id}
                    >
                      {downloadingDoc === doc.id ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteDocument(doc)}
                      disabled={deletingDoc === doc.id}
                      className="text-[var(--danger-text)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
                    >
                      {deletingDoc === doc.id ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
          </div>

          {/* Permanent Panel - Desktop only (≥1024px) */}
          <div className="hidden lg:block lg:max-h-[calc(100vh-12rem)]">
            <Card className="h-full overflow-y-auto">
              <DocumentDetailPermanentPanel document={selectedDocument} />
            </Card>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && documents.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
              <FileText className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <h3 className="mb-2 t-h4 font-semibold">No documents yet.</h3>
            <p className="mx-auto mb-4 max-w-sm text-[var(--ink-2)]">
              Upload a PDF or connect Zotero.
            </p>
            <Button asChild variant="outline">
              <Link href="/app/upload">Upload Documents</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Sticky Statistics Footer */}
      {!isLoading && !error && documents.length > 0 && (
        <div className="sticky bottom-0 z-20 mt-4 grid grid-cols-2 gap-4 border-t border-[var(--edge)] bg-[var(--glass-2)] pb-3 pt-4 [backdrop-filter:var(--blur-l)] md:grid-cols-4">
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--ink)]">
              {documents.length}
            </div>
            <div className="t-small text-[var(--ink-3)]">Total Files</div>
          </div>
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--ink)]">
              {formatBytes(documents.reduce((sum, d) => sum + d.file_size, 0))}
            </div>
            <div className="t-small text-[var(--ink-3)]">Total Size</div>
          </div>
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--success-text)]">
              {documents.filter(d => d.status === 'completed').length}
            </div>
            <div className="t-small text-[var(--ink-3)]">Processed</div>
          </div>
          <div className="text-center">
            <div className="t-h3 font-bold text-[var(--ink)]">
              {selectedDocs.size}
            </div>
            <div className="t-small text-[var(--ink-3)]">Selected</div>
          </div>
        </div>
      )}
    </div>
  );
}