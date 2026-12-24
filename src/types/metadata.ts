/**
 * Metadata Type Definitions for RAGBox
 *
 * Unified metadata structure for documents from various sources:
 * - Zotero API imports
 * - RIS file imports
 * - BibTeX file imports
 * - Manual uploads (no metadata)
 */

/**
 * Source of the metadata
 */
export type MetadataSource = 'zotero' | 'ris' | 'bibtex' | null;

/**
 * Normalized metadata fields common across all sources
 * These fields are extracted and standardized from raw metadata
 *
 * Expanded to include ALL fields from Zotero API and RIS/BibTeX formats.
 * All new fields are optional to maintain backward compatibility.
 */
export interface NormalizedMetadata {
  // === Core Fields (Required/Always Present) ===
  /** Document title */
  title: string;

  /** List of authors (full names) */
  authors: string[];

  /** Publication year */
  year: number | null;

  /** Digital Object Identifier */
  doi: string | null;

  /** Journal or publication venue */
  journal: string | null;

  /** Tags/keywords associated with document */
  tags: string[];

  // === Extended Fields (Optional) ===

  // Document Type & Abstract
  /** Item type (article, book, conferencePaper, etc.) */
  itemType?: string | null;

  /** Abstract or summary of the document */
  abstract?: string | null;

  // Publication Details
  /** Full publication title (journal name) */
  publicationTitle?: string | null;

  /** Conference name for conference papers */
  conferenceName?: string | null;

  /** Proceedings title for conference papers */
  proceedingsTitle?: string | null;

  /** Publisher name */
  publisher?: string | null;

  /** Publication series */
  series?: string | null;

  /** Edition (for books) */
  edition?: string | null;

  // Volume, Issue, and Pages
  /** Volume number */
  volume?: string | null;

  /** Issue number */
  issue?: string | null;

  /** Page range (e.g., "123-145") */
  pages?: string | null;

  /** Start page */
  startPage?: string | null;

  /** End page */
  endPage?: string | null;

  // Location & Publication Info
  /** Place of publication or conference location */
  place?: string | null;

  /** Publication date (full date string) */
  date?: string | null;

  /** Date accessed (for web resources) */
  accessDate?: string | null;

  // Identifiers
  /** ISBN (for books) */
  isbn?: string | null;

  /** ISSN (for journals) */
  issn?: string | null;

  /** Call number (library catalog) */
  callNumber?: string | null;

  // URLs and Archives
  /** URL to document or resource */
  url?: string | null;

  /** Archive location */
  archiveLocation?: string | null;

  // Language and Rights
  /** Document language */
  language?: string | null;

  /** Copyright or rights information */
  rights?: string | null;

  // Zotero-Specific Fields
  /** Zotero item key */
  zoteroKey?: string | null;

  /** Zotero item version */
  zoteroVersion?: number | null;

  /** Extra field (often contains ISSN or other metadata) */
  extra?: string | null;

  /** Short title */
  shortTitle?: string | null;

  // RIS/BibTeX-Specific Fields
  /** File reference from citation */
  fileReference?: string | null;

  /** File UUID (Mendeley M3 field) */
  fileUuid?: string | null;

  /** Secondary title (RIS T2 field, often conference or book title) */
  secondaryTitle?: string | null;

  // Dates (Zotero metadata tracking)
  /** Date added to Zotero library */
  dateAdded?: string | null;

  /** Date last modified in Zotero */
  dateModified?: string | null;
}

/**
 * Metadata envelope structure stored in database
 * Preserves original raw data while providing normalized fields
 */
export interface MetadataEnvelope {
  /** Source of the metadata */
  source: MetadataSource;

  /** Original raw metadata from source (preserved for fidelity) */
  raw: Record<string, any>;

  /** Normalized fields extracted from raw metadata */
  normalized: NormalizedMetadata;
}

/**
 * Parsed metadata from RIS or BibTeX citation files
 * Intermediate format before conversion to MetadataEnvelope
 * Expanded to include all possible fields from RIS/BibTeX formats
 */
export interface ParsedMetadata {
  /** Document title */
  title: string;

  /** List of authors */
  authors: string[];

  /** Publication year */
  year: number | null;

  /** Digital Object Identifier */
  doi: string | null;

  /** Journal or publication venue */
  journal: string | null;

  /** Keywords/tags */
  tags: string[];

  /** File reference from citation (if present) */
  fileReference: string | null;

  /** File UUID from citation (Mendeley M3 field) */
  fileUuid?: string | null;

  /** Abstract/summary (optional) */
  abstract?: string | null;

  // Extended fields from RIS/BibTeX
  /** Item type (article, book, etc.) */
  itemType?: string | null;

  /** Publisher name */
  publisher?: string | null;

  /** Volume number */
  volume?: string | null;

  /** Issue number */
  issue?: string | null;

  /** Page range */
  pages?: string | null;

  /** Start page */
  startPage?: string | null;

  /** End page */
  endPage?: string | null;

  /** URL */
  url?: string | null;

  /** Language */
  language?: string | null;

  /** Place of publication */
  place?: string | null;

  /** Secondary title (often conference or book title) */
  secondaryTitle?: string | null;

  /** ISBN */
  isbn?: string | null;

  /** ISSN */
  issn?: string | null;

  /** Full date string */
  date?: string | null;

  /** Conference name */
  conferenceName?: string | null;

  /** Proceedings title */
  proceedingsTitle?: string | null;

  /** Series */
  series?: string | null;

  /** Edition */
  edition?: string | null;
}

/**
 * Citation file types supported by the parser
 */
export type CitationFileType = 'ris' | 'bibtex';

/**
 * Result of parsing a citation file
 */
export interface CitationParseResult {
  /** Successfully parsed metadata entries */
  entries: ParsedMetadata[];

  /** Count of entries that failed to parse */
  errorCount: number;

  /** Error messages for failed entries */
  errors: string[];
}

/**
 * Matching statistics for ZIP import processing
 */
export interface MatchingStatistics {
  /** Number of PDFs successfully matched with metadata */
  matchedCount: number;

  /** Number of PDFs without matching metadata */
  unmatchedPdfs: number;

  /** Number of metadata entries without matching PDFs */
  unmatchedMetadata: number;

  /** Total metadata entries found in citation files */
  totalMetadataEntries: number;

  /** Total PDF files found in ZIP */
  totalPdfFiles: number;
}

/**
 * Security limits for citation parsing
 */
export const CITATION_LIMITS = {
  /** Maximum size for citation file (10MB) */
  MAX_FILE_SIZE: 10 * 1024 * 1024,

  /** Maximum number of authors per entry */
  MAX_AUTHORS: 100,

  /** Maximum number of tags per entry */
  MAX_TAGS: 50,

  /** Maximum length for title field */
  MAX_TITLE_LENGTH: 500,

  /** Maximum length for abstract field */
  MAX_ABSTRACT_LENGTH: 5000,

  /** Maximum length for any string field */
  MAX_STRING_LENGTH: 1000,
} as const;
