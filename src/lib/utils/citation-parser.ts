/**
 * Citation Parser for RIS and BibTeX Files
 *
 * Simple, lightweight parsers for RIS and BibTeX formats without external dependencies.
 * Implements filename normalization for PDF matching.
 */

import type {
  ParsedMetadata,
  CitationParseResult,
  CitationFileType,
} from '@/types/metadata';
import { CITATION_LIMITS } from '@/types/metadata';

/**
 * Normalize filename for matching
 * Converts filenames to lowercase, removes extensions and special characters (but keeps hyphens)
 *
 * @param filename - Original filename to normalize
 * @returns Normalized filename for matching (lowercase, alphanumeric + hyphens)
 *
 * @example
 * normalizeFilename("Smith_2020.pdf") // => "smith2020"
 * normalizeFilename("489bb506-6eaa-8f45-6302-7041cdc1287a.pdf") // => "489bb506-6eaa-8f45-6302-7041cdc1287a"
 * normalizeFilename("Nature Paper (2021).pdf") // => "naturepaper2021"
 * normalizeFilename("Jones et al. - Machine Learning.pdf") // => "jonesetalmachinelearning"
 */
export function normalizeFilename(filename: string): string {
  return filename
    .toLowerCase() // Convert to lowercase
    .replace(/\.[^.]+$/, '') // Remove file extension
    .replace(/[_\s().[\]{}]/g, '') // Remove special chars, spaces, underscores, parentheses, brackets (but NOT hyphens)
    .replace(/[^a-z0-9-]/g, '') // Keep only alphanumeric + hyphens
    .trim();
}

/**
 * Sanitize string field to prevent injection and limit length
 *
 * @param value - String value to sanitize
 * @param maxLength - Maximum allowed length
 * @returns Sanitized string
 */
function sanitizeString(value: string | undefined | null, maxLength: number): string {
  if (!value) return '';

  return value
    .trim()
    .substring(0, maxLength) // Truncate to max length
    .replace(/[<>]/g, '') // Remove potential HTML tags
    .replace(/[\x00-\x1F\x7F]/g, ''); // Remove control characters
}

/**
 * Extract filename from file path or URL
 *
 * @param path - File path or URL
 * @returns Extracted filename or null
 *
 * @example
 * extractFilename("/path/to/Smith_2020.pdf") // => "Smith_2020.pdf"
 * extractFilename("file:///C:/Users/docs/paper.pdf") // => "paper.pdf"
 */
function extractFilename(path: string | undefined | null): string | null {
  if (!path) return null;

  // Handle URLs (file://, http://, etc.)
  if (path.includes('://')) {
    const urlMatch = path.match(/\/([^/]+\.pdf)$/i);
    if (urlMatch) return urlMatch[1];
  }

  // Handle file paths (Windows and Unix)
  const pathMatch = path.match(/[/\\]([^/\\]+)$/);
  if (pathMatch) return pathMatch[1];

  // If just a filename already
  if (path.endsWith('.pdf')) return path;

  return null;
}

/**
 * Parse RIS format citation file
 *
 * RIS format consists of tag-value pairs:
 * TY  - Type of reference
 * TI  - Title
 * AU  - Author (multiple)
 * PY  - Publication year
 * DO  - DOI
 * JO  - Journal
 * KW  - Keywords
 * L1  - File path (PDF link)
 * ER  - End of reference
 *
 * @param content - RIS file content as string
 * @returns Parse result with entries and errors
 */
