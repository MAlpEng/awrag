"use client";

import * as React from "react";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate, formatBytes } from "@/lib/utils";
import { Download, FileText, ExternalLink, CheckCircle2, Loader2, AlertCircle } from "lucide-react";

interface Document {
  id: string;
  filename: string;
  original_name: string;
  file_size: number;
  status: string;
  created_at: string;
  storage_path: string;
  project_id?: string;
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

interface DocumentDetailPanelProps {
  document: Document;
  onClose: () => void;
}

// Label mapping for common fields (optional - auto-generates if missing)
const FIELD_LABELS: Record<string, string> = {
  authors: 'Authors',
  year: 'Year',
  doi: 'DOI',
  journal: 'Journal',
  publicationTitle: 'Publication',
  conferenceName: 'Conference',
  proceedingsTitle: 'Proceedings',
  secondaryTitle: 'Book/Conference Title',
  publisher: 'Publisher',
  series: 'Series',
  abstract: 'Abstract',
  volume: 'Volume',
  issue: 'Issue',
  pages: 'Pages',
  edition: 'Edition',
  isbn: 'ISBN',
  issn: 'ISSN',
  callNumber: 'Call Number',
  place: 'Place',
  language: 'Language',
  archiveLocation: 'Archive',
  url: 'URL',
  date: 'Publication Date',
  accessDate: 'Access Date',
  rights: 'Rights',
  itemType: 'Type',
};

// Preferred display order for known fields
const DISPLAY_ORDER = [
  'authors', 'year', 'doi',
  'journal', 'publicationTitle', 'conferenceName', 'proceedingsTitle', 'secondaryTitle', 'publisher', 'series',
  'abstract',
  'volume', 'issue', 'pages', 'edition',
  'isbn', 'issn', 'callNumber',
  'place', 'language', 'archiveLocation',
  'url',
  'date', 'accessDate',
  'rights', 'itemType',
];

// Fields to skip (internal/technical fields)
const SKIP_FIELDS = new Set([
  'title', 'tags',  // Handled separately
  'zoteroKey', 'zoteroVersion', 'fileReference', 'fileUuid',
  'extra', 'shortTitle', 'dateAdded', 'dateModified', 'startPage', 'endPage'
]);

// Convert camelCase to Title Case
function toTitleCase(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')  // Add space before capitals
    .replace(/^./, str => str.toUpperCase())  // Capitalize first letter
    .trim();
}

export function DocumentDetailPanel({ document, onClose }: DocumentDetailPanelProps) {
  const [downloading, setDownloading] = useState(false);
  const [downloadingMarkdown, setDownloadingMarkdown] = useState(false);

  // Get document title with fallback logic
  const getDocumentTitle = () => {
    if (document.metadata?.normalized?.title) {
      return document.metadata.normalized.title;
    }
    return document.original_name || document.filename;
  };

  // Statusfarbe kommt aus --success/--warning/--danger (2.5), nie aus einer Tailwind-Skala
  const getStatusVariant = (status: string): "success" | "warning" | "destructive" | "secondary" => {
    if (status === 'processed') return 'success';
    if (status === 'processing') return 'warning';
    if (status === 'failed') return 'destructive';
    return 'secondary';
  };

  const renderStatus = (status: string) => (
    <Badge variant={getStatusVariant(status)} className="gap-1.5 py-1 t-caption font-medium">
      {status === 'processing' ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : status === 'failed' ? (
        <AlertCircle className="h-3.5 w-3.5" />
      ) : (
        <CheckCircle2 className="h-3.5 w-3.5" />
      )}
      {status}
    </Badge>
  );

  // Get metadata fields to display (truly dynamic - shows all fields)
  const getMetadataFields = () => {
    if (!document.metadata?.normalized) return [];

    const metadata = document.metadata.normalized;
    const fieldsToDisplay: { key: string; label: string; value: any }[] = [];
    const processedKeys = new Set<string>();

    // Helper to check if field has value
    const hasValue = (value: any) => {
      return value !== null &&
             value !== undefined &&
             value !== '' &&
             !(Array.isArray(value) && value.length === 0);
    };

    // Step 1: Show fields in preferred display order
    for (const key of DISPLAY_ORDER) {
      if (SKIP_FIELDS.has(key)) continue;

      const value = metadata[key];
      if (hasValue(value)) {
        const label = FIELD_LABELS[key] || toTitleCase(key);
        fieldsToDisplay.push({ key, label, value });
        processedKeys.add(key);
      }
    }

    // Step 2: Show remaining fields not in display order (auto-generate labels)
    for (const [key, value] of Object.entries(metadata)) {
      if (SKIP_FIELDS.has(key) || processedKeys.has(key)) continue;

      if (hasValue(value)) {
        const label = FIELD_LABELS[key] || toTitleCase(key);
        fieldsToDisplay.push({ key, label, value });
      }
    }

    return fieldsToDisplay;
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      window.location.href = `/api/documents/${document.id}/download`;
    } finally {
      setTimeout(() => setDownloading(false), 2000);
    }
  };

