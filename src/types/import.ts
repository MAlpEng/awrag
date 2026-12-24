// Import-related Types for RAGBox ZIP Import Feature

/**
 * Import job database record
 * Tracks ZIP import jobs with validation and progress counters
 */
export interface ImportJob {
  id: string;
  user_id: string;
  project_id: string;
  source: ImportSource;
  status: ImportJobStatus;
  storage_path: string;
  file_size: number;
  total_files: number;
  processed_files: number;
  successful_files: number;
  failed_files: number;
  errors: ImportError[];
  created_at: string;
  started_at?: string;
  completed_at?: string;
}

/**
 * Import source type
 * - generic_zip: File-based ZIP upload (Citavi, Mendeley, EndNote exports)
 * - zotero: Zotero API import (future migration)
 */
export type ImportSource = 'generic_zip' | 'zotero';

/**
 * Import job status flow:
 * pending → processing → completed/failed
 */
export type ImportJobStatus = 'pending' | 'processing' | 'completed' | 'failed';

/**
 * Import error object stored in errors JSONB field
 */
export interface ImportError {
  file: string;
  error: string;
}

/**
 * Request body for POST /api/import/zip/start
 */
export interface ZipImportRequest {
  storage_path: string;      // Path in Supabase Storage (e.g., "user-id/imports/uuid.zip")
  file_size: number;          // File size in bytes
  projectId?: string;         // Existing project UUID (mutually exclusive with projectName)
  projectName?: string;       // New project name (mutually exclusive with projectId)
}

/**
 * Response from POST /api/import/zip/start
 */
export interface ZipImportStartResponse {
  jobId: string;
  status: ImportJobStatus;
  message: string;
}

/**
 * Progress tracking for import job
 */
export interface ImportProgress {
  total: number;
  processed: number;
  successful: number;
  failed: number;
  percentage: number;
}

/**
 * Response from GET /api/import/zip/status/{jobId}
 */
export interface ZipImportStatusResponse {
  jobId: string;
  status: ImportJobStatus;
  progress: ImportProgress;
  errors: ImportError[];
  created_at: string;
  completed_at?: string;
}
