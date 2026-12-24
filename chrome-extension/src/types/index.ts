// Global environment variable type declaration
declare global {
  namespace NodeJS {
    interface ProcessEnv {
      EXTENSION_VARIANT: 'free' | 'pro';
    }
  }
}

// Feature flag helper - true if pro version, false if free version
export const IS_PRO_VERSION = process.env.EXTENSION_VARIANT === 'pro';

export interface RAGBoxConfig {
  apiUrl: string;
}

export interface AuthState {
  apiKey: string | null;
}

export interface Project {
  id: string;
  name: string;
  document_count: number;
}

export interface ProjectState {
  selectedProjectIds: string[];
  selectAll: boolean;
}

export type QuerySourceMode = 'ai_assistant' | 'manual_input';

export interface QuerySourceState {
  mode: QuerySourceMode;
}

export interface MessageRequest {
  type: 'TRIGGER_SEARCH' | 'TRIGGER_SEARCH_FROM_PANEL' | 'SEARCH_RAGBOX' | 'CLEAR_RESULTS' | 'GENERATE_ANSWER' | 'DOWNLOAD_DOCUMENT' | 'GET_DOCUMENT_MARKDOWN' | string;
  query?: string;
  apiKey?: string;
  documentId?: string;
}

export interface MessageResponse {
  success: boolean;
  error?: string;
  context?: string;
  resultCount?: number;
  isAuthenticated?: boolean;
  projects?: Project[];
  downloadData?: string;
  filename?: string;
  markdown?: string;
  data?: {
    results: RAGBoxSearchResult[];
    query: string;
    total_unique_documents: number;
    total_chunks: number;
    task_instruction?: string;
    basket_retrieval: BasketRetrievalInfo;
    result_count: number;
  };
}

// Side panel message types for interactive chunk selection
export interface SidePanelMessage {
  type: 'SEARCH_RESULTS' | 'INSERT_CONTEXT' | 'CLOSE_PANEL';
  results?: RAGBoxSearchResponse;
  context?: string;
}

export interface PlatformConfig {
  name: string;
  domain: string;
  enabled: boolean;
  inputSelector: string;
}

export interface RAGBoxSearchResult {
  document_id: string;
  document_name: string;
  filename: string;
  matching_chunks: Array<{
    chunk_index: number;
    content: string;
    similarity: number;
    // Optional location metadata, present only when the chunk carries it.
    page?: number;
    page_number?: number;
    section?: string;
  }>;
  max_similarity: number;
  total_matches: number;
  project_id: string;
  project_name?: string;

  // Basket summary fields (from Task #331)
  document_summary?: string;      // Document summary text
  summary_similarity?: number;    // Why document was selected (0-1 decimal)

  // Document metadata fields (from Task #422)
  metadata?: {
    source: string;
    normalized: {
      title: string;
      authors?: string[];
      year?: number;
      doi?: string | null;
      journal?: string | null;
      tags?: string[];
    };
  } | null;
  file_size?: number;
  created_at?: string;
}

export interface BasketRetrievalInfo {
  enabled: boolean;
  mode: string;
  baskets_per_concept: number[];
  total_baskets: number;
  summaries_included: boolean;
}

export interface RAGBoxSearchResponse {
  success: boolean;
  data: {
    query: string;
    total_unique_documents: number;
    total_chunks: number;
    task_instruction?: string;
    basket_retrieval: BasketRetrievalInfo;
    results: RAGBoxSearchResult[];
    result_count: number;
  };
}

export const PLATFORMS: Record<string, PlatformConfig> = {
  CLAUDE: {
    name: 'Claude.ai',
    domain: 'claude.ai',
    enabled: true,
    inputSelector: 'div[contenteditable="true"]'
  },
  CHATGPT: {
    name: 'ChatGPT',
    domain: 'chatgpt.com',
    enabled: true,
    inputSelector: 'div#prompt-textarea, div[contenteditable="true"]'
  },
  PERPLEXITY: {
    name: 'Perplexity',
    domain: 'perplexity.ai',
    enabled: true,
    inputSelector: 'textarea, div[contenteditable="true"]'
  },
  GEMINI: {
    name: 'Google Gemini',
    domain: 'gemini.google.com',
    enabled: true,
    inputSelector: 'div[contenteditable="true"], textarea'
  },
  NOTEBOOKLM: {
    name: 'NotebookLM',
    domain: 'notebooklm.google.com',
    enabled: true,
    inputSelector: 'div[contenteditable="true"], textarea'
  }
};

export const RAGBOX_CONFIG: RAGBoxConfig = {
  apiUrl: 'https://awrag.io/api/v1'
};
