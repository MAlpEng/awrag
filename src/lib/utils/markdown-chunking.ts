/**
 * Markdown-aware chunking that preserves document structure
 * Splits on headers and paragraph breaks while maintaining section context
 */

export type ChunkKind = 'text' | 'table' | 'code' | 'heading' | 'list' | 'image';

export interface MarkdownChunk {
  text: string;
  metadata: {
    sectionHeader?: string;
    section?: string;
    page?: number | null;
    kind?: ChunkKind;
  };
}

// The PDF converter emits `<!-- page: N -->` before each page so a chunk can
// carry its source page. Markers are stripped here and never reach chunk text.
const PAGE_MARKER_RE = /^<!--\s*page:\s*(\d+)\s*-->$/;
const CODE_FENCE_RE = /^\s*(```|~~~)/;
const TABLE_ROW_RE = /^\s*\|/;
const HEADING_RE = /^#{1,6}\s/;
const LIST_RE = /^\s*(?:[-*+]\s|\d+\.\s)/;
const IMAGE_RE = /^\s*!\[[^\]]*\]\([^)]*\)/;

interface ContentLine {
  text: string;
  page: number | null;
}

interface Block {
  kind: ChunkKind;
  lines: ContentLine[];
}

const SKIP_SECTION_HEADERS = new Set([
  'references', 'bibliography', 'works cited',
  'further reading', 'acknowledgements', 'acknowledgments',
  'literature', 'credit authorship contribution statement',
  // German papers arrive with German headings; `7. Bibliographie` is the same
  // back matter as `6 References`.
  'bibliographie', 'literaturverzeichnis',
  // Varianten, die echte Papers tatsaechlich drucken. Exakt gelistet statt als
  // Praefix-Match, damit Abschnitte wie "Reference Architecture" erhalten bleiben.
  'references cited', 'literature cited', 'references and notes',
  'bibliography and references', 'reference list', 'references list',
  'literaturverzeichnis und quellen', 'quellenverzeichnis'
]);

// PDF headings almost always arrive numbered (`6 References`, `7. Bibliographie`,
// `6.1 References`, `IV. References`). The numbering is dropped before the
// comparison so it cannot hide a back-matter section from the skip list.
const LEADING_NUMBERING_RE = /^(?:\d+(?:\.\d+)*\.?|[ivxlcdm]+[.)]|[a-z][.)])\s+/i;
const TRAILING_PUNCTUATION_RE = /[\s:.\-–—]+$/;

function stripMarkdownFormatting(text: string): string {
  return text.replace(/\*{1,2}|_{1,2}/g, '').trim();
}

/**
 * Reduces a section path to the label of its last segment, without markdown
 * emphasis, leading numbering or trailing punctuation:
 * `**Paper** > **6 References**` → `references`.
 */
function lastSectionLabel(header: string): string {
  const lastSegment = header.split('>').pop() ?? '';
  const plain = stripMarkdownFormatting(lastSegment).toLowerCase().trim();
  return plain.replace(LEADING_NUMBERING_RE, '').replace(TRAILING_PUNCTUATION_RE, '').trim();
}

/**
 * Back matter (reference lists, bibliographies, acknowledgements) is dropped by
 * default because its citation lines outrank real answers in top-k retrieval.
 * `AWRAG_DROP_REFERENCES=false` keeps those sections for citation workloads
 * ("which works does this paper cite"). Read per call, so one process can ingest
 * with either setting and tests can flip it.
 */
function shouldDropReferenceSections(): boolean {
  return process.env.AWRAG_DROP_REFERENCES !== 'false';
}

function isSkippedSection(header: string): boolean {
  return SKIP_SECTION_HEADERS.has(lastSectionLabel(header));
}

function isTableRow(text: string): boolean {
  return TABLE_ROW_RE.test(text);
}

function isHeaderLine(text: string): boolean {
  return HEADING_RE.test(text);
}

function isCodeFence(text: string): boolean {
  return CODE_FENCE_RE.test(text);
}

function nextNonBlankText(lines: string[], from: number): string | undefined {
  for (let i = from; i < lines.length; i++) {
    if (lines[i].trim() !== '') return lines[i];
  }
  return undefined;
}

function nextNonBlankContentLine(lines: ContentLine[], from: number): ContentLine | undefined {
  const index = nextNonBlankIndex(lines, from);
  return index === -1 ? undefined : lines[index];
}

function nextNonBlankIndex(lines: ContentLine[], from: number): number {
  for (let i = from; i < lines.length; i++) {
    if (lines[i].text.trim() !== '') return i;
  }
  return -1;
}

/**
 * Splits markdown text into chunks based on headers and paragraph breaks
 * @param markdown - The markdown content to chunk
 * @returns Array of chunks with text, section and page metadata
 */
export function chunkMarkdownByHeaders(markdown: string): MarkdownChunk[] {
  if (!markdown || !markdown.trim()) {
    return [];
  }

  const chunks: MarkdownChunk[] = [];
  const lines = markdown.split('\n');
  const headerStack: { level: number; text: string }[] = [];
  let currentHeader: string | undefined = undefined;
  let currentContent: ContentLine[] = [];
  let currentPage: number | null = null;
  let inCodeFence = false;
  let inTable = false;

  const flushSection = () => {
    if (currentContent.length === 0) return;
    if (currentHeader && shouldDropReferenceSections() && isSkippedSection(currentHeader)) {
      return;
    }
    createChunksFromContent(currentContent, currentHeader, chunks);
  };

  // Process each line to identify headers and content
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // Page markers only move the page cursor; they are never chunk content.
    const pageMatch = line.match(PAGE_MARKER_RE);
    if (pageMatch) {
      currentPage = Number(pageMatch[1]);
      continue;
    }

    // Inside a code fence nothing is a section header.
    if (inCodeFence) {
      currentContent.push({ text: line, page: currentPage });
      if (isCodeFence(line)) inCodeFence = false;
      continue;
    }

    // Inside a table block a `##` line is table content, not a header.
    if (inTable) {
      if (isTableRow(line)) {
        currentContent.push({ text: line, page: currentPage });
        continue;
      }
      if (line.trim() === '') {
        const next = nextNonBlankText(lines, i + 1);
        if (next && isTableRow(next)) {
          currentContent.push({ text: line, page: currentPage });
          continue;
        }
        inTable = false;
        currentContent.push({ text: line, page: currentPage });
        continue;
      }
      if (isHeaderLine(line)) {
        currentContent.push({ text: line, page: currentPage });
        continue;
      }
      inTable = false;
    }

    if (isCodeFence(line)) {
      inCodeFence = true;
      currentContent.push({ text: line, page: currentPage });
      continue;
    }

    if (isTableRow(line) && i + 1 < lines.length && isTableRow(lines[i + 1])) {
      inTable = true;
      currentContent.push({ text: line, page: currentPage });
      continue;
    }

    // Check if line is a header (starts with # followed by space)
    const headerMatch = line.match(/^(#{1,})\s+(.+)$/);

    if (headerMatch) {
      // Save previous section if it exists
      flushSection();

      const level = headerMatch[1].length;
      const headerText = headerMatch[2].trim();

      while (headerStack.length > 0 && headerStack[headerStack.length - 1].level >= level) {
        headerStack.pop();
      }
      headerStack.push({ level, text: headerText });

      currentHeader = headerStack.map(h => h.text).join(' > ');
      // The header line stays part of the section content: alone it becomes a
      // heading chunk, next to text it stays the chunk's first line.
      currentContent = [{ text: line, page: currentPage }];
    } else {
      // Add non-header line to current content, remembering the page it sits on
      currentContent.push({ text: line, page: currentPage });
    }
  }

  // Handle the last section
  flushSection();

  return chunks;
}

/**
 * Chooses the kind of the block that carries a header line which is directly
 * followed by content (no blank line in between).
 */
function blockStartKind(line: string, next: string | undefined): ChunkKind {
  // A heading directly above a table or code fence stays its own block; those
  // blocks must not start with a non-table/non-code line.
  if (isCodeFence(line)) return 'heading';
  if (isTableRow(line) && next !== undefined && isTableRow(next)) return 'heading';
  if (LIST_RE.test(line)) return 'list';
  if (IMAGE_RE.test(line)) return 'image';
  if (isHeaderLine(line)) return 'heading';
  return 'text';
}

/**
 * Turns the lines of one section into blocks of a single kind. Consecutive
 * lines of the same kind form a block; a blank line ends text/list/image
 * blocks but belongs to table and code blocks.
 */
function buildBlocks(lines: ContentLine[]): Block[] {
  const blocks: Block[] = [];
  let current: Block | null = null;
  let inCodeFence = false;
  let inTable = false;
  let i = 0;

  const flush = () => {
    if (current && current.lines.length > 0) blocks.push(current);
    current = null;
  };

  const add = (kind: ChunkKind, line: ContentLine) => {
    if (!current || current.kind !== kind) {
      flush();
      current = { kind, lines: [] };
    }
    current.lines.push(line);
  };

  const currentKind = (): ChunkKind | null => (current ? current.kind : null);

  while (i < lines.length) {
    const line = lines[i];
    const text = line.text;

    if (inCodeFence) {
      add('code', line);
      if (isCodeFence(text)) inCodeFence = false;
      i++;
      continue;
    }

    if (inTable) {
      if (isTableRow(text)) {
        add('table', line);
        i++;
        continue;
      }
      if (text.trim() === '') {
        const next = nextNonBlankContentLine(lines, i + 1);
        if (next && isTableRow(next.text)) {
          add('table', line);
          i++;
          continue;
        }
        inTable = false;
        flush();
        i++;
        continue;
      }
      if (isHeaderLine(text)) {
        add('table', line);
        i++;
        continue;
      }
      inTable = false;
    }

    if (text.trim() === '') {
      // A blank line separates paragraphs but is not a block boundary: text,
      // list and image blocks continue when the next non-blank line has the
      // same kind. Edge blanks fall away when the block is trimmed on emit.
      const activeKind = currentKind();
      if (activeKind === 'text' || activeKind === 'list' || activeKind === 'image') {
        const nextIndex = nextNonBlankIndex(lines, i + 1);
        if (nextIndex !== -1) {
          const nextKind = blockStartKind(lines[nextIndex].text, lines[nextIndex + 1]?.text);
          if (nextKind === activeKind) {
            add(activeKind, line);
            i++;
            continue;
          }
        }
      }
      flush();
      i++;
      continue;
    }

    if (isCodeFence(text)) {
      add('code', line);
      inCodeFence = true;
      i++;
      continue;
    }

    if (isTableRow(text) && i + 1 < lines.length && isTableRow(lines[i + 1].text)) {
      add('table', line);
      inTable = true;
      i++;
      continue;
    }

    if (isHeaderLine(text)) {
      const headingLines: ContentLine[] = [];
      while (i < lines.length && isHeaderLine(lines[i].text)) {
        headingLines.push(lines[i]);
        i++;
      }
      // A heading is only its own chunk when the section has no content left.
      // Otherwise it moves into the following block and takes that block's kind.
      const nextIndex = nextNonBlankIndex(lines, i);
      if (nextIndex === -1) {
        for (const headingLine of headingLines) add('heading', headingLine);
      } else {
        const kind = blockStartKind(lines[nextIndex].text, lines[nextIndex + 1]?.text);
        for (const headingLine of headingLines) add(kind, headingLine);
        while (i < nextIndex) {
          add(kind, lines[i]);
          i++;
        }
      }
      continue;
    }

    if (LIST_RE.test(text)) {
      add('list', line);
      i++;
      continue;
    }

    if (IMAGE_RE.test(text)) {
      add('image', line);
      i++;
      continue;
    }

    add('text', line);
    i++;
  }

  flush();
  return blocks;
}

function groupByPage(lines: ContentLine[]): { page: number | null; lines: ContentLine[] }[] {
  const groups: { page: number | null; lines: ContentLine[] }[] = [];
  for (const line of lines) {
    const last = groups[groups.length - 1];
    if (last && last.page === line.page) {
      last.lines.push(line);
    } else {
      groups.push({ page: line.page, lines: [line] });
    }
  }
  return groups;
}

function makeChunk(body: string, header: string | undefined, page: number | null, kind: ChunkKind): MarkdownChunk {
  const contextLine = header ? `## ${header}` : null;
  const text = contextLine && !body.startsWith(contextLine) ? `${contextLine}\n${body}` : body;
  return {
    text,
    metadata: { sectionHeader: header, section: header, page, kind }
  };
}

/**
 * Creates chunks from content, splitting by page and paragraphs if needed
 * @param contentLines - Lines of one section, each tagged with its page
 * @param header - The section header for this content
 * @param chunks - The array to add chunks to
 */
function createChunksFromContent(
  contentLines: ContentLine[],
  header: string | undefined,
  chunks: MarkdownChunk[]
) {
  for (const block of buildBlocks(contentLines)) {
    if (block.kind === 'table') {
      // Tables are never torn at a page marker and keep the page of their first row.
      pushTableBlock(block, header, chunks);
      continue;
    }
    // Other chunks must not span a page boundary, otherwise the page would lie.
    for (const group of groupByPage(block.lines)) {
      pushChunks(group.lines.map(l => l.text).join('\n'), header, group.page, block.kind, chunks);
    }
  }
}

/**
 * Cleans content and splits it at paragraph boundaries when it is too large
 */
function pushChunks(
  content: string,
  header: string | undefined,
  page: number | null,
  kind: ChunkKind,
  chunks: MarkdownChunk[]
) {
  const cleanedContent = content
    .replace(/\n\n+/g, '\n\n') // Normalize multiple blank lines
    .trim();

  if (!cleanedContent) return;

  if (cleanedContent.length <= 2000) {
    chunks.push(makeChunk(cleanedContent, header, page, kind));
    return;
  }

  // For larger content, split at paragraph boundaries
  const paragraphs = cleanedContent.split('\n\n');
  let currentChunk = '';

  for (const paragraph of paragraphs) {
    const paragraphWithBreak = paragraph + '\n\n';

    if (currentChunk.length + paragraphWithBreak.length > 2000 && currentChunk.length > 0) {
      chunks.push(makeChunk(currentChunk.trim(), header, page, kind));
      currentChunk = paragraphWithBreak;
    } else {
      currentChunk += paragraphWithBreak;
    }
  }

  if (currentChunk.length > 0) {
    chunks.push(makeChunk(currentChunk.trim(), header, page, kind));
  }
}

/**
 * Emits a table block as one chunk up to 4000 chars. Longer tables split only
 * at lines and repeat the header + separator row in every part.
 */
function pushTableBlock(block: Block, header: string | undefined, chunks: MarkdownChunk[]) {
  const page = block.lines[0]?.page ?? null;
  const body = block.lines.map(l => l.text).join('\n').trim();

  if (!body) return;

  if (body.length <= 4000) {
    chunks.push(makeChunk(body, header, page, 'table'));
    return;
  }

  const allLines = body.split('\n');
  let tableStart = -1;
  for (let i = 0; i + 1 < allLines.length; i++) {
    if (isTableRow(allLines[i]) && isTableRow(allLines[i + 1])) {
      tableStart = i;
      break;
    }
  }

  if (tableStart === -1) {
    chunks.push(makeChunk(body, header, page, 'table'));
    return;
  }

  const prelude = allLines.slice(0, tableStart);
  const tableHead = allLines.slice(tableStart, tableStart + 2);
  const dataLines = allLines.slice(tableStart + 2);

  const parts: string[][] = [];
  let currentLines: string[] = [...prelude, ...tableHead];
  let hasData = false;

  for (const line of dataLines) {
    const candidate = [...currentLines, line].join('\n');
    if (hasData && candidate.length > 4000) {
      parts.push(currentLines);
      currentLines = [...tableHead, line];
    } else {
      currentLines.push(line);
    }
    hasData = true;
  }
  parts.push(currentLines);

  for (const part of parts) {
    chunks.push(makeChunk(part.join('\n').trim(), header, page, 'table'));
  }
}
