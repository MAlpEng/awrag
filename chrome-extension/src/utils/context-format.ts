import type { RAGBoxSearchResult } from '../types';

/**
 * Context formatting for the answer prompt (format v2).
 *
 * The shape follows Anthropic Citations and OpenAI file_search in the one point
 * that matters here: metadata is separated from citable text and every citable
 * unit carries an explicit id. Similarity/rerank scores are control information
 * for retrieval, not content for the model, so they are not serialised at all.
 *
 * Pure module on purpose: no browser APIs, so the format can be tested with
 * node/tsx without booting the extension.
 */

export interface ContextPassage {
  content: string;
  /** 1-based page number, only when the chunk carries one. */
  page?: number;
  /** Section heading, only when the chunk carries one. */
  section?: string;
}

export interface ContextDocument {
  title: string;
  project?: string;
  passages: ContextPassage[];
}

const XML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

/** Escape a value for a double-quoted XML attribute. */
export function escapeXmlAttr(value: string): string {
  return value.replace(/[&<>"]/g, (ch) => XML_ESCAPES[ch] ?? ch);
}

function attr(name: string, value: string | number | undefined | null): string {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'number' ? String(value) : value.trim();
  if (!text) return '';
  return ` ${name}="${escapeXmlAttr(text)}"`;
}

function chunkPage(chunk: Record<string, unknown>): number | undefined {
  const raw = chunk.page ?? chunk.page_number;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) return Number(raw.trim());
  return undefined;
}

function chunkSection(chunk: Record<string, unknown>): string | undefined {
  const raw = chunk.section ?? chunk.heading;
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  return undefined;
}

/** Search results -> documents with passages, in delivery order. */
export function toContextDocuments(results: RAGBoxSearchResult[] | undefined): ContextDocument[] {
  return (results ?? []).map((result) => ({
    title: result.document_name || 'Unknown Document',
    project: result.project_name || undefined,
    passages: (result.matching_chunks ?? []).map((chunk) => ({
      content: chunk.content ?? '',
      page: chunkPage(chunk as unknown as Record<string, unknown>),
      section: chunkSection(chunk as unknown as Record<string, unknown>),
    })),
  }));
}

/**
 * Render documents as the `<documents>` block handed to the model.
 *
 * ids are 1-based: document `1` has passages `1-1`, `1-2`, … The model copies
 * these ids as citations, so they must stay stable for the whole request.
 * An empty corpus renders `<documents/>`, never a prose placeholder that could
 * be quoted back as a fact.
 */
export function buildContext(documents: ContextDocument[] | undefined): string {
  const docs = (documents ?? []).filter((doc) => doc);
  if (docs.length === 0) return '<documents/>';

  const lines: string[] = ['<documents>'];
  docs.forEach((doc, docIndex) => {
    const id = docIndex + 1;
    const open =
      `<document id="${id}"` +
      attr('title', doc.title) +
      attr('project', doc.project) +
      attr('chunks', doc.passages.length) +
      '>';
    lines.push(open);
    doc.passages.forEach((passage, passageIndex) => {
      const passageId = `${id}-${passageIndex + 1}`;
      lines.push(
        `<passage id="${passageId}"` + attr('page', passage.page) + attr('section', passage.section) + '>'
      );
      // Chunk text stays byte-identical: it is the only citable content.
      lines.push(passage.content);
      lines.push('</passage>');
    });
    lines.push('</document>');
  });
  lines.push('</documents>');
  return lines.join('\n');
}

/** Convenience wrapper for the extension call site. */
export function formatDocumentsContext(results: RAGBoxSearchResult[] | undefined): string {
  return buildContext(toContextDocuments(results));
}
