// Core Types for RAGBox Platform

// Re-export import-related types
export * from './import';

export interface User {
  id: string;
  email: string;
  name?: string;
  avatar_url?: string;
  created_at: string;
  updated_at: string;
  subscription_tier: SubscriptionTier;
}

export type SubscriptionTier = 'free' | 'starter' | 'pro' | 'enterprise';

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description?: string;
  created_at: string;
  updated_at: string;
  document_count: number;
  total_size: number;
  is_public: boolean;
  settings: ProjectSettings;
}

export interface ProjectSettings {
  chunk_size: number;
  chunk_overlap: number;
  embedding_model: EmbeddingModel;
  retrieval_method: RetrievalMethod;
  max_results: number;
  similarity_threshold: number;
}

export type EmbeddingModel = 'paraphrase-multilingual-mpnet-base-v2';
export type RetrievalMethod = 'similarity' | 'mmr' | 'hybrid';

export interface Document {
  id: string;
  project_id: string;
  user_id: string;
  filename: string;
  original_name: string;
  file_type: string;
  file_size: number;
  storage_path: string;
  status: DocumentStatus;
  created_at: string;
  updated_at: string;
  processed_at?: string;
  chunk_count?: number;
  metadata: DocumentMetadata;
  error_message?: string;
}

export type DocumentStatus = 
  | 'uploading' 
  | 'uploaded' 
  | 'processing' 
  | 'processed' 
  | 'failed' 
  | 'deleted';

export interface DocumentMetadata {
  title?: string;
  author?: string;
  creation_date?: string;
  modification_date?: string;
  page_count?: number;
  word_count?: number;
  language?: string;
  tags?: string[];
}

export interface DocumentChunk {
  id: string;
  document_id: string;
  content: string;
  embedding: number[];
  metadata: ChunkMetadata;
  created_at: string;
  page_number?: number;
  chunk_index: number;
}

export interface ChunkMetadata {
  start_char: number;
  end_char: number;
  token_count: number;
  section?: string;
  heading?: string;
}

export interface QueryRequest {
  query: string;
  project_id: string;
  max_results?: number;
  similarity_threshold?: number;
  filter?: QueryFilter;
}

export interface QueryFilter {
  document_ids?: string[];
  file_types?: string[];
  date_range?: {
    start: string;
    end: string;
  };
  tags?: string[];
}

export interface QueryResult {
  id: string;
  content: string;
  similarity_score: number;
  document: {
    id: string;
    filename: string;
    file_type: string;
  };
  metadata: ChunkMetadata;
  page_number?: number;
}

export interface QueryResponse {
  query: string;
  results: QueryResult[];
  total_results: number;
  processing_time: number;
  embedding_model: string;
}

export interface MCPConnection {
  id: string;
  user_id: string;
  name: string;
  provider: MCPProvider;
  api_key_encrypted: string;
  model_name: string;
  created_at: string;
  updated_at: string;
  last_used: string;
  is_active: boolean;
  settings: MCPSettings;
}

export type MCPProvider = 'openai' | 'anthropic' | 'google' | 'cohere' | 'custom';

export interface MCPSettings {
  max_tokens?: number;
  temperature?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
}

export interface APIUsage {
  id: string;
  user_id: string;
  date: string;
  embedding_requests: number;
  embedding_tokens: number;
  query_requests: number;
  storage_used: number;
  api_calls: number;
}

export interface UploadProgress {
  file: File;
  progress: number;
  status: 'waiting' | 'uploading' | 'processing' | 'completed' | 'error';
  error?: string;
  document_id?: string;
}

// Component Props Types

export interface FileDropzoneProps {
  onFilesSelected: (files: File[]) => void;
  maxFiles?: number;
  maxFileSize?: number;
  acceptedFileTypes?: string[];
  disabled?: boolean;
}

export interface ProjectCardProps {
  project: Project;
  onEdit?: (project: Project) => void;
  onDelete?: (projectId: string) => void;
  onClick?: (project: Project) => void;
}

export interface DocumentListProps {
  documents: Document[];
  onDocumentClick?: (document: Document) => void;
  onDocumentDelete?: (documentId: string) => void;
  loading?: boolean;
}

// API Response Types

export interface APIResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends APIResponse<T[]> {
  total: number;
  page: number;
  limit: number;
  has_more: boolean;
}

// Error Types

export interface APIError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export class RAGBoxError extends Error {
  code: string;
  details?: Record<string, unknown>;

  constructor(message: string, code: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'RAGBoxError';
    this.code = code;
    this.details = details;
  }
}