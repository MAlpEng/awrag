/**
 * Metadata Enrichment Service
 *
 * Post-ingestion metadata enrichment for documents.
 * Separates metadata matching from document upload pipeline.
 *
 * Architecture:
 * - Phase 1: Documents uploaded with metadata: null
 * - Phase 2: This service matches and updates metadata
 */

import { createClient } from '@/lib/supabase/server';
import type { ParsedMetadata, MetadataEnvelope, CitationFileType } from '@/types/metadata';
import { parseCitationFile, normalizeFilename } from '@/lib/utils/citation-parser';
import AdmZip from 'adm-zip';

/**
 * Clean metadata by removing null/undefined/empty values
 * Matches Edge Function "omit-if-not-found" policy
 *
 * @param obj - Metadata object to clean
 * @returns Cleaned metadata object without null/undefined/empty values
 */
export function cleanMetadata(obj: any): any {
  return Object.fromEntries(
    Object.entries(obj).filter(([_, value]) =>
      value != null && value !== ''
    )
  );
}

/**
 * Enrichment statistics
 */
export interface EnrichmentStats {
  matchedCount: number;
  unmatchedMetadata: number;
}

/**
 * Extract title from document summary
 *
 * Summary format: "**Document Title:** Title text here\n\n**Document Type:**..."
 *
 * @param summary - Document summary text
 * @returns Extracted title or null if not found
 */
function extractTitleFromSummary(summary: string | null): string | null {
  if (!summary) return null;

  // Look for "**Document Title:** " pattern
  const titleMatch = summary.match(/\*\*Document Title:\*\*\s*(.+?)(?:\n|$)/);

  if (titleMatch && titleMatch[1]) {
    return titleMatch[1].trim();
  }

  return null;
}

/**
 * Find documents with summaries for title-based matching
 *
 * @param userId - User ID for filtering
 * @param projectId - Project ID for filtering
 * @returns Documents with summaries (for title extraction)
 */
export async function getDocumentsWithSummaries(
  userId: string,
  projectId: string
): Promise<Array<{
  id: string;
  filename: string;
  document_summary: string | null;
  metadata: any;  // JSONB column with normalized.title
}>> {
  const supabase = await createClient();

  const { data: documents, error } = await supabase
    .from('documents')
    .select('id, filename, document_summary, metadata')
    .eq('user_id', userId)
    .eq('project_id', projectId)
    .or('metadata.is.null,metadata->>source.eq.summary_extraction');  // Get documents without metadata OR with extracted metadata

  if (error) {
    console.error('Error fetching documents with summaries:', error);
    return [];
  }

  return documents || [];
}

/**
 * Find document by matching RIS title against metadata or summary title
 *
 * @param risTitle - Title from RIS entry
 * @param documents - Documents with summaries and metadata
 * @returns Document ID if match found, null otherwise
 */
function findDocumentByTitle(
  risTitle: string,
  documents: Array<{ id: string; filename: string; document_summary: string | null; metadata: any }>
): { id: string; filename: string } | null {

  for (const doc of documents) {
    // Try metadata column first (Task #417 format - new documents)
    const metadataTitle = doc.metadata?.normalized?.title;

    if (metadataTitle && metadataTitle.trim().toLowerCase() === risTitle.trim().toLowerCase()) {
      return { id: doc.id, filename: doc.filename };
    }

    // Fallback to summary extraction for old documents (pre-Task #417)
    const summaryTitle = extractTitleFromSummary(doc.document_summary);

    if (summaryTitle && summaryTitle.trim().toLowerCase() === risTitle.trim().toLowerCase()) {
      return { id: doc.id, filename: doc.filename };
    }
  }

  return null;
}

/**
 * Build MetadataEnvelope from ParsedMetadata
 *
 * @param metadata - Parsed metadata from citation file
 * @param source - Citation file type
 * @returns MetadataEnvelope for database storage
 */
export function buildMetadataEnvelope(
  metadata: ParsedMetadata,
  source: CitationFileType
): MetadataEnvelope {
  return {
    source,
    raw: metadata,
    normalized: cleanMetadata(metadata)
  };
}

/**
 * Update document with metadata envelope
 *
 * @param documentId - Document ID to update
 * @param parsedMetadata - Parsed metadata from citation file
 * @param source - Citation file type
 */
export async function updateDocumentMetadata(
  documentId: string,
  parsedMetadata: ParsedMetadata,
  source: CitationFileType
): Promise<void> {
  const supabase = await createClient();

  const metadataEnvelope = buildMetadataEnvelope(parsedMetadata, source);

  const { error } = await supabase
    .from('documents')
    .update({ metadata: metadataEnvelope })
    .eq('id', documentId);

  if (error) {
    throw new Error(`Failed to update document metadata: ${error.message}`);
  }
}

/**
 * Parse citation files from ZIP buffer
 *
 * Extracts RIS/BibTeX files from ZIP and builds metadata map.
 * Uses dual-key matching: UUID (primary) and filename (fallback).
 *
 * @param zipBuffer - ZIP file buffer
 * @returns Map of normalized keys to metadata entries
 */
