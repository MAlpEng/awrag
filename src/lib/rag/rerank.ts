/**
 * Listwise Rerank als reines Modul im App-Prozess.
 *
 * Portiert aus `supabase/functions/ragbox-rerank/index.ts` (Karte 3/8,
 * `docs/specs/edge-functions-abbau.md` §4 D2 + §5). Der Port ist
 * **verhaltensneutral**: System-Prompt, Prompt-Builder, Kandidaten-Pool
 * (`MAX_DOCUMENTS` / `MAX_DOC_CHARS` / `MAX_TOTAL_CHARS`), JSON-Reparatur und
 * die Rückgabeform sind aus der Edge Function übernommen; getauscht ist nur der
 * Transport (HTTP-Selbstaufruf -> `src/lib/ai/provider.ts`).
 *
 * Unterschiede zur Edge Function, absichtlich und ohne Verhaltenswirkung:
 * - Keine Auth: der Aufruf kommt aus dem eigenen Prozess, nicht von außen.
 *   (Die alte Edge Function ließ nur den Service-Role-Key durch; der Aufrufer
 *   hier ist derselbe Prozess, der ihn heute schon schickt.)
 * - Kein `serve()`-Handler, kein CORS, keine Supabase-Client-Instanz.
 * - Ein `fallback`-Lauf wird geloggt statt als HTTP-200-Body verpackt; die
 *   Rückgabeform `{ order, fallback, model, usage, error? }` bleibt gleich,
 *   damit der Aufrufer ohne Nachbau vergleichen kann (`evals/rerank-parity-*`).
 *
 * Fehlerverhalten (Vertrag §7, Karte 3): der Rerank scheitert **nie** nach
 * außen. Jeder Fehler (Timeout, Provider-Fehler, unbrauchbares JSON, fehlendes
 * `order`-Array) endet in `fallback: true` mit Retrieval-Reihenfolge und
 * `score 0`; der Aufrufer behält dann seine RRF-Reihenfolge.
 *
 * Kein `next/server`-Import: das Modul ist ohne Next-Boot testbar.
 */

import { chatCompletion } from '@/lib/ai/provider';

const MAX_DOCUMENTS = 40;
const MAX_DOC_CHARS = 1500;
const MAX_TOTAL_CHARS = 30000;
const MAX_QUERY_CHARS = 1000;
/**
 * 20 s statt der 25 s der Edge Function. Bewusste Kuerzung (gemessen 20.12.2026:
 * `[RERANK] n=30 ms=1045`, also rund 1 s; der Puffer bleibt fuer kalte Prozesse).
 * Die Route hatte vor dem Umbau **keinen** eigenen Abort - der wirksame Deckel war
 * die 25 s der Function. Das ist die einzige Zahl, die der Port verschaerft hat.
 */
const REQUEST_TIMEOUT_MS = 20000;

const SYSTEM_PROMPT = `You are a relevance ranker for a retrieval-augmented generation system.
Task: score every document by how relevant it is to the user's query.
Output ONLY JSON of the form {"order":[{"id":"<id>","score":0.0}]}.
Include every id exactly once. score must be between 0 and 1.
Sort the order by score in descending order, most relevant first.
No explanations, no markdown, no text before or after the JSON.`;

export interface RerankCandidate {
  id: string;
  text: string;
}

interface PreparedDocument {
  id: string;
  text: string;
}

export interface RerankEntry {
  id: string;
  score: number;
}

export interface RerankResult {
  /** Beste Bewertung zuerst; enthält bei `fallback: true` die Eingabereihenfolge mit Score 0. */
  order: RerankEntry[];
  fallback: boolean;
  model: string | null;
  usage: { prompt_tokens: number; completion_tokens: number } | null;
  /** Nur bei `fallback: true`: kurze Ursache (max. 200 Zeichen, ohne Prompt-Inhalte). */
  error?: string;
}

function fallbackOrder(documents: PreparedDocument[]): RerankEntry[] {
  return documents.map((doc) => ({ id: doc.id, score: 0 }));
}

function shortError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.slice(0, 200);
}

function buildUserPrompt(query: string, documents: PreparedDocument[]): string {
  const documentList = documents
    .map((doc, index) => `${index + 1}. <${doc.id}> ${doc.text}`)
    .join('\n');

  return `Query:\n${query}\n\nDocuments:\n${documentList}`;
}

