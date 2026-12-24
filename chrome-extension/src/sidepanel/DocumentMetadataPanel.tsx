import React from 'react';
import browser from 'webextension-polyfill';
import { X, Download, FileText, ExternalLink } from 'lucide-react';
import type { RAGBoxSearchResult, MessageResponse } from '../types';
import './sidepanel.css';

interface DocumentMetadataPanelProps {
  document: RAGBoxSearchResult;
  onClose: () => void;
}

const getDocTitle = (doc: RAGBoxSearchResult): string => {
  if (doc.metadata?.normalized?.title) {
    return doc.metadata.normalized.title;
  }
  return doc.document_name || doc.filename || 'Unknown Document';
};

const formatBytes = (bytes: number | undefined): string => {
  if (!bytes) return 'Unknown size';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (dateString: string | undefined): string => {
  if (!dateString) return 'Unknown date';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
};

function triggerDownload(base64: string, filename: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes]);
  const url = URL.createObjectURL(blob);
  const a = globalThis.document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const DocumentMetadataPanel: React.FC<DocumentMetadataPanelProps> = ({ document: doc, onClose }) => {
  const [isClosing, setIsClosing] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [downloadingMarkdown, setDownloadingMarkdown] = React.useState(false);

  const handleClose = () => {
    setIsClosing(true);
    setTimeout(() => {
      onClose();
    }, 300);
  };

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      const response: MessageResponse = await browser.runtime.sendMessage({
        type: 'DOWNLOAD_DOCUMENT',
        documentId: doc.document_id
      });
      if (response.success && response.downloadData) {
        triggerDownload(response.downloadData, doc.filename || doc.document_name || 'document');
      } else {
        console.error('[awRAG Extension] Download failed:', response.error);
      }
    } catch (err) {
      console.error('[awRAG Extension] Download failed:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadMarkdown = async () => {
    if (downloadingMarkdown) return;
    setDownloadingMarkdown(true);
    try {
      const response: MessageResponse = await browser.runtime.sendMessage({
        type: 'GET_DOCUMENT_MARKDOWN',
        documentId: doc.document_id
      });
      if (response.success && response.markdown) {
        const blob = new Blob([response.markdown], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = globalThis.document.createElement('a');
        a.href = url;
        a.download = response.filename || 'document.md';
        a.click();
        URL.revokeObjectURL(url);
      } else {
        console.error('[awRAG Extension] Markdown download failed:', response.error);
      }
    } catch (err) {
      console.error('[awRAG Extension] Markdown download failed:', err);
    } finally {
      setDownloadingMarkdown(false);
    }
  };

  const handleShowInProject = () => {
    const url = `https://awrag.io/app/library?project=${doc.project_id}&doc=${doc.document_id}`;
    window.open(url, '_blank');
  };

  const title = getDocTitle(doc);
  const metadata = doc.metadata?.normalized;

  return (
    <div className={`metadata-panel ${isClosing ? 'closing' : ''}`}>
      <div className="metadata-header">
        <div className="metadata-title-section">
          <h3 className="metadata-title">{title}</h3>
          <div className="metadata-badges">
            <span className="metadata-badge outline">{formatBytes(doc.file_size)}</span>
            <span className="metadata-badge outline">{formatDate(doc.created_at)}</span>
          </div>
        </div>
        <button className="metadata-close-btn" onClick={handleClose} title="Close">
          <X size={20} />
        </button>
      </div>

      <div className="metadata-content">
        <div className="metadata-card">
          <div className="metadata-card-header">Document Summary</div>
          <div className="metadata-card-content">
            {doc.document_summary || 'No summary available'}
          </div>
          {doc.summary_similarity !== undefined && (
            <div className="metadata-card-footer">
              Relevance: {Math.round(doc.summary_similarity * 100)}%
            </div>
          )}
        </div>

        {metadata && (
          <div className="metadata-card">
            <div className="metadata-card-header">Metadata</div>
            <div className="metadata-card-content">
              {metadata.authors && metadata.authors.length > 0 && (
                <div className="metadata-field">
                  <div className="metadata-field-label">Authors</div>
                  <div className="metadata-field-value">
                    {metadata.authors.join(', ')}
                  </div>
                </div>
              )}

              {metadata.year && (
                <div className="metadata-field">
                  <div className="metadata-field-label">Year</div>
                  <div className="metadata-field-value">{metadata.year}</div>
                </div>
              )}

              {metadata.doi && (
                <div className="metadata-field">
                  <div className="metadata-field-label">DOI</div>
                  <div className="metadata-field-value">
                    <a
                      href={`https://doi.org/${metadata.doi}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="metadata-doi-link"
                    >
                      {metadata.doi}
                    </a>
                  </div>
                </div>
              )}

              {metadata.journal && (
                <div className="metadata-field">
                  <div className="metadata-field-label">Journal</div>
                  <div className="metadata-field-value">{metadata.journal}</div>
                </div>
              )}

              {metadata.tags && metadata.tags.length > 0 && (
                <div className="metadata-field">
                  <div className="metadata-field-label">Tags</div>
                  <div className="metadata-tags">
                    {metadata.tags.map((tag, index) => (
                      <span key={index} className="metadata-badge">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="metadata-action-bar">
        <button
          className="metadata-action-btn"
          onClick={handleDownload}
          disabled={downloading}
          title="Download original file"
        >
          <Download size={16} />
          <span>{downloading ? 'Downloading...' : 'Download'}</span>
        </button>
        <button
          className="metadata-action-btn"
          onClick={handleDownloadMarkdown}
          disabled={downloadingMarkdown}
          title="Download as Markdown"
        >
          <FileText size={16} />
          <span>{downloadingMarkdown ? 'Downloading...' : 'Download as Markdown'}</span>
        </button>
        <button
          className="metadata-action-btn"
          onClick={handleShowInProject}
          title="Show in awRAG.io Page"
        >
          <ExternalLink size={16} />
          <span>Show in awRAG.io Page</span>
        </button>
      </div>
    </div>
  );
};