  const handleDownloadMarkdown = async () => {
    if (downloadingMarkdown) return;
    setDownloadingMarkdown(true);
    try {
      const resp = await fetch(`/api/documents/${document.id}/markdown`);
      const json = await resp.json();
      if (json.success && json.data?.markdown) {
        const blob = new Blob([json.data.markdown], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = globalThis.document.createElement('a');
        a.href = url;
        a.download = json.data.filename || 'document.md';
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      console.error('Markdown download failed:', err);
    } finally {
      setDownloadingMarkdown(false);
    }
  };

  const handleShowInLibrary = () => {
    if (document.project_id) {
      window.location.href = `/app/library?project=${document.project_id}&doc=${document.id}`;
    } else {
      window.location.href = `/app/library?doc=${document.id}`;
    }
  };

  return (
    <Sheet open={true} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-[35vw] sm:w-[90vw] min-w-[480px] max-w-none flex flex-col overflow-y-auto">
        <SheetHeader className="mb-6 border-b border-[var(--card-hair)] pb-4">
          <div className="flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <SheetTitle className="mb-2 break-words t-h4 font-semibold leading-[26px] text-[var(--ink)]">
                {getDocumentTitle()}
              </SheetTitle>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="t-caption">
                  {formatBytes(document.file_size)}
                </Badge>
                {renderStatus(document.status)}
              </div>
            </div>
          </div>
        </SheetHeader>

        <div className="space-y-6">
          {/* Summary Section */}
          <Card>
            <CardHeader>
              <CardTitle className="t-body">Document Summary</CardTitle>
            </CardHeader>
            <CardContent>
              {document.document_summary ? (
                <div className="max-h-[400px] overflow-y-auto whitespace-pre-wrap break-words t-small leading-[22px] text-[var(--ink-2)]">
                  {document.document_summary}
                </div>
              ) : (
                <p className="t-small text-[var(--ink-3)]">
                  No summary available.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Metadata Section */}
          {document.metadata?.normalized && (
            <Card>
              <CardHeader>
                <CardTitle className="t-body">Metadata</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {/* Dynamically render all non-empty metadata fields */}
                {getMetadataFields().map(({ key, label, value }) => (
                  <div key={key}>
                    <p className="mb-1 t-caption font-medium text-[var(--ink-3)]">{label}</p>
                    <div className="t-small text-[var(--ink)]">
                      {/* Handle special rendering cases */}
                      {key === 'authors' && Array.isArray(value) ? (
                        value.join(', ')
                      ) : key === 'doi' ? (
                        <a
                          href={`https://doi.org/${value}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all text-[var(--accent-text)] underline-offset-2 hover:underline"
                        >
                          {value}
                        </a>
                      ) : key === 'url' ? (
                        <a
                          href={value}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all text-[var(--accent-text)] underline-offset-2 hover:underline"
                        >
                          {value}
                        </a>
                      ) : key === 'abstract' ? (
                        <span className="whitespace-pre-wrap">{value}</span>
                      ) : (
                        value
                      )}
                    </div>
                  </div>
                ))}

                {/* Tags (special rendering with badges) */}
                {document.metadata.normalized.tags && document.metadata.normalized.tags.length > 0 && (
                  <div>
                    <p className="mb-2 t-caption font-medium text-[var(--ink-3)]">Tags</p>
                    <div className="flex flex-wrap gap-1">
                      {document.metadata.normalized.tags.map((tag, index) => (
                        <Badge key={index} variant="secondary" className="t-caption">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Upload Date (always shown) */}
                <div>
                  <p className="mb-1 t-caption font-medium text-[var(--ink-3)]">Upload Date</p>
                  <p className="t-small text-[var(--ink)]">{formatDate(document.created_at)}</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Action Buttons */}
        <div className="sticky bottom-0 mt-4 flex flex-col gap-2 border-t border-[var(--card-hair)] bg-[var(--drawer-solid)] pb-2 pt-4 [backdrop-filter:var(--blur-s)]">
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={handleDownload}
            disabled={downloading}
          >
            <Download className="w-4 h-4" />
            {downloading ? 'Downloading...' : 'Download Original'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={handleDownloadMarkdown}
            disabled={downloadingMarkdown}
          >
            <FileText className="w-4 h-4" />
            {downloadingMarkdown ? 'Downloading...' : 'Download as Markdown'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2"
            onClick={handleShowInLibrary}
          >
            <ExternalLink className="w-4 h-4" />
            Show in Library
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
