import browser from 'webextension-polyfill';
import type { RAGBoxSearchResponse } from '../types';

// Live React state types (Set/Map)
export interface LiveSessionState {
  expandedDocs: Set<string>;
  selectedChunks: Map<string, Set<number>>;
  expandedChunks: Set<string>;
  expandedSummaries: Set<string>;
  manualQuery: string;
  docsOnly: boolean;
  aiAnswer: string;
  projectSelectorExpanded: boolean;
  results: RAGBoxSearchResponse | null;
}

// JSON-serializable storage schema
export interface SerializedSessionState {
  version: number;
  expandedDocs: string[];
  selectedChunks: [string, number[]][];
  expandedChunks: string[];
  expandedSummaries: string[];
  manualQuery: string;
  docsOnly: boolean;
  aiAnswer: string;
  projectSelectorExpanded: boolean;
  results: RAGBoxSearchResponse | null;
}

const CURRENT_VERSION = 2;
const STORAGE_KEY = 'awrag_sidepanel_session';

const createDefaultSerialized = (): SerializedSessionState => ({
  version: CURRENT_VERSION,
  expandedDocs: [],
  selectedChunks: [],
  expandedChunks: [],
  expandedSummaries: [],
  manualQuery: '',
  docsOnly: false,
  aiAnswer: '',
  projectSelectorExpanded: false,
  results: null,
});

const toLiveDefaults = (): LiveSessionState => ({
  expandedDocs: new Set(),
  selectedChunks: new Map(),
  expandedChunks: new Set(),
  expandedSummaries: new Set(),
  manualQuery: '',
  docsOnly: false,
  aiAnswer: '',
  projectSelectorExpanded: false,
  results: null,
});

export class SessionStateManager {
  // Singleton flush registry — the useSidePanelSession hook registers its
  // latest-state-capturing flush handler here on mount, so non-React callers
  // (the content script's closeSidePanel()) can trigger a guaranteed-final
  // save and AWAIT it before calling root.unmount(). The hook's own React
  // cleanup is fire-and-forget (React cleanups can't be async), so this path
  // is what actually guarantees the final state lands in chrome.storage.local
  // before the React tree is torn down. See content/index.ts:closeSidePanel.
  private static flushHandler: (() => Promise<void>) | null = null;

  static registerFlushHandler(handler: (() => Promise<void>) | null): void {
    SessionStateManager.flushHandler = handler;
  }

  // Trigger the registered flush handler (if any) and await its completion.
  // Safe to call when no panel is mounted (returns a resolved promise).
  static async flushPendingSaves(): Promise<void> {
    if (SessionStateManager.flushHandler) {
      await SessionStateManager.flushHandler();
    }
  }

  static serialize(state: LiveSessionState): SerializedSessionState {
    return {
      version: CURRENT_VERSION,
      expandedDocs: [...state.expandedDocs],
      selectedChunks: Array.from(state.selectedChunks.entries()).map(
        ([k, v]) => [k, [...v]] as [string, number[]]
      ),
      expandedChunks: [...state.expandedChunks],
      expandedSummaries: [...state.expandedSummaries],
      manualQuery: state.manualQuery,
      docsOnly: state.docsOnly,
      aiAnswer: state.aiAnswer,
      projectSelectorExpanded: state.projectSelectorExpanded,
      results: state.results,
    };
  }

  static deserialize(data: unknown): LiveSessionState {
    if (!data || typeof data !== 'object') return toLiveDefaults();

    const obj = data as Record<string, unknown>;

    // Version gate — reject unknown future versions, but accept older versions
    // (v1 has no `results` field; that field defaults to null below).
    if (!Number.isInteger(obj.version as number) || (obj.version as number) > CURRENT_VERSION) {
      return toLiveDefaults();
    }

    // Defensive validation for each field
    const expandedDocs = Array.isArray(obj.expandedDocs)
      ? (obj.expandedDocs.filter((x: unknown): x is string => typeof x === 'string'))
      : [];

    const selectedChunksRaw = Array.isArray(obj.selectedChunks)
      ? obj.selectedChunks
      : [];
    const selectedChunks = new Map<string, Set<number>>();
    for (const entry of selectedChunksRaw) {
      if (
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === 'string' &&
        Array.isArray(entry[1])
      ) {
        const nums = entry[1].filter(
          (x: unknown): x is number => typeof x === 'number'
        );
        selectedChunks.set(entry[0] as string, new Set(nums));
      }
    }

    const expandedChunks = Array.isArray(obj.expandedChunks)
      ? (obj.expandedChunks.filter((x: unknown): x is string => typeof x === 'string'))
      : [];

    const expandedSummaries = Array.isArray(obj.expandedSummaries)
      ? (obj.expandedSummaries.filter((x: unknown): x is string => typeof x === 'string'))
      : [];

    const manualQuery = typeof obj.manualQuery === 'string' ? obj.manualQuery : '';
    const docsOnly = typeof obj.docsOnly === 'boolean' ? obj.docsOnly : false;
    const aiAnswer = typeof obj.aiAnswer === 'string' ? obj.aiAnswer : '';
    const projectSelectorExpanded =
      typeof obj.projectSelectorExpanded === 'boolean'
        ? obj.projectSelectorExpanded
        : false;

    // Defensive validation for the document results payload.
    // Shape: { success: boolean, data: { query, results: [], ... } }
    // On any validation failure, fall back to null so the panel renders the
    // empty state instead of crashing on a corrupted payload.
    const results = SessionStateManager.validateResults(obj.results);

    return {
      expandedDocs: new Set(expandedDocs),
      selectedChunks,
      expandedChunks: new Set(expandedChunks),
      expandedSummaries: new Set(expandedSummaries),
      manualQuery,
      docsOnly,
      aiAnswer,
      projectSelectorExpanded,
      results,
    };
  }

  // Validate the persisted RAGBoxSearchResponse. RAGBoxSearchResult objects are
  // already plain-JSON-serializable (no Set/Map/Date), so they round-trip as-is.
  // Returns null on any shape violation → safe defaults, no partial corruption.
  private static validateResults(value: unknown): RAGBoxSearchResponse | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== 'object') return null;

    const obj = value as Record<string, unknown>;
    if (typeof obj.success !== 'boolean') return null;

    const data = obj.data;
    if (data === null || data === undefined) return null;
    if (typeof data !== 'object') return null;

    const dataObj = data as Record<string, unknown>;
    if (typeof dataObj.query !== 'string') return null;
    if (!Array.isArray(dataObj.results)) return null;

    // Shallow per-result shape check — reject any entry missing the keys the
    // render/handler code in SidePanel.tsx reads (document_id, matching_chunks).
    for (const entry of dataObj.results) {
      if (!entry || typeof entry !== 'object') return null;
      const r = entry as Record<string, unknown>;
      if (typeof r.document_id !== 'string') return null;
      if (!Array.isArray(r.matching_chunks)) return null;
    }

    return value as RAGBoxSearchResponse;
  }

  static async saveState(state: LiveSessionState): Promise<void> {
    const serialized = this.serialize(state);
    await browser.storage.local.set({ [STORAGE_KEY]: serialized });
  }

  static async loadState(): Promise<LiveSessionState> {
    const result = await browser.storage.local.get(STORAGE_KEY);
    return this.deserialize(result[STORAGE_KEY]);
  }

  static async clearState(): Promise<void> {
    await browser.storage.local.remove(STORAGE_KEY);
  }
}