function cleanJsonResponse(text: string): string {
  let cleaned = text.trim();

  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/```json\s*/g, '');
  }
  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/```\s*/g, '');
  }
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.replace(/\s*```$/g, '');
  }

  return cleaned.trim();
}

/**
 * Repairs JSON containing unescaped double quotes inside string values.
 * LLM often emits:   "keyword_query": "awRAG.io Funktionsweise "Probleme loesen" Nutzer"
 * Which becomes:      "keyword_query": "awRAG.io Funktionsweise \"Probleme loesen\" Nutzer"
 *
 * Strategy: one pass state machine over the whole text (works for pretty-printed
 * and single-line JSON alike). While inside a string, a quote is the real closer
 * only if the next non-whitespace character is structural (`,` `}` `]` `:` or end
 * of input); any other quote is a bare quote and gets escaped. Backslash runs are
 * tracked so an already-escaped \" is never double-escaped.
 */
function repairUnescapedQuotes(jsonText: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < jsonText.length; i++) {
    const ch = jsonText[i];

    if (!inString) {
      out += ch;
      if (ch === '"') {
        inString = true;
        escaped = false;
      }
      continue;
    }

    if (escaped) {
      // Previous char was a backslash, so this char is already escaped.
      out += ch;
      escaped = false;
      continue;
    }

    if (ch === '\\') {
      out += ch;
      escaped = true;
      continue;
    }

    if (ch === '"') {
      let j = i + 1;
      while (j < jsonText.length && /\s/.test(jsonText[j])) j++;
      const next = j < jsonText.length ? jsonText[j] : '';
      const isCloser =
        next === '' || next === ',' || next === '}' || next === ']' || next === ':';

      if (isCloser) {
        out += ch;
        inString = false;
      } else {
        out += '\\"';
      }
      continue;
    }

    out += ch;
  }

  return out;
}

function tryParseJson(text: string): { ok: true; value: any } | { ok: false; error: string } {
  const cleaned = cleanJsonResponse(text);

  try {
    return { ok: true, value: JSON.parse(cleaned) };
  } catch {
    const repaired = repairUnescapedQuotes(cleaned);
    try {
      const value = JSON.parse(repaired);
      return { ok: true, value };
    } catch (repairError) {
      return { ok: false, error: (repairError as Error).message };
    }
  }
}

function normalizeOrder(parsed: unknown, documents: PreparedDocument[]): RerankEntry[] | null {
  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  const order = (parsed as { order?: unknown }).order;
  if (!Array.isArray(order)) {
    return null;
  }

  const knownIds = new Set(documents.map((doc) => doc.id));
  const seenIds = new Set<string>();
  const result: RerankEntry[] = [];

  for (const entry of order) {
    if (!entry || typeof entry !== 'object') continue;

    const item = entry as { id?: unknown; score?: unknown };
    if (typeof item.id !== 'string') continue;
    if (!knownIds.has(item.id) || seenIds.has(item.id)) continue;

    const rawScore =
      typeof item.score === 'number' && Number.isFinite(item.score) ? item.score : 0;
    const score = Math.min(1, Math.max(0, rawScore));

    seenIds.add(item.id);
    result.push({ id: item.id, score });
  }

  // Missing ids are appended at the end with score 0.
  for (const doc of documents) {
    if (!seenIds.has(doc.id)) {
      seenIds.add(doc.id);
      result.push({ id: doc.id, score: 0 });
    }
  }

  return result.sort((a, b) => b.score - a.score);
}

function prepareDocuments(rawDocuments: unknown[]): {
  documents: PreparedDocument[];
  totalChars: number;
  truncated: boolean;
} {
  let truncated = false;
  let used = 0;

  const documents = rawDocuments.slice(0, MAX_DOCUMENTS).map((entry): PreparedDocument => {
    const doc = (entry && typeof entry === 'object' ? entry : {}) as {
      id?: unknown;
      text?: unknown;
    };
    const id = typeof doc.id === 'string' ? doc.id : String(doc.id ?? '');
    const rawText = typeof doc.text === 'string' ? doc.text : '';

    let text = rawText.slice(0, MAX_DOC_CHARS);

    const remaining = MAX_TOTAL_CHARS - used;
    if (text.length > remaining) {
      text = text.slice(0, Math.max(0, remaining));
      truncated = true;
    }

    used += text.length;
    return { id, text };
  });

  return { documents, totalChars: used, truncated };
}

/**
 * Bewertet die Kandidaten gegen die Query und gibt sie neu sortiert zurück.
 *
 * Wirft bei ungültiger Eingabe (leere Kandidatenliste) — das ist ein
 * Programmierfehler des Aufrufers, kein Rerank-Fehler. Alles, was den
 * Modellaufruf betrifft, endet in `fallback: true`.
 */
export async function rerank(
  query: string,
  candidates: RerankCandidate[]
): Promise<RerankResult> {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error('rerank: candidates must be a non-empty array');
  }

  const normalizedQuery = typeof query === 'string' ? query.slice(0, MAX_QUERY_CHARS) : '';
  const { documents, totalChars, truncated } = prepareDocuments(candidates);

  const startedAt = Date.now();
  let fallback = false;
  let errorMessage: string | undefined;
  let model: string | null = null;
  let usage: RerankResult['usage'] = null;
  let order: RerankEntry[];

  try {
    const completion = await chatCompletion({
      systemPrompt: SYSTEM_PROMPT,
      userMessage: buildUserPrompt(normalizedQuery, documents),
      temperature: 0,
      maxTokens: 1200,
      reasoningEffort: 'none',
      timeoutMs: REQUEST_TIMEOUT_MS,
      // Kein Transport-Retry: der Rerank hat ein festes Latenz-Budget, ein
      // zweiter Versuch würde es sprengen (die Edge Function hatte auch keinen).
      attempts: 1,
      label: 'rerank',
    });

    model = process.env.AI_MODEL_ID ?? null;
    if (completion.usage) {
      usage = {
        prompt_tokens: completion.usage.prompt_tokens ?? 0,
        completion_tokens: completion.usage.completion_tokens ?? 0,
      };
    }

    const parsed = tryParseJson(completion.text);
    if (!parsed.ok) {
      throw new Error('model response is not valid JSON');
    }

    const normalized = normalizeOrder(parsed.value, documents);
    if (!normalized) {
      throw new Error('model response is missing the order array');
    }

    order = normalized;
  } catch (error) {
    fallback = true;
    errorMessage = shortError(error);
    order = fallbackOrder(documents);
  }

  const latencyMs = Date.now() - startedAt;
  console.log(
    `[RERANK] docs=${documents.length} chars=${totalChars} truncated=${truncated} ` +
      `latency_ms=${latencyMs} fallback=${fallback}` +
      (errorMessage ? ` error=${JSON.stringify(errorMessage)}` : '')
  );

  const result: RerankResult = { order, fallback, model, usage };
  if (errorMessage) result.error = errorMessage;
  return result;
}