export function parseRISFile(content: string): CitationParseResult {
  const entries: ParsedMetadata[] = [];
  const errors: string[] = [];
  let errorCount = 0;

  try {
    // Split by ER (End of Reference) marker
    const rawEntries = content.split(/\nER\s*-/);

    for (let i = 0; i < rawEntries.length; i++) {
      const rawEntry = rawEntries[i].trim();
      if (!rawEntry || rawEntry.length < 10) continue; // Skip empty entries

      try {
        const entry: Partial<ParsedMetadata> = {
          title: '',
          authors: [],
          year: null,
          doi: null,
          journal: null,
          tags: [],
          fileReference: null,
          fileUuid: null,
          abstract: null,
          // Extended fields
          itemType: null,
          publisher: null,
          volume: null,
          issue: null,
          pages: null,
          startPage: null,
          endPage: null,
          url: null,
          language: null,
          place: null,
          secondaryTitle: null,
          isbn: null,
          issn: null,
          date: null,
        };

        // Parse each line in the entry
        const lines = rawEntry.split('\n');

        for (const line of lines) {
          const match = line.match(/^([A-Z][A-Z0-9])\s*-\s*(.*)$/);
          if (!match) continue;

          const [, tag, value] = match;
          const trimmedValue = value.trim();

          switch (tag) {
            case 'TI': // Title
              entry.title = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_TITLE_LENGTH);
              break;

            case 'T1': // Primary title (alternative)
              if (!entry.title) {
                entry.title = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_TITLE_LENGTH);
              }
              break;

            case 'AU': // Author
            case 'A1': // First author
            case 'A2': // Secondary author
              if (trimmedValue && entry.authors && entry.authors.length < CITATION_LIMITS.MAX_AUTHORS) {
                entry.authors.push(sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH));
              }
              break;

            case 'PY': // Publication year
            case 'Y1': // Primary date
              const yearMatch = trimmedValue.match(/\d{4}/);
              if (yearMatch) {
                entry.year = parseInt(yearMatch[0], 10);
              }
              break;

            case 'DO': // DOI
              entry.doi = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'JO': // Journal
            case 'JF': // Journal full name
            case 'T2': // Secondary title (often journal)
              if (!entry.journal) {
                entry.journal = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              }
              break;

            case 'KW': // Keyword
              if (trimmedValue && entry.tags && entry.tags.length < CITATION_LIMITS.MAX_TAGS) {
                entry.tags.push(sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH));
              }
              break;

            case 'L1': // File link (primary)
            case 'L2': // File link (alternative)
            case 'UR': // URL
              if (!entry.fileReference) {
                const filename = extractFilename(trimmedValue);
                if (filename) {
                  entry.fileReference = sanitizeString(filename, CITATION_LIMITS.MAX_STRING_LENGTH);
                }
              }
              break;

            case 'M3': // Mendeley file UUID
              // Mendeley stores file UUIDs in M3 field
              // Extract UUID pattern (8-4-4-4-12 hex digits)
              const uuidMatch = trimmedValue.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
              if (uuidMatch) {
                entry.fileUuid = sanitizeString(uuidMatch[1].toLowerCase(), CITATION_LIMITS.MAX_STRING_LENGTH);
              }
              break;

            case 'AB': // Abstract
            case 'N2': // Abstract (alternative)
              if (!entry.abstract) {
                entry.abstract = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_ABSTRACT_LENGTH);
              }
              break;

            case 'TY': // Type of reference
              entry.itemType = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'PB': // Publisher
              entry.publisher = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'VL': // Volume
              entry.volume = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'IS': // Issue
              entry.issue = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'SP': // Start page
              entry.startPage = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'EP': // End page
              entry.endPage = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'LA': // Language
              entry.language = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'CY': // Place of publication
              entry.place = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'SN': // ISSN/ISBN
              // Could be ISSN or ISBN, store as both
              const identifier = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              if (identifier.includes('-') && identifier.length >= 8) {
                // Likely ISSN format (1234-5678)
                entry.issn = identifier;
              } else {
                // Likely ISBN
                entry.isbn = identifier;
              }
              break;

            case 'DA': // Date (full date)
              entry.date = sanitizeString(trimmedValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;
          }
        }

        // Combine start and end pages into pages field if both exist
        if (entry.startPage && entry.endPage) {
          entry.pages = `${entry.startPage}-${entry.endPage}`;
        } else if (entry.startPage) {
          entry.pages = entry.startPage;
        }

        // Validate required fields
        if (!entry.title || entry.title.length < 3) {
          errorCount++;
          errors.push(`Entry ${i + 1}: Missing or invalid title`);
          continue;
        }

        // Add successfully parsed entry
        entries.push(entry as ParsedMetadata);
      } catch (error: any) {
        errorCount++;
        errors.push(`Entry ${i + 1}: ${error.message || 'Parse error'}`);
      }
    }
  } catch (error: any) {
    errorCount++;
    errors.push(`Fatal RIS parse error: ${error.message || 'Unknown error'}`);
  }

  return {
    entries,
    errorCount,
    errors,
  };
}

/**
 * Parse BibTeX format citation file
 *
 * BibTeX format example:
 * @article{Smith2020,
 *   title = {Paper Title},
 *   author = {Smith, John and Doe, Jane},
 *   year = {2020},
 *   doi = {10.1234/example},
 *   journal = {Nature},
 *   keywords = {machine learning, AI},
 *   file = {:path/to/Smith_2020.pdf:PDF}
 * }
 *
 * @param content - BibTeX file content as string
 * @returns Parse result with entries and errors
 */
