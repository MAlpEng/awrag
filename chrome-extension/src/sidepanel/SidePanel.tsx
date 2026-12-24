import React, { useState, useEffect, useRef } from 'react';
import browser from 'webextension-polyfill';
import {
  Trash2,
  Copy,
  Download,
  X,
  Search,
  ClipboardCopy,
  Sparkles,
  RotateCcw,
  Sun,
  Moon,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { RAGBoxSearchResponse, RAGBoxSearchResult, Project, MessageResponse, QuerySourceMode } from '../types';
import { IS_PRO_VERSION } from '../types';
import { ProjectManager } from '../utils/project-manager';
import { QuerySourceManager } from '../utils/query-source-manager';
import { useExtensionTheme } from '../utils/theme';
import { loadExtensionFonts } from '../utils/fonts';
import { useSidePanelSession } from './useSidePanelSession';
import { ProjectSelector } from './ProjectSelector';
import { DocumentMetadataPanel } from './DocumentMetadataPanel';
import { RAGBoxAPI } from '../utils/ragbox-api';
import './sidepanel.css';

interface SidePanelProps {
  results: RAGBoxSearchResponse | null;
  isSupportedPlatform: boolean;
  onInsert: (context: string) => void;
  onClose: () => void;
  onStartSearch: () => void;
  onClear: () => void;
}

// Utility: Deduplicate results by document_id (Issue #1)
const deduplicateResults = (response: RAGBoxSearchResponse | null): RAGBoxSearchResponse | null => {
  if (!response || !response.data || !response.data.results) return response;

  const seen = new Set<string>();
  const uniqueResults = response.data.results.filter(result => {
    if (seen.has(result.document_id)) {
      return false; // Skip duplicate
    }
    seen.add(result.document_id);
    return true;
  });

  return {
    ...response,
    data: {
      ...response.data,
      results: uniqueResults,
      total_unique_documents: uniqueResults.length, // Update count
      result_count: uniqueResults.length // Update result count
    }
  };
};

// Utility: Get document title with fallback hierarchy (Task #422)
// Priority: metadata.normalized.title → document_name → filename
const getDocumentTitle = (result: RAGBoxSearchResult): string => {
  // First try: metadata title (beautiful RIS titles)
  if (result.metadata?.normalized?.title) {
    return result.metadata.normalized.title;
  }
  // Second try: document_name
  if (result.document_name) {
    return result.document_name;
  }
  // Last resort: filename
  return result.filename || 'Unknown Document';
};

const formatSourceReference = (doc: {
  title: string;
  authors?: string[];
  year?: number;
  filename?: string;
  projectName?: string;
}): string => {
  const parts: string[] = [];

  if (doc.authors && doc.authors.length > 0) {
    const authorStr = doc.authors.length <= 2
      ? doc.authors.join(' & ')
      : `${doc.authors[0]} et al.`;
    parts.push(authorStr);
  }

  if (doc.year) {
    parts.push(`(${doc.year})`);
  }

  parts.push(`"${doc.title}"`);

  if (!doc.authors && !doc.year && doc.projectName) {
    parts.push(`(${doc.projectName})`);
  }

  let ref = parts.join(' ');

  if (doc.filename) {
    ref += ` (${doc.filename})`;
  }

  return ref;
};

export const SidePanel: React.FC<SidePanelProps> = ({ results: initialResults, isSupportedPlatform, onInsert, onClose, onStartSearch, onClear }) => {
  // Unified session persistence hook — manages all persistable UI state atomically
  const { state, setState, clearSession, resetForNewSearch, hydrated } = useSidePanelSession();

  // State: selected document for metadata panel (Task #422) — ephemeral, not persisted
  const [selectedDocument, setSelectedDocument] = useState<RAGBoxSearchResult | null>(null);

  // State: project selection (Enhancement 2) — managed by ProjectManager, not session
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [selectAll, setSelectAll] = useState(true);
  const [loadingProjects, setLoadingProjects] = useState(false);

  // State: query source selection (Enhancement 3) — managed by QuerySourceManager
  const [queryMode, setQueryMode] = useState<QuerySourceMode>('ai_assistant');
  const [isSearching, setIsSearching] = useState(false);

  // Document results array lives in the unified session state (`state.results`)
  // so it persists across side panel close/reopen cycles (see useSidePanelSession).
  // The `initialResults` prop (from the content script) is only used as the
  // initial seed when no persisted results exist yet — persisted storage wins
  // on reopen per the task #584 design decision.

  const [isGeneratingAnswer, setIsGeneratingAnswer] = useState(false);
  const [showCopyDropdown, setShowCopyDropdown] = useState<'header' | 'bottom' | null>(null);
  const answerTextRef = useRef<HTMLDivElement>(null);
  const copyDropdownRef = useRef<HTMLDivElement>(null);

  // Theme (hell/dunkel) und die gebuendelten Schriften
  const { theme, toggleTheme } = useExtensionTheme();

  useEffect(() => {
    loadExtensionFonts();
  }, []);

  useEffect(() => {
    if (!showCopyDropdown) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (copyDropdownRef.current && !copyDropdownRef.current.contains(e.target as Node)) {
        setShowCopyDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showCopyDropdown]);

  // Track previous query to detect fresh searches vs cached reopens
  const prevQueryRef = useRef<string | null>(null);

  // Seed `state.results` from the content-script-provided initialResults prop
  // ONLY when (a) hydration from chrome.storage.local has completed AND
  // (b) there is no persisted results in storage. Persisted storage wins on
  // reopen per the task #584 design decision — so when the user closes the
  // panel and reopens it, the in-panel manual-search results are restored from
  // chrome.storage.local rather than overwritten by the content-script cache.
  // The fresh-search detection via prevQueryRef still guards against a NEW
  // assistant-text-field search arriving via initialResults while the panel
  // is open (different query → resetForNewSearch + swap in the new results).
  useEffect(() => {
    // Wait until hydration completes before making any seeding decision —
    // otherwise the first-paint defaults (results: null) would briefly
    // shadow the persisted value and we couldn't tell "no persisted results"
    // apart from "hydration hasn't resolved yet".
    if (!hydrated) return;

    const currentQuery = initialResults?.data?.query || null;

    // Fresh search arriving via the content-script path (panel already open,
    // user triggered an assistant-text-field search with a different query).
    if (prevQueryRef.current !== null && currentQuery !== null && currentQuery !== prevQueryRef.current) {
      resetForNewSearch();
      const deduplicated = deduplicateResults(initialResults);
      setState(prev => ({ ...prev, results: deduplicated }));
      prevQueryRef.current = currentQuery;
      return;
    }

    // First mount OR same-query re-render.
    if (state.results === null && initialResults !== null) {
      // No persisted results — seed from the prop.
      const deduplicated = deduplicateResults(initialResults);
      setState(prev => ({ ...prev, results: deduplicated }));
    }
    // If state.results is non-null, persisted storage already has results →
    // do NOT overwrite from the prop.

    prevQueryRef.current = currentQuery ?? prevQueryRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialResults, hydrated]);

  // Initialize: expand all docs, select all chunks ONLY when a NEW results
  // array arrives (a fresh manual or assistant-text-field search). This effect
  // must NOT run on hydration-restore — when the panel reopens, `state.results`
  // changes from null to the persisted array, but `state.expandedDocs` and
  // `state.selectedChunks` were ALSO restored from storage by useSidePanelSession
  // and re-applying "all expanded / all selected" here would clobber the user's
  // toggled selection / collapse state.
  //
  // Discriminator: hydration-restore is the FIRST results-transition that
  // happens after `hydrated` flips true. We track this via `hydrationRestoreRef`
  // — when set, the next results-transition is treated as the restore and
  // default-init is skipped (preserving the persisted expansion/selection).
  // All subsequent transitions come from in-panel fresh searches and DO
  // default-initialize. We also use `initializedDocIdsRef` so a redundant
  // re-render of the same result set (e.g. deduplication re-pass) doesn't
  // re-trigger initialization.
  const initializedDocIdsRef = useRef<string>('');
  // Set true once hydration completes; flipped back to false after the first
  // results-transition is consumed (so subsequent fresh searches initialize).
  const hydrationRestorePendingRef = useRef(false);

  useEffect(() => {
    if (hydrated) {
      hydrationRestorePendingRef.current = true;
    }
  }, [hydrated]);

  useEffect(() => {
    if (!state.results || !state.results.data || !state.results.data.results) {
      initializedDocIdsRef.current = '';
      // If hydration just completed but no persisted results exist, there's
      // nothing to "restore" — clear the pending flag so the next fresh
      // search gets correctly default-initialized.
      if (hydrated && hydrationRestorePendingRef.current) {
        hydrationRestorePendingRef.current = false;
      }
      return;
    }

    const docIds = state.results.data.results.map(r => r.document_id).sort().join(',');
    if (docIds === initializedDocIdsRef.current) {
      // Same result set as a previously initialized render — preserve user
      // toggles, don't re-default.
      return;
    }
    initializedDocIdsRef.current = docIds;

    if (hydrationRestorePendingRef.current) {
      // This results-transition IS the hydration-restore — `state.results`,
      // `state.expandedDocs`, and `state.selectedChunks` were all restored
      // together from chrome.storage.local. Honor the persisted toggles and
      // skip the "all expanded / all selected" default. Future fresh
      // in-panel searches will fall through to the default-init branch below.
      hydrationRestorePendingRef.current = false;
      return;
    }

    // Fresh search — default to "all collapsed / all selected".
    const allChunkSelections = new Map<string, Set<number>>();

    state.results.data.results.forEach(result => {
      const chunkIndices = new Set(
        result.matching_chunks.map(chunk => chunk.chunk_index)
      );
      allChunkSelections.set(result.document_id, chunkIndices);
    });

    setState(prev => ({
      ...prev,
      expandedDocs: new Set(),
      selectedChunks: allChunkSelections,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.results, hydrated]);

  // Load projects and saved project selection on mount (Enhancement 2)
  useEffect(() => {
    const loadProjectData = async () => {
      // Load saved project selection from storage
      const projectState = await ProjectManager.getState();
      setSelectedProjectIds(projectState.selectedProjectIds);
      setSelectAll(projectState.selectAll);

      // Fetch projects list from background
      setLoadingProjects(true);
      try {
        const response = await browser.runtime.sendMessage({
          type: 'FETCH_PROJECTS'
        }) as MessageResponse;

        if (response.success && response.projects) {
          setProjects(response.projects);
        }
      } catch (err) {
        console.error('[awRAG.io] Failed to load projects:', err);
      } finally {
        setLoadingProjects(false);
      }
    };

    loadProjectData();
  }, []); // Empty dependency array - run once on mount

  // Load saved query source mode on mount (Enhancement 3)
  useEffect(() => {
    const loadQueryMode = async () => {
      if (!isSupportedPlatform) {
        setQueryMode('manual_input');
        return;
      }
      const mode = await QuerySourceManager.getMode();
      setQueryMode(mode);
    };

    loadQueryMode();
  }, [isSupportedPlatform]);

  // Query source handlers (Enhancement 3)
  const handleQueryModeChange = async (mode: QuerySourceMode) => {
    setQueryMode(mode);
    await QuerySourceManager.setMode(mode);
  };

  const [searchError, setSearchError] = useState('');

  const handleManualSearch = async () => {
    if (!state.manualQuery.trim()) return;

    setIsSearching(true);
    setSearchError('');
    try {
      const response = await browser.runtime.sendMessage({
        type: 'SEARCH_RAGBOX',
        query: state.manualQuery.trim()
      }) as RAGBoxSearchResponse;

      if (response.success) {
        resetForNewSearch();
        const deduplicated = deduplicateResults(response);
        // Persist the manual-search results via the unified session hook so
        // they survive side panel close/reopen cycles.
        setState(prev => ({ ...prev, results: deduplicated }));
      } else {
        const errorMsg = (response as any).error || 'Search failed';
        setSearchError(errorMsg);
      }
    } catch (err) {
      setSearchError('Search failed — please try again');
    } finally {
      setIsSearching(false);
    }
  };

  // Project selection handlers (Enhancement 2)
  const handleSelectAll = async (checked: boolean) => {
    setSelectAll(checked);
    await ProjectManager.setState({
      selectedProjectIds: checked ? [] : selectedProjectIds,
      selectAll: checked
    });
  };

  const handleProjectToggle = async (projectId: string) => {
    const newIds = selectedProjectIds.includes(projectId)
      ? selectedProjectIds.filter(id => id !== projectId)
      : [...selectedProjectIds, projectId];

    setSelectedProjectIds(newIds);
    await ProjectManager.setState({
      selectedProjectIds: newIds,
      selectAll: false
    });
    // Also update selectAll if needed
    if (newIds.length === 0) {
      setSelectAll(false);
    }
  };

  // Toggle document expansion
  const toggleDocument = (docId: string) => {
    setState(prev => {
      const next = new Set(prev.expandedDocs);
      if (next.has(docId)) {
        next.delete(docId);
      } else {
        next.add(docId);
      }
      return { ...prev, expandedDocs: next };
    });
  };

  // Toggle chunk selection
  const toggleChunk = (docId: string, chunkIndex: number) => {
    setState(prev => {
      const next = new Map(prev.selectedChunks);
      const docChunks = next.get(docId) || new Set();

      if (docChunks.has(chunkIndex)) {
        docChunks.delete(chunkIndex);
      } else {
        docChunks.add(chunkIndex);
      }

      next.set(docId, docChunks);
      return { ...prev, selectedChunks: next };
    });
  };

  // Toggle all chunks in a document
  const toggleAllChunks = (docId: string, result: RAGBoxSearchResult) => {
    const docChunks = state.selectedChunks.get(docId) || new Set();
    const allSelected = docChunks.size === result.matching_chunks.length;

    setState(prev => {
      const next = new Map(prev.selectedChunks);
      if (allSelected) {
        next.set(docId, new Set());
      } else {
        const allIndices = new Set(
          result.matching_chunks.map(c => c.chunk_index)
        );
        next.set(docId, allIndices);
      }
      return { ...prev, selectedChunks: next };
    });
  };

  // Toggle chunk expansion for viewing full content
  const toggleChunkExpansion = (docId: string, chunkIndex: number) => {
    const chunkId = `${docId}-${chunkIndex}`;
    setState(prev => {
      const next = new Set(prev.expandedChunks);
      if (next.has(chunkId)) {
        next.delete(chunkId);
      } else {
        next.add(chunkId);
      }
      return { ...prev, expandedChunks: next };
    });
  };

  // Toggle summary expansion for viewing full content
  const toggleSummaryExpansion = (docId: string) => {
    setState(prev => {
      const next = new Set(prev.expandedSummaries);
      if (next.has(docId)) {
        next.delete(docId);
      } else {
        next.add(docId);
      }
      return { ...prev, expandedSummaries: next };
    });
  };

  // Format selected chunks into markdown
  const formatSelectedContext = (): string => {
    // This function is only called when hasResults is true, so state.results is guaranteed to be non-null
    if (!state.results) return '';

    const contextParts = [
      '\n\n---\n',
      '# Context from awRAG.io Documents\n'
    ];

    let docIndex = 0;
    const usedDocuments: {
      index: number;
      title: string;
      authors?: string[];
      year?: number;
      filename?: string;
      projectName?: string;
    }[] = [];

    state.results.data.results.forEach((result) => {
      const docChunks = state.selectedChunks.get(result.document_id);
      if (!docChunks || docChunks.size === 0) return;

      docIndex++;
      const docName = getDocumentTitle(result);
      const projectName = result.project_name ? ` (${result.project_name})` : '';

      usedDocuments.push({
        index: docIndex,
        title: docName,
        authors: result.metadata?.normalized?.authors,
        year: result.metadata?.normalized?.year,
        filename: result.filename,
        projectName: result.project_name,
      });

      contextParts.push(`\n### Document ${docIndex}: "${docName}"${projectName}`);

      // Document summary if available
      if (result.document_summary && result.summary_similarity !== undefined) {
        contextParts.push(
          `**Summary Relevance:** ${Math.round(result.summary_similarity * 100)}%`,
          `**Document Summary:**`,
          `${result.document_summary}\n`
        );
      }

      // Selected chunks only
      result.matching_chunks
        .filter(chunk => docChunks.has(chunk.chunk_index))
        .forEach(chunk => {
          contextParts.push(
            `\n#### Chunk ${chunk.chunk_index + 1} (${Math.round(chunk.similarity * 100)}% similarity)`,
            '```',
            chunk.content,
            '```'
          );
        });
    });

    contextParts.push('\n---\n');

    // Add citation instructions and sources section
    if (usedDocuments.length > 0) {
      contextParts.push('', 'CRITICAL INSTRUCTIONS:');

      if (state.docsOnly) {
        contextParts.push(
          '1. Make absolutely sure to only use the above Context from awRAG.io Documents for your answer.',
          '2. In your answer text, reference the used documents with numeric "[x]" style citations, where x is the number of the document in the Sources list.',
          '3. At the end of your answer, create a "Sources" section with a numbered list of the documents you actually used, so the numbers match the "[x]" citations in the text.',
          '4. Always include the full reference detail (authors, year, title, filename) exactly as provided in the Sources list below. Display the filename in parentheses in smaller text.'
        );
      } else {
        contextParts.push(
          '1. In your answer text, reference the used documents with numeric "[x]" style citations, where x is the number of the document in the Sources list.',
          '2. At the end of your answer, create a "Sources" section with a numbered list of the documents you actually used, so the numbers match the "[x]" citations in the text.',
          '3. Always include the full reference detail (authors, year, title, filename) exactly as provided in the Sources list below. Display the filename in parentheses in smaller text.'
        );
      }

      // Add sources list
      contextParts.push('', 'Sources:');
      usedDocuments.forEach(doc => {
        contextParts.push(`${doc.index}. ${formatSourceReference(doc)}`);
      });
    }

    return contextParts.join('\n');
  };

  // Count selected items
  const totalSelectedDocs = Array.from(state.selectedChunks.values())
    .filter(chunks => chunks.size > 0).length;
  const totalSelectedChunks = Array.from(state.selectedChunks.values())
    .reduce((sum, chunks) => sum + chunks.size, 0);

  // Check if all documents are expanded
  const allDocsExpanded = state.results && state.results.data && state.results.data.results
    ? state.expandedDocs.size === state.results.data.results.length
    : false;

  // Toggle all documents expanded/collapsed
  const toggleAllDocuments = () => {
    if (!state.results || !state.results.data || !state.results.data.results) return;

    if (allDocsExpanded) {
      setState(prev => ({ ...prev, expandedDocs: new Set() }));
    } else {
      const allDocIds = new Set(state.results.data.results.map(r => r.document_id));
      setState(prev => ({ ...prev, expandedDocs: allDocIds }));
    }
  };

  // Handle insert button click
  const handleInsertClick = () => {
    if (totalSelectedChunks === 0) return;
    const formattedContext = formatSelectedContext();
    onInsert(formattedContext);
  };

  // Handle start search button click (Issue #3)
  const handleStartSearch = () => {
    if (queryMode === 'manual_input') {
      handleManualSearch();
    } else {
      setIsSearching(true);
      onStartSearch();
    }
  };

  const isStartSearchDisabled = () => {
    if (queryMode === 'manual_input') {
      return !state.manualQuery.trim() || isSearching;
    }
    return isSearching;
  };

  // Handle clear results button (Enhancement #1)
  const handleClearResults = () => {
    // clearSession() wipes chrome.storage.local AND resets state to defaults
    // (which now includes results: null). No separate setResults call needed.
    clearSession();
    onClear();
  };

  // Handle copy results button (Enhancement #2)
  const handleCopyResults = async () => {
    try {
      const content = formatSelectedContext();
      await navigator.clipboard.writeText(content);
      console.log('[awRAG.io] Results copied to clipboard');
    } catch (err) {
      console.error('[awRAG.io] Failed to copy to clipboard:', err);
      // Fallback for older browsers
      try {
        const textArea = document.createElement('textarea');
        textArea.value = formatSelectedContext();
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        console.log('[awRAG.io] Results copied to clipboard (fallback)');
      } catch (fallbackErr) {
        console.error('[awRAG.io] Clipboard fallback failed:', fallbackErr);
      }
    }
  };

  const handleCopyToClipboard = async () => {
    if (totalSelectedChunks === 0) return;
    try {
      const content = formatSelectedContext();
      await navigator.clipboard.writeText(content);
      onClose();
    } catch (err) {
      console.error('[awRAG.io] Failed to copy to clipboard:', err);
    }
  };

  // Handle download results button (Enhancement #3)
  const handleDownloadResults = () => {
    try {
      const content = formatSelectedContext();
      const blob = new Blob([content], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const timestamp = new Date().toISOString().replace(/:/g, '-').split('.')[0];
      const filename = `awrag-results-${timestamp}.md`;

      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      console.log('[awRAG.io] Results downloaded as', filename);
    } catch (err) {
      console.error('[awRAG.io] Failed to download results:', err);
    }
  };

  const handleGenerateAnswer = async () => {
    if (isGeneratingAnswer) return;
    if (!state.results || totalSelectedChunks === 0) return;

    const query = queryMode === 'manual_input'
      ? state.manualQuery.trim()
      : state.results.data.query;
    if (!query) return;

    setIsGeneratingAnswer(true);
    setState(prev => ({ ...prev, aiAnswer: '' }));

    const context = formatSelectedContext();

    await RAGBoxAPI.generateAnswer(
      query,
      context,
      state.docsOnly,
      state.results.data.task_instruction,
      (text) => setState(prev => ({ ...prev, aiAnswer: prev.aiAnswer + text })),
      () => setIsGeneratingAnswer(false),
      (error) => {
        setState(prev => ({ ...prev, aiAnswer: 'Error: ' + error }));
        setIsGeneratingAnswer(false);
      }
    );
  };

  const handleCopyMarkdown = async () => {
    if (!state.aiAnswer) return;
    setShowCopyDropdown(null);
    try {
      await navigator.clipboard.writeText(state.aiAnswer);
    } catch (err) {
      console.error('[awRAG.io] Failed to copy answer:', err);
      try {
        const textArea = document.createElement('textarea');
        textArea.value = state.aiAnswer;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      } catch (fallbackErr) {
        console.error('[awRAG.io] Answer copy fallback failed:', fallbackErr);
      }
    }
  };

  const handleCopyFormatted = async () => {
    if (!state.aiAnswer) return;
    setShowCopyDropdown(null);
    try {
      const htmlElement = answerTextRef.current;
      if (!htmlElement) {
        await navigator.clipboard.writeText(state.aiAnswer);
        return;
      }
      const htmlContent = htmlElement.innerHTML;
      const fullHtml = `<html><body>${htmlContent}</body></html>`;
      const htmlBlob = new Blob([fullHtml], { type: 'text/html' });
      const textBlob = new Blob([state.aiAnswer], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob,
        }),
      ]);
    } catch (err) {
      console.error('[awRAG.io] Failed to copy formatted answer:', err);
      try {
        await navigator.clipboard.writeText(state.aiAnswer);
      } catch (fallbackErr) {
        console.error('[awRAG.io] Answer copy fallback failed:', fallbackErr);
      }
    }
  };

  // Check if we have results
  const hasResults = state.results && state.results.data && state.results.data.results && state.results.data.results.length > 0;

  return (
    <div className="sidepanel" data-theme={theme}>
      {/* Header */}
      <div className="sidepanel-header">
        <div className="sidepanel-brand">
          <img src={browser.runtime.getURL('icons/awrag-logo.svg')} alt="awRAG.io Logo" className="sidepanel-logo" />
          <span className="sidepanel-brand-name">awRAG.io</span>
        </div>
        <div className="header-actions">
          <button
            className="header-action-btn"
            onClick={handleClearResults}
            disabled={!hasResults}
            aria-label="Clear all results"
            aria-disabled={!hasResults ? true : undefined}
            title={hasResults ? 'Clear all results and reset the panel' : 'Nothing to clear yet — run a search first'}
          >
            <Trash2 size={16} />
          </button>
          <button
            className="header-action-btn"
            onClick={handleCopyResults}
            disabled={!hasResults || totalSelectedChunks === 0}
            aria-label="Copy selected context"
            aria-disabled={!hasResults || totalSelectedChunks === 0 ? true : undefined}
            title={
              !hasResults
                ? 'No results yet — run a search first'
                : totalSelectedChunks === 0
                  ? 'Select at least one chunk to copy'
                  : 'Copy the selected context to the clipboard'
            }
          >
            <Copy size={16} />
          </button>
          <button
            className="header-action-btn"
            onClick={handleDownloadResults}
            disabled={!hasResults || totalSelectedChunks === 0}
            aria-label="Download selected context"
            aria-disabled={!hasResults || totalSelectedChunks === 0 ? true : undefined}
            title={
              !hasResults
                ? 'No results yet — run a search first'
                : totalSelectedChunks === 0
                  ? 'Select at least one chunk to download'
                  : 'Download the selected context as a Markdown file'
            }
          >
            <Download size={16} />
          </button>
          <button
            className="theme-toggle-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Switch to the light theme' : 'Switch to the dark theme'}
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            className="close-btn"
            onClick={onClose}
            aria-label="Close panel"
            title="Close panel"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* Scrollable wrapper for all middle content */}
      <div className="sidepanel-scrollable">
        {/* Project Selector (Enhancement 2) - Moved above Query Source */}
        <ProjectSelector
        projects={projects}
        selectedProjectIds={selectedProjectIds}
        selectAll={selectAll}
        onSelectAll={handleSelectAll}
        onToggleProject={handleProjectToggle}
        isLoading={loadingProjects}
        isExpanded={state.projectSelectorExpanded}
        onToggleExpanded={() => setState(prev => ({ ...prev, projectSelectorExpanded: !prev.projectSelectorExpanded }))}
      />

      {/* Docs Only Toggle */}
      <div className="docs-only-toggle">
        <label className="checkbox-label" title="Let the AI answer using only the selected awRAG.io context">
          <input
            type="checkbox"
            checked={state.docsOnly}
            onChange={(e) => setState(prev => ({ ...prev, docsOnly: e.target.checked }))}
            className="docs-only-checkbox"
          />
          AI use awRAG.io docs only
        </label>
      </div>

      {/* Query Source Selection (Enhancement 3) - PRO VERSION ONLY */}
      {IS_PRO_VERSION && (
        <div className="query-source-section">
          <h3>Query Source</h3>

          <div className="radio-group">
            <label
              className={`radio-label${!isSupportedPlatform ? ' radio-label-disabled' : ''}`}
              title={
                !isSupportedPlatform
                  ? 'Unavailable on this site: awRAG can only read assistant text on supported AI platforms'
                  : 'Use the text you typed in the AI chat as your query'
              }
            >
              <input
                type="radio"
                name="querySource"
                value="ai_assistant"
                checked={isSupportedPlatform && queryMode === 'ai_assistant'}
                onChange={() => handleQueryModeChange('ai_assistant')}
                disabled={!isSupportedPlatform}
                aria-disabled={!isSupportedPlatform ? true : undefined}
                aria-describedby={!isSupportedPlatform ? 'query-source-assistant-hint' : undefined}
              />
              Assistant Text Field
            </label>

            <label className="radio-label" title="Type your own query in this panel">
              <input
                type="radio"
                name="querySource"
                value="manual_input"
                checked={!isSupportedPlatform || queryMode === 'manual_input'}
                onChange={() => handleQueryModeChange('manual_input')}
              />
              Manual
            </label>
          </div>

          {!isSupportedPlatform && (
            <p id="query-source-assistant-hint" className="query-source-hint">
              Assistant Text Field is only available on supported AI platforms
            </p>
          )}

          {queryMode === 'manual_input' && (
            <div className="manual-query-input">
              <textarea
                value={state.manualQuery}
                onChange={(e) => { setState(prev => ({ ...prev, manualQuery: e.target.value })); setSearchError(''); }}
                placeholder="Enter your query here..."
                rows={3}
                aria-label="Manual query"
                title="Type the query to search your awRAG.io documents for"
              />
              {searchError && (
                <p className="search-error">{searchError}</p>
              )}
            </div>
          )}

          {/* Query actions directly below the manual input, above the section divider */}
          <div className="query-action-row">
            <button
              type="button"
              className="query-action-btn"
              onClick={handleManualSearch}
              disabled={!state.manualQuery.trim() || queryMode === 'ai_assistant' || isSearching}
              aria-disabled={!state.manualQuery.trim() || queryMode === 'ai_assistant' || isSearching ? true : undefined}
              title={
                isSearching
                  ? 'Search is already running'
                  : queryMode === 'ai_assistant'
                    ? 'Switch Query Source to Manual to search your own text'
                    : !state.manualQuery.trim()
                      ? 'Enter a query to start the search'
                      : 'Start search with the manual query'
              }
            >
              <Search size={14} />
              {isSearching ? 'Searching...' : 'Search'}
            </button>
            <button
              type="button"
              className="query-action-btn"
              onClick={handleGenerateAnswer}
              disabled={!hasResults || totalSelectedChunks === 0 || isGeneratingAnswer}
              aria-disabled={!hasResults || totalSelectedChunks === 0 || isGeneratingAnswer ? true : undefined}
              title={
                isGeneratingAnswer
                  ? 'Generating an answer…'
                  : !hasResults
                    ? 'Run a search first to collect context'
                    : totalSelectedChunks === 0
                      ? 'Select at least one chunk to generate an answer'
                      : state.aiAnswer
                        ? 'Regenerate the AI answer using the current query & selected context'
                        : 'Generate an AI answer from your selected context'
              }
            >
              {state.aiAnswer ? <RotateCcw size={14} /> : <Sparkles size={14} />}
              {isGeneratingAnswer
                ? 'Generating...'
                : state.aiAnswer
                  ? 'Re-Generate Answer'
                  : 'Generate Answer'}
            </button>
          </div>
        </div>
      )}

      {/* Show empty state when no results */}
      {!hasResults && (
        <div className="sidepanel-empty-state">
          <div className="empty-state-icon">
            <Search size={22} strokeWidth={1.5} />
          </div>
          <p className="empty-state-message">No search results yet</p>
          <p className="empty-state-hint">
            Click the search button or use Cmd+Shift+L to query awRAG
          </p>
        </div>
      )}

      {/* Show results when available */}
      {hasResults && (
        <>
          {/* AI Answer Section — appears first when answer exists */}
          {state.aiAnswer && (
            <div className="answer-section" role="region" aria-label="AI Answer">
              <div className="answer-section-header">
                <div className="answer-section-header-left">
                  <Sparkles size={14} className="answer-section-icon" />
                  <h3>AI Answer</h3>
                </div>
                <div className="answer-section-actions">
                  <div className="copy-answer-dropdown-wrapper" ref={showCopyDropdown === 'header' ? copyDropdownRef : undefined}>
                  <button
                    className="answer-section-copy-btn"
                    onClick={() => setShowCopyDropdown(showCopyDropdown === 'header' ? null : 'header')}
                    disabled={!state.aiAnswer || isGeneratingAnswer}
                    aria-haspopup="menu"
                    aria-expanded={showCopyDropdown === 'header'}
                    title="Copy answer — choose Formatted or Markdown"
                  >
                    Copy Answer
                  </button>
                  {showCopyDropdown === 'header' && (
                    <div className="copy-answer-dropdown" role="menu">
                      <button
                        className="copy-answer-dropdown-item"
                        onClick={handleCopyFormatted}
                        title="Copy with formatting (Rich Text)"
                      >
                        Formatted
                      </button>
                      <div className="copy-answer-dropdown-divider" />
                      <button
                        className="copy-answer-dropdown-item"
                        onClick={handleCopyMarkdown}
                        title="Copy as plain Markdown"
                      >
                        As Markdown
                      </button>
                    </div>
                  )}
                </div>
                </div>
              </div>
              <div className="answer-section-content">
                {isGeneratingAnswer && !state.aiAnswer && (
                  <div className="answer-section-loading" aria-live="polite">Generating answer...</div>
                )}
                <div className="answer-section-text" ref={answerTextRef}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{state.aiAnswer}</ReactMarkdown>
                </div>
                {isGeneratingAnswer && <span className="answer-section-cursor" aria-hidden="true" />}
              </div>
            </div>
          )}

          {/* Document Results Section */}
          <div className="doc-results-section">
            <div className="doc-results-header">
              <div className="doc-results-stats">
                <div className="doc-results-stat">
                  <strong>{totalSelectedDocs}</strong>
                  <span>{totalSelectedDocs === 1 ? 'document' : 'documents'}</span>
                </div>
                <div className="doc-results-stat">
                  <strong>{totalSelectedChunks}</strong>
                  <span>{totalSelectedChunks === 1 ? 'chunk' : 'chunks'}</span>
                </div>
              </div>
              <div className="doc-results-actions">
                <button
                  className="copy-context-btn"
                  onClick={handleCopyResults}
                  disabled={totalSelectedChunks === 0}
                  aria-disabled={totalSelectedChunks === 0 ? true : undefined}
                  title={
                    totalSelectedChunks === 0
                      ? 'Select at least one chunk to copy'
                      : 'Copy the selected context to the clipboard'
                  }
                >
                  Copy Context
                </button>
                <button
                  className="toggle-all-btn"
                  onClick={toggleAllDocuments}
                  title={allDocsExpanded ? "Collapse all documents" : "Expand all documents"}
                >
                  {allDocsExpanded ? "Collapse All" : "Expand All"}
                </button>
              </div>
            </div>

            {/* Document tree */}
            <div className="sidepanel-content">
              {state.results!.data.results.map((result) => {
                const isExpanded = state.expandedDocs.has(result.document_id);
                const docChunks = state.selectedChunks.get(result.document_id) || new Set();
                const allSelected = docChunks.size === result.matching_chunks.length && result.matching_chunks.length > 0;
                const someSelected = docChunks.size > 0 && docChunks.size < result.matching_chunks.length;

                return (
                  <div key={result.document_id} className="document-item">
                    <div className="document-header">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        ref={(el) => {
                          if (el) el.indeterminate = someSelected;
                        }}
                        onChange={() => toggleAllChunks(result.document_id, result)}
                        className="doc-checkbox"
                        aria-label={allSelected ? 'Deselect all chunks in this document' : 'Select all chunks in this document'}
                        title={allSelected ? 'Deselect all chunks in this document' : 'Select all chunks in this document'}
                      />
                      <button
                        className="expand-btn"
                        onClick={() => toggleDocument(result.document_id)}
                        aria-label={isExpanded ? 'Collapse chunks of this document' : 'Expand chunks of this document'}
                        aria-expanded={isExpanded}
                        title={isExpanded ? 'Collapse chunks' : 'Expand chunks'}
                      >
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </button>
                      <div
                        className="document-info"
                        onClick={() => setSelectedDocument(result)}
                        style={{ cursor: 'pointer' }}
                        title="Open document metadata"
                      >
                        <div className="document-name" title={getDocumentTitle(result)}>
                          {getDocumentTitle(result)}
                        </div>
                        <div className="document-meta">
                          {result.matching_chunks.length} {result.matching_chunks.length === 1 ? 'chunk' : 'chunks'}
                        </div>
                      </div>
                      <button
                        className="doc-download-btn"
                        onClick={async (e) => {
                          e.stopPropagation();
                          try {
                            const response: MessageResponse = await browser.runtime.sendMessage({
                              type: 'DOWNLOAD_DOCUMENT',
                              documentId: result.document_id
                            });
                            if (response.success && response.downloadData) {
                              const binary = atob(response.downloadData);
                              const bytes = new Uint8Array(binary.length);
                              for (let i = 0; i < binary.length; i++) {
                                bytes[i] = binary.charCodeAt(i);
                              }
                              const blob = new Blob([bytes]);
                              const url = URL.createObjectURL(blob);
                              const a = globalThis.document.createElement('a');
                              a.href = url;
                              a.download = result.filename || result.document_name || 'document';
                              a.click();
                              URL.revokeObjectURL(url);
                            } else {
                              console.error('[awRAG Extension] Download failed:', response.error);
                            }
                          } catch (err) {
                            console.error('[awRAG Extension] Download failed:', err);
                          }
                        }}
                        aria-label="Download the original file"
                        title="Download the original file"
                      >
                        <Download size={14} />
                      </button>
                    </div>

                    {result.document_summary && (() => {
                      const isSummaryExpanded = state.expandedSummaries.has(result.document_id);

                      return (
                        <div className="document-summary">
                          {!isSummaryExpanded && (
                            <div
                              className="summary-text"
                              onClick={() => toggleSummaryExpansion(result.document_id)}
                              title="Show the full summary — click to expand"
                            >
                              {result.document_summary}
                            </div>
                          )}

                          {isSummaryExpanded && (
                            <>
                              <textarea
                                className="summary-full-content"
                                value={result.document_summary}
                                readOnly
                                aria-label="Full document summary"
                                title="Click to select the whole summary for copying"
                                rows={Math.min(Math.ceil(result.document_summary.length / 80), 15)}
                                onClick={(e) => {
                                  e.currentTarget.select();
                                }}
                              />
                              <button
                                className="collapse-btn"
                                onClick={() => toggleSummaryExpansion(result.document_id)}
                                title="Collapse the summary again"
                              >
                                Collapse
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {isExpanded && (
                      <div className="chunk-list">
                        {result.matching_chunks.map(chunk => {
                          const chunkId = `${result.document_id}-${chunk.chunk_index}`;
                          const isChunkExpanded = state.expandedChunks.has(chunkId);

                          return (
                            <div key={chunk.chunk_index} className="chunk-item">
                              <input
                                type="checkbox"
                                checked={docChunks.has(chunk.chunk_index)}
                                onChange={() => toggleChunk(result.document_id, chunk.chunk_index)}
                                className="chunk-checkbox"
                                aria-label={`${docChunks.has(chunk.chunk_index) ? 'Deselect' : 'Select'} chunk ${chunk.chunk_index + 1} of this document`}
                                title={docChunks.has(chunk.chunk_index) ? 'Deselect this chunk from the context' : 'Add this chunk to the context'}
                              />
                              <div className="chunk-info">
                                <div className="chunk-header">
                                  Chunk {chunk.chunk_index + 1}
                                </div>

                                {!isChunkExpanded && (
                                  <div
                                    className="chunk-preview"
                                    onClick={() => toggleChunkExpansion(result.document_id, chunk.chunk_index)}
                                    title="Show the full chunk text"
                                  >
                                    {chunk.content.length > 150
                                      ? chunk.content.substring(0, 150) + '... click to expand'
                                      : chunk.content}
                                  </div>
                                )}

                                {isChunkExpanded && (
                                  <>
                                    <textarea
                                      className="chunk-full-content"
                                      value={chunk.content}
                                      readOnly
                                      aria-label="Full chunk text"
                                      title="Click to select the whole chunk for copying"
                                      rows={Math.min(Math.ceil(chunk.content.length / 80), 20)}
                                      onClick={(e) => {
                                        e.currentTarget.select();
                                      }}
                                    />
                                    <button
                                      className="collapse-btn"
                                      onClick={() => toggleChunkExpansion(result.document_id, chunk.chunk_index)}
                                      title="Collapse the chunk text again"
                                    >
                                      Collapse
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
      </div>
      {/* End scrollable wrapper */}

      {/* Footer */}
      {hasResults && (
        <div className="sidepanel-footer">
          <button
            className="start-search-btn"
            onClick={handleStartSearch}
            disabled={isStartSearchDisabled()}
            aria-disabled={isStartSearchDisabled() ? true : undefined}
            title={
              isSearching
                ? 'Search is already running'
                : queryMode === 'manual_input'
                  ? !state.manualQuery.trim()
                    ? 'Enter a query to start the search'
                    : 'Start search with the manual query'
                  : 'Trigger the awRAG search on this page'
            }
          >
            {isSearching ? 'Searching...' : 'Start Search'}
          </button>
          {totalSelectedChunks > 0 && (
            <button
              className="generate-answer-btn"
              onClick={handleGenerateAnswer}
              disabled={isGeneratingAnswer}
              aria-disabled={isGeneratingAnswer ? true : undefined}
              title={
                isGeneratingAnswer
                  ? 'Generating an answer…'
                  : state.aiAnswer
                    ? 'Regenerate the AI answer using the current query & selected context'
                    : 'Generate an AI answer from your selected context'
              }
            >
              {state.aiAnswer ? <RotateCcw size={16} /> : <Sparkles size={16} />}
              {isGeneratingAnswer ? 'Generating...' : (state.aiAnswer ? 'Re-Generate Answer' : 'Generate Answer')}
            </button>
          )}
          {state.aiAnswer ? (
            <div className="copy-answer-dropdown-wrapper copy-answer-dropdown-wrapper-footer" ref={showCopyDropdown === 'bottom' ? copyDropdownRef : undefined}>
              <button
                className="insert-btn copy-answer-btn"
                onClick={() => setShowCopyDropdown(showCopyDropdown === 'bottom' ? null : 'bottom')}
                disabled={!state.aiAnswer || isGeneratingAnswer}
                aria-haspopup="menu"
                aria-expanded={showCopyDropdown === 'bottom'}
                title="Copy answer — choose Formatted or Markdown"
              >
                <Copy size={14} />
                Copy Answer
              </button>
              {showCopyDropdown === 'bottom' && (
                <div className="copy-answer-dropdown copy-answer-dropdown-up" role="menu">
                  <button
                    className="copy-answer-dropdown-item"
                    onClick={handleCopyFormatted}
                    title="Copy with formatting (Rich Text)"
                  >
                    Formatted
                  </button>
                  <div className="copy-answer-dropdown-divider" />
                  <button
                    className="copy-answer-dropdown-item"
                    onClick={handleCopyMarkdown}
                    title="Copy as plain Markdown"
                  >
                    As Markdown
                  </button>
                </div>
              )}
            </div>
          ) : isSupportedPlatform ? (
            <button
              className="insert-btn"
              onClick={handleInsertClick}
              disabled={totalSelectedChunks === 0}
              aria-disabled={totalSelectedChunks === 0 ? true : undefined}
              title={totalSelectedChunks === 0 ? 'Select at least one chunk to insert' : 'Insert selected context into the chat input'}
            >
              Insert Selected Context
            </button>
          ) : (
            <button
              className="insert-btn"
              onClick={handleCopyToClipboard}
              disabled={totalSelectedChunks === 0}
              aria-disabled={totalSelectedChunks === 0 ? true : undefined}
              title={totalSelectedChunks === 0 ? 'Select at least one chunk to copy' : 'Copy selected context to clipboard'}
            >
              <ClipboardCopy size={14} />
              Copy to Clipboard
            </button>
          )}
        </div>
      )}

      {/* Footer for empty state - Issue #3: Show only Start Search button */}
      {!hasResults && (
        <div className="sidepanel-footer">
          <button
            className="start-search-btn"
            onClick={handleStartSearch}
            disabled={isStartSearchDisabled()}
            aria-disabled={isStartSearchDisabled() ? true : undefined}
            title={
              isSearching
                ? 'Search is already running'
                : queryMode === 'manual_input'
                  ? !state.manualQuery.trim()
                    ? 'Enter a query to start the search'
                    : 'Start search with the manual query'
                  : 'Trigger the awRAG search on this page'
            }
          >
            {isSearching ? 'Searching...' : 'Start Search'}
          </button>
        </div>
      )}

      {/* Metadata panel (Task #422) */}
      {selectedDocument && (
        <DocumentMetadataPanel
          document={selectedDocument}
          onClose={() => setSelectedDocument(null)}
        />
      )}
    </div>
  );
};