export async function parseCitationFilesFromZip(
  zipBuffer: Buffer
): Promise<Map<string, { metadata: ParsedMetadata; source: CitationFileType }>> {
  const metadataMap = new Map<string, { metadata: ParsedMetadata; source: CitationFileType }>();

  try {
    const zip = new AdmZip(zipBuffer);
    const zipEntries = zip.getEntries();

    // Find citation files (RIS or BibTeX)
    const citationFiles = zipEntries.filter(entry =>
      !entry.isDirectory &&
      (entry.entryName.toLowerCase().endsWith('.ris') || entry.entryName.toLowerCase().endsWith('.bib'))
    );

    console.log(`📚 Found ${citationFiles.length} citation file(s) in ZIP`);

    // Parse each citation file
    for (const citationEntry of citationFiles) {
      const citationFileName = citationEntry.entryName.split('/').pop() || citationEntry.entryName;
      const fileExtension = citationFileName.toLowerCase().endsWith('.ris') ? 'ris' : 'bibtex';

      try {
        console.log(`  📖 Parsing ${citationFileName} (${fileExtension})...`);

        // Extract citation file content
        const citationBuffer = citationEntry.getData();
        const citationContent = citationBuffer.toString('utf-8');

        // Parse citation file
        const parseResult = parseCitationFile(citationContent, fileExtension as CitationFileType);

        console.log(`     ✅ Parsed ${parseResult.entries.length} entries (${parseResult.errorCount} errors)`);

        if (parseResult.errors.length > 0) {
          console.log(`     ⚠️  Errors: ${parseResult.errors.slice(0, 3).join(', ')}`);
        }

        // Build metadata map from parsed entries
        for (const entry of parseResult.entries) {
          const metadataValue = {
            metadata: entry,
            source: fileExtension as CitationFileType
          };

          // PRIMARY KEY: UUID-based matching (Mendeley M3 field)
          if (entry.fileUuid) {
            const normalizedUuid = normalizeFilename(entry.fileUuid);
            metadataMap.set(normalizedUuid, metadataValue);
          }

          // FALLBACK KEY: Filename-based matching
          let normalizedFilenameKey: string;
          if (entry.fileReference) {
            // Use file reference from citation
            normalizedFilenameKey = normalizeFilename(entry.fileReference);
          } else {
            // Fallback to normalized title
            normalizedFilenameKey = normalizeFilename(entry.title);
          }

          // Store in map (last entry wins if duplicate keys)
          if (!metadataMap.has(normalizedFilenameKey)) {
            metadataMap.set(normalizedFilenameKey, metadataValue);
          }
        }
      } catch (error: any) {
        console.error(`  ❌ Failed to parse ${citationFileName}:`, error.message);
      }
    }

    console.log(`✅ Built metadata map with ${metadataMap.size} unique entries`);

  } catch (error: any) {
    console.error('Failed to parse citation files from ZIP:', error);
    throw error;
  }

  return metadataMap;
}

/**
 * Enrich documents with metadata from ZIP
 *
 * Phase 2 of ZIP import: matches documents to metadata and updates.
 *
 * @param zipBuffer - ZIP file buffer
 * @param userId - User ID
 * @param projectId - Project ID
 * @returns Enrichment statistics
 */
export async function enrichDocumentsWithMetadata(
  zipBuffer: Buffer,
  userId: string,
  projectId: string
): Promise<EnrichmentStats> {
  console.log('\n📋 Phase 2: Metadata Enrichment (Title Matching)');

  // Parse citation files from ZIP
  const metadataMap = await parseCitationFilesFromZip(zipBuffer);

  // Extract metadata entries from map (ignore normalized keys)
  const metadataEntries = Array.from(metadataMap.values());

  console.log(`✅ Parsed ${metadataEntries.length} metadata entries from citation files`);

  // Fetch documents with summaries (metadata IS NULL)
  const docsWithSummaries = await getDocumentsWithSummaries(userId, projectId);

  // Match by title ONLY
  let matchedCount = 0;
  let unmatchedCount = 0;

  for (const { metadata, source } of metadataEntries) {
    try {
      const doc = findDocumentByTitle(metadata.title, docsWithSummaries);

      if (doc) {
        await updateDocumentMetadata(doc.id, metadata, source);
        console.log(`  ✅ Matched: ${doc.filename}`);
        console.log(`     Title: "${metadata.title}"`);
        matchedCount++;
      } else {
        console.log(`  ⏭️  No match: ${metadata.title.substring(0, 50)}...`);
        unmatchedCount++;
      }
    } catch (error: any) {
      console.error(`  ❌ Failed to match by title:`, error.message);
      unmatchedCount++;
    }
  }

  console.log(`\n✅ Enrichment complete: ${matchedCount} matched, ${unmatchedCount} unmatched`);

  return { matchedCount, unmatchedMetadata: unmatchedCount };
}