export function parseBibTeXFile(content: string): CitationParseResult {
  const entries: ParsedMetadata[] = [];
  const errors: string[] = [];
  let errorCount = 0;

  try {
    // Match all BibTeX entries: @type{key, fields}
    const entryRegex = /@(\w+)\s*\{\s*([^,]+)\s*,([\s\S]*?)\n\}/g;
    let match;
    let entryIndex = 0;

    while ((match = entryRegex.exec(content)) !== null) {
      entryIndex++;

      try {
        const [, entryType, citationKey, fieldsStr] = match;

        const entry: Partial<ParsedMetadata> = {
          title: '',
          authors: [],
          year: null,
          doi: null,
          journal: null,
          tags: [],
          fileReference: null,
          abstract: null,
          // Extended fields
          itemType: null,
          publisher: null,
          volume: null,
          issue: null,
          pages: null,
          url: null,
          language: null,
          place: null,
          isbn: null,
          issn: null,
          series: null,
          edition: null,
          conferenceName: null,
          proceedingsTitle: null,
        };

        // Parse fields (key = {value} or key = "value")
        const fieldRegex = /(\w+)\s*=\s*\{([^}]*)\}|(\w+)\s*=\s*"([^"]*)"/g;
        let fieldMatch;

        while ((fieldMatch = fieldRegex.exec(fieldsStr)) !== null) {
          const fieldName = (fieldMatch[1] || fieldMatch[3]).toLowerCase();
          const fieldValue = (fieldMatch[2] || fieldMatch[4]).trim();

          // Clean LaTeX formatting
          const cleanValue = fieldValue
            .replace(/\{\\[a-zA-Z]+\s*([^}]*)\}/g, '$1') // Remove LaTeX commands like {\em text}
            .replace(/[{}]/g, '') // Remove remaining braces
            .replace(/~/g, ' ') // Replace non-breaking spaces
            .trim();

          switch (fieldName) {
            case 'title':
              entry.title = sanitizeString(cleanValue, CITATION_LIMITS.MAX_TITLE_LENGTH);
              break;

            case 'author':
              // Split authors by " and "
              const authors = cleanValue
                .split(/ and /i)
                .map((a) => a.trim())
                .filter((a) => a.length > 0)
                .slice(0, CITATION_LIMITS.MAX_AUTHORS)
                .map((a) => sanitizeString(a, CITATION_LIMITS.MAX_STRING_LENGTH));

              entry.authors = authors;
              break;

            case 'year':
              const yearMatch = cleanValue.match(/\d{4}/);
              if (yearMatch) {
                entry.year = parseInt(yearMatch[0], 10);
              }
              break;

            case 'doi':
              entry.doi = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'journal':
            case 'journaltitle':
            case 'booktitle':
              if (!entry.journal) {
                entry.journal = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              }
              break;

            case 'keywords':
              // Split keywords by comma or semicolon
              const keywords = cleanValue
                .split(/[,;]/)
                .map((k) => k.trim())
                .filter((k) => k.length > 0)
                .slice(0, CITATION_LIMITS.MAX_TAGS)
                .map((k) => sanitizeString(k, CITATION_LIMITS.MAX_STRING_LENGTH));

              entry.tags = keywords;
              break;

            case 'file':
              // BibTeX file field format: :path/to/file.pdf:PDF
              const filename = extractFilename(cleanValue);
              if (filename) {
                entry.fileReference = sanitizeString(filename, CITATION_LIMITS.MAX_STRING_LENGTH);
              }
              break;

            case 'abstract':
              entry.abstract = sanitizeString(cleanValue, CITATION_LIMITS.MAX_ABSTRACT_LENGTH);
              break;

            case 'publisher':
              entry.publisher = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'volume':
              entry.volume = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'number':
            case 'issue':
              entry.issue = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'pages':
              entry.pages = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'url':
              entry.url = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'language':
              entry.language = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'address':
              entry.place = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'isbn':
              entry.isbn = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'issn':
              entry.issn = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'series':
              entry.series = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;

            case 'edition':
              entry.edition = sanitizeString(cleanValue, CITATION_LIMITS.MAX_STRING_LENGTH);
              break;
          }
        }

        // Store entry type from BibTeX entry type
        entry.itemType = entryType;

        // Validate required fields
        if (!entry.title || entry.title.length < 3) {
          errorCount++;
          errors.push(`Entry ${entryIndex} (${citationKey}): Missing or invalid title`);
          continue;
        }

        // Add successfully parsed entry
        entries.push(entry as ParsedMetadata);
      } catch (error: any) {
        errorCount++;
        errors.push(`Entry ${entryIndex}: ${error.message || 'Parse error'}`);
      }
    }
  } catch (error: any) {
    errorCount++;
    errors.push(`Fatal BibTeX parse error: ${error.message || 'Unknown error'}`);
  }

  return {
    entries,
    errorCount,
    errors,
  };
}

/**
 * Parse citation file based on type
 *
 * @param content - Citation file content
 * @param type - Citation file type (ris or bibtex)
 * @returns Parse result with entries and errors
 */
export function parseCitationFile(content: string, type: CitationFileType): CitationParseResult {
  // Validate file size
  if (content.length > CITATION_LIMITS.MAX_FILE_SIZE) {
    return {
      entries: [],
      errorCount: 1,
      errors: [`File too large: ${content.length} bytes (max ${CITATION_LIMITS.MAX_FILE_SIZE})`],
    };
  }

  // Parse based on type
  if (type === 'ris') {
    return parseRISFile(content);
  } else if (type === 'bibtex') {
    return parseBibTeXFile(content);
  } else {
    return {
      entries: [],
      errorCount: 1,
      errors: [`Unknown citation file type: ${type}`],
    };
  }
}
