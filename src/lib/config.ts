/**
 * RAGBox Configuration Constants
 *
 * Centralized configuration to ensure consistency across the application
 */

/**
 * Self-hosted embedding model using sentence-transformers.
 * CRITICAL: This must remain consistent across upload and search operations.
 * Changing this model requires re-embedding all existing documents.
 */
export const EMBEDDING_MODEL = 'paraphrase-multilingual-mpnet-base-v2' as const;

/**
 * Embedding dimensions for the configured model.
 * paraphrase-multilingual-mpnet-base-v2: 768 dimensions
 */
export const EMBEDDING_DIMENSIONS = 768 as const;
