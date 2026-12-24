"use client";

import * as React from "react";
import { createClient } from '@/lib/supabase/client';

const supabase = createClient();
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatBytes } from "@/lib/utils";
import { FileText, CheckCircle2, Loader2, AlertCircle } from "lucide-react";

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
  markdown_path?: string | null;
}

interface DocumentDetailPermanentPanelProps {
  document: Document | null;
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

export function DocumentDetailPermanentPanel({ document }: DocumentDetailPermanentPanelProps) {

  const [activeTab, setActiveTab] = React.useState<'metadata' | 'markdown'>('metadata');
  const [markdownContent, setMarkdownContent] = React.useState<string | null>(null);
  const [markdownLoading, setMarkdownLoading] = React.useState(false);

  React.useEffect(() => {
    if (activeTab !== 'markdown' || !document?.markdown_path) return;
    setMarkdownLoading(true);
    supabase.storage
      .from('ragbox-docs')
      .download(document.markdown_path)
      .then(({ data, error }) => {
        if (error || !data) { setMarkdownLoading(false); return; }
        data.text().then(text => {
          setMarkdownContent(text);
          setMarkdownLoading(false);
        });
      });
  }, [activeTab, document?.markdown_path]);

  // Empty state when no document selected
  if (!document) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center space-y-3">
          <FileText className="mx-auto h-16 w-16 text-[var(--ink-3)] opacity-40" />
          <p className="t-small text-[var(--ink-2)]">Select a document to view details.</p>
        </div>
      </div>
    );
  }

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

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 border-b border-[var(--card-hair)] p-3">
        <button
          onClick={() => setActiveTab('metadata')}
          className={`rounded-control px-3 py-1.5 t-caption font-medium transition-[background-color,color,box-shadow] [transition-duration:var(--dur-1)] ${
            activeTab === 'metadata'
              ? 'bg-[var(--tile-hi)] text-[var(--ink)] shadow-[inset_0_-2px_0_var(--accent-text)]'
              : 'text-[var(--ink-3)] hover:bg-[var(--row)] hover:text-[var(--ink)]'
          }`}
        >
          Metadata
        </button>
        <button
          onClick={() => setActiveTab('markdown')}
          className={`rounded-control px-3 py-1.5 t-caption font-medium transition-[background-color,color,box-shadow] [transition-duration:var(--dur-1)] ${
            activeTab === 'markdown'
              ? 'bg-[var(--tile-hi)] text-[var(--ink)] shadow-[inset_0_-2px_0_var(--accent-text)]'
              : 'text-[var(--ink-3)] hover:bg-[var(--row)] hover:text-[var(--ink)]'
          }`}
        >
          Markdown
        </button>
      </div>

      {activeTab === 'metadata' && (
        <>
          <CardHeader className="sticky top-0 z-10 border-b border-[var(--card-hair)] bg-[var(--card)] pb-4">
            <CardTitle className="t-h4 font-semibold leading-tight line-clamp-2">
              {getDocumentTitle()}
            </CardTitle>
            <div className="flex gap-2 mt-3">
              <Badge variant="outline" className="t-caption">
                {formatBytes(document.file_size)}
              </Badge>
              {renderStatus(document.status)}
            </div>
          </CardHeader>

          <CardContent className="space-y-6 py-6">
            {/* Summary Section */}
            {document.document_summary && (
              <div className="space-y-3">
                <h4 className="t-small font-semibold">Summary</h4>
                <p className="whitespace-pre-wrap t-small leading-[22px] text-[var(--ink-2)]">
                  {document.document_summary}
                </p>
              </div>
            )}

            {/* Metadata Section */}
            {document.metadata?.normalized && (
              <div className="space-y-4">
                <h4 className="t-small font-semibold">Document Information</h4>
                <dl className="space-y-3">
                  {/* Dynamically render all non-empty metadata fields */}
                  {getMetadataFields().map(({ key, label, value }) => (
                    <div key={key}>
                      <p className="t-caption font-medium text-[var(--ink-3)] mb-1">{label}</p>
                      <div className="t-small">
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
                          <span className="whitespace-pre-wrap leading-relaxed">{value}</span>
                        ) : (
                          value
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Tags (special rendering with badges) */}
                  {document.metadata.normalized.tags && document.metadata.normalized.tags.length > 0 && (
                    <div>
                      <p className="t-caption font-medium text-[var(--ink-3)] mb-2">Tags</p>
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
                    <p className="t-caption font-medium text-[var(--ink-3)] mb-1">Upload Date</p>
                    <p className="t-small">{formatDate(document.created_at)}</p>
                  </div>
                </dl>
              </div>
            )}
          </CardContent>
        </>
      )}

      {activeTab === 'markdown' && (
        <>
          <CardHeader className="sticky top-0 z-10 border-b border-[var(--card-hair)] bg-[var(--card)] pb-4">
            <CardTitle className="t-h4 font-semibold leading-tight line-clamp-2">
              {getDocumentTitle()}
            </CardTitle>
            <div className="flex gap-2 mt-3">
              <Badge variant="outline" className="t-caption">
                {formatBytes(document.file_size)}
              </Badge>
              {renderStatus(document.status)}
            </div>
          </CardHeader>

          <CardContent className="space-y-6 py-6">
            {/* Markdown Content Section */}
            {!document.markdown_path ? (
              <p className="t-small text-[var(--ink-3)]">
                No markdown available for this document.
              </p>
            ) : markdownLoading ? (
              <p className="t-small text-[var(--ink-3)]">Loading…</p>
            ) : (
              <pre className="whitespace-pre-wrap font-mono t-small leading-relaxed text-[var(--ink)]">
                {markdownContent}
              </pre>
            )}            
          </CardContent>
        </>
      )}
    </>
  );
}
