/**
 * Ein gemeinsamer AI-Provider-Client für den Next.js-Prozess.
 *
 * Kapselt Chat-Completion, Streaming, Timeout und Transport-Retry gegen den
 * OpenAI-kompatiblen Endpoint (`AI_SERVICE_URL`, Nebius Token Factory) bzw. den
 * Anthropic-Endpoint, wenn `AI_PROVIDER` das verlangt.
 *
 * Regeln (Spec `docs/specs/edge-functions-abbau.md` §4 D4, §5):
 * - Keine `next/server`-Importe: reines Modul, ohne Boot testbar.
 * - Modell, URL, Key und Provider kommen ausschließlich aus `AI_*`-Env
 *   (`AI_SERVICE_URL`, `AI_SERVICE_KEY`, `AI_MODEL_ID`, `AI_PROVIDER`), niemals
 *   `NEXT_PUBLIC_*`.
 * - Env wird beim Aufruf gelesen, nicht beim Import: ein Build ohne Secrets
 *   darf nicht crashen, und ein fehlendes Secret soll als klarer Fehler im
 *   Route-Log landen, nicht als Import-Zeit-Exception.
 */

export interface AiConfig {
  url: string;
  apiKey: string;
  modelId: string;
  provider: string;
}

export class AiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AiConfigError';
  }
}

export class AiServiceError extends Error {
  status: number;
  body: string;

  constructor(message: string, status: number, body: string) {
    super(message);
    this.name = 'AiServiceError';
    this.status = status;
    this.body = body;
  }
}

/**
 * Liest die vier `AI_*`-Variablen. Wirft, sobald eine Pflichtvariable fehlt —
 * die Meldung nennt den Variablennamen (nie den Wert), damit der Fehler im
 * PM2-Log sofort nach `/var/www/awrag.io/.env.production.local` zeigt.
 */
export function getAiConfig(): AiConfig {
  // OPENAI_BASE_URL / OPENAI_API_KEY sind Aliase fuer Self-Host-Nutzer, die
  // ihren OpenAI-Schluessel so nennen (siehe .env.example). AI_* behaelt Vorrang.
  const url = process.env.AI_SERVICE_URL || process.env.OPENAI_BASE_URL;
  const apiKey = process.env.AI_SERVICE_KEY || process.env.OPENAI_API_KEY;
  const modelId = process.env.AI_MODEL_ID;
  const provider =
    process.env.AI_PROVIDER || (process.env.AI_SERVICE_URL ? 'anthropic' : 'openai');

  const missing: string[] = [];
  if (!url) missing.push('AI_SERVICE_URL');
  if (!apiKey) missing.push('AI_SERVICE_KEY');
  if (!modelId) missing.push('AI_MODEL_ID');

  if (missing.length > 0) {
    throw new AiConfigError(
      `Missing AI provider environment variable(s): ${missing.join(', ')}. ` +
        'Set them in /var/www/awrag.io/.env.production.local and restart the awrag process.'
    );
  }

  return { url: url!, apiKey: apiKey!, modelId: modelId!, provider };
}

export function hasAiConfig(): boolean {
  return Boolean(
    (process.env.AI_SERVICE_URL || process.env.OPENAI_BASE_URL) &&
      (process.env.AI_SERVICE_KEY || process.env.OPENAI_API_KEY) &&
      process.env.AI_MODEL_ID
  );
}

function isOpenAiCompatible(provider: string): boolean {
  return provider === 'nebius' || provider === 'openai';
}

/** Headers je Provider — Nebius/OpenAI: Bearer, sonst Anthropic. */
export function buildHeaders(config: AiConfig = getAiConfig()): Record<string, string> {
  if (isOpenAiCompatible(config.provider)) {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    };
  }
  return {
    'Content-Type': 'application/json',
    'x-api-key': config.apiKey,
    'anthropic-version': '2023-06-01',
  };
}

export type ReasoningEffort = 'none' | 'minimal' | 'low' | 'medium' | 'high';

export interface CompletionRequest {
  systemPrompt: string;
  userMessage: string;
  /** Obergrenze der Antwort-Tokens (kein Zielwert). */
  maxTokens?: number;
  temperature?: number;
  /**
   * `none` schaltet das Reasoning bei Nebius ab (gemessen: reasoning_tokens 0,
   * Completion 80-88 Tokens). Ohne Angabe wird das Feld nicht gesendet.
   */
  reasoningEffort?: ReasoningEffort;
  /** `response_format: { type: 'json_object' }` (nur OpenAI-kompatibel). */
  jsonMode?: boolean;
  timeoutMs?: number;
  /** Gesamtzahl der Versuche; Default 2 (ein Retry). */
  attempts?: number;
  /** Label für die Token-/Finish-Reason-Logs. */
  label?: string;
  signal?: AbortSignal;
}

export interface CompletionUsage {
  prompt_tokens: number | null;
  completion_tokens: number | null;
  reasoning_tokens: number | null;
  total_tokens: number | null;
}

export interface CompletionResult {
  text: string;
  finishReason: string | null;
  usage: CompletionUsage | null;
  status: number;
}

const DEFAULT_TIMEOUT_MS = 60_000;
const RETRY_BASE_DELAY_MS = 500;
/** 429 und 5xx sind die einzigen Status, die ein Transport-Retry rechtfertigen. */
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function buildRequestBody(
  config: AiConfig,
  req: CompletionRequest,
  stream: boolean
): Record<string, unknown> {
  const maxTokens = req.maxTokens ?? 500;
  const temperature = req.temperature ?? 0.0;

  if (isOpenAiCompatible(config.provider)) {
    return {
      model: config.modelId,
      max_tokens: maxTokens,
      temperature,
      ...(req.reasoningEffort ? { reasoning_effort: req.reasoningEffort } : {}),
      ...(req.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      ...(stream ? { stream: true } : {}),
      messages: [
        { role: 'system', content: req.systemPrompt },
        { role: 'user', content: req.userMessage },
      ],
    };
  }

  return {
    model: config.modelId,
    max_tokens: maxTokens,
    temperature,
    ...(stream ? { stream: true } : {}),
    system: req.systemPrompt,
    messages: [{ role: 'user', content: req.userMessage }],
  };
}

function extractText(config: AiConfig, aiResponse: any): string {
  if (isOpenAiCompatible(config.provider)) {
    return aiResponse?.choices?.[0]?.message?.content || '';
  }
  const block = aiResponse?.content?.find((b: any) => b.type === 'text');
  return block?.text || '';
}

function readUsage(aiResponse: any): CompletionUsage | null {
  const usage = aiResponse?.usage;
  if (!usage) return null;
  return {
    prompt_tokens: usage.prompt_tokens ?? null,
    completion_tokens: usage.completion_tokens ?? null,
    reasoning_tokens:
      usage.completion_tokens_details?.reasoning_tokens ?? usage.reasoning_tokens ?? null,
    total_tokens: usage.total_tokens ?? null,
  };
}

/** Loggt finish_reason und Token-Verbrauch, damit ein abgeschnittener
 *  Completion (`finish_reason: 'length'`) im Log sofort sichtbar ist. */
export function logCompletionMeta(label: string, result: CompletionResult): void {
  console.log('📊 Completion metadata', {
    label,
    finish_reason: result.finishReason,
    prompt_tokens: result.usage?.prompt_tokens ?? null,
    completion_tokens: result.usage?.completion_tokens ?? null,
    reasoning_tokens: result.usage?.reasoning_tokens ?? null,
    total_tokens: result.usage?.total_tokens ?? null,
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Chat-Completion gegen den konfigurierten Endpoint.
 *
 * Retry: `attempts` Versuche (Default 2) bei 429/5xx und bei Netzwerkfehlern;
 * ein Timeout wird nicht wiederholt (er würde nur die Latenz verdoppeln).
 */
export async function chatCompletion(req: CompletionRequest): Promise<CompletionResult> {
  const config = getAiConfig();
  const attempts = Math.max(1, req.attempts ?? 2);
  const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const label = req.label ?? 'completion';

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onExternalAbort = () => controller.abort();
    req.signal?.addEventListener('abort', onExternalAbort);

    let response: Response;
    try {
      response = await fetch(config.url, {
        method: 'POST',
        headers: buildHeaders(config),
        body: JSON.stringify(buildRequestBody(config, req, false)),
        signal: controller.signal,
      });
    } catch (error: any) {
      clearTimeout(timer);
      req.signal?.removeEventListener('abort', onExternalAbort);

      if (error?.name === 'AbortError') {
        if (req.signal?.aborted) throw error; // Abbruch durch Aufrufer, kein Retry
        console.warn(`⚠️ AI ${label} timeout after ${timeoutMs} ms`);
        throw new Error('Request timeout');
      }

      lastError = error;
      console.error(`❌ AI ${label} fetch error (attempt ${attempt}/${attempts}):`, error);
      if (attempt < attempts) {
        await sleep(RETRY_BASE_DELAY_MS * attempt);
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timer);
      req.signal?.removeEventListener('abort', onExternalAbort);
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ AI service error:', {
        provider: config.provider,
        label,
        status: response.status,
        statusText: response.statusText,
        attempt,
        error: errorText,
      });

      if (RETRYABLE_STATUS.has(response.status) && attempt < attempts) {
        await sleep(RETRY_BASE_DELAY_MS * attempt);
        continue;
      }

      throw new AiServiceError(
        `AI service returned ${response.status}: ${response.statusText}`,
        response.status,
        errorText
      );
    }

    const aiResponse = await response.json();
    const result: CompletionResult = {
      text: extractText(config, aiResponse).trim(),
      finishReason: aiResponse?.choices?.[0]?.finish_reason ?? null,
      usage: readUsage(aiResponse),
      status: response.status,
    };

    logCompletionMeta(label, result);
    return result;
  }

  // Unerreichbar: der Loop wirft oder kehrt zurück.
  throw lastError ?? new Error(`AI ${label} failed without a response`);
}

/** Ein Ereignis aus dem SSE-Strom des Providers. */
export interface StreamEvent {
  /** Sichtbarer Text-Delta. */
  text?: string;
  /** Reasoning-Delta (nur OpenAI-kompatibel; wird nicht in die Antwort gegeben). */
  reasoning?: string;
  usage?: CompletionUsage | null;
  finishReason?: string | null;
  /** true = letztes Ereignis dieses Stroms. */
  done?: boolean;
}

/**
 * Streaming-Completion als Async-Generator. Gibt nur sichtbare Text-Deltas
 * weiter; Reasoning-Deltas werden ausschließlich gezählt und geloggt.
 * Der Aufrufer baut daraus seine SSE-Frames (z. B. `answerStream()`).
 */
export async function* streamChatCompletion(
  req: CompletionRequest
): AsyncGenerator<StreamEvent, void, unknown> {
  const config = getAiConfig();
  const timeoutMs = req.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const label = req.label ?? 'stream';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  req.signal?.addEventListener('abort', onExternalAbort);

  let response: Response;
  try {
    response = await fetch(config.url, {
      method: 'POST',
      headers: buildHeaders(config),
      body: JSON.stringify(buildRequestBody(config, req, true)),
      signal: controller.signal,
    });
  } catch (error: any) {
    clearTimeout(timer);
    req.signal?.removeEventListener('abort', onExternalAbort);
    if (error?.name === 'AbortError' && !req.signal?.aborted) {
      console.warn(`⚠️ AI ${label} stream timeout after ${timeoutMs} ms`);
      throw new Error('Request timeout');
    }
    throw error;
  }

  if (!response.ok || !response.body) {
    const errorText = await response.text().catch(() => '');
    clearTimeout(timer);
    req.signal?.removeEventListener('abort', onExternalAbort);
    console.error('❌ AI stream error:', {
      provider: config.provider,
      label,
      status: response.status,
      statusText: response.statusText,
      error: errorText,
    });
    throw new AiServiceError(
      `AI service returned ${response.status}: ${response.statusText}`,
      response.status,
      errorText
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finishReason: string | null = null;
  let usage: CompletionUsage | null = null;
  let reasoningTokens = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      // Die letzte Zeile kann unvollständig sein und bleibt im Buffer.
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith(':') || !line.startsWith('data:')) continue;
        const payload = line.slice('data:'.length).trim();
        if (payload === '[DONE]') continue;

        let parsed: any;
        try {
          parsed = JSON.parse(payload);
        } catch {
          continue;
        }

        if (isOpenAiCompatible(config.provider)) {
          const choice = parsed.choices?.[0];
          const delta = choice?.delta ?? {};
          if (typeof delta.reasoning_content === 'string' && delta.reasoning_content.length > 0) {
            reasoningTokens += 1;
            yield { reasoning: delta.reasoning_content };
          }
          if (typeof delta.content === 'string' && delta.content.length > 0) {
            yield { text: delta.content };
          }
          if (choice?.finish_reason) finishReason = choice.finish_reason;
          if (parsed.usage) usage = readUsage(parsed);
        } else {
          if (parsed.type === 'content_block_delta' && parsed.delta?.type === 'text_delta') {
            if (typeof parsed.delta.text === 'string' && parsed.delta.text.length > 0) {
              yield { text: parsed.delta.text };
            }
          } else if (parsed.type === 'message_delta') {
            if (parsed.delta?.stop_reason) finishReason = parsed.delta.stop_reason;
            if (parsed.usage) usage = readUsage({ usage: parsed.usage });
          }
        }
      }
    }
  } finally {
    clearTimeout(timer);
    req.signal?.removeEventListener('abort', onExternalAbort);
    try {
      reader.releaseLock();
    } catch {
      /* schon freigegeben */
    }
  }

  console.log('📊 Stream metadata', {
    label,
    finish_reason: finishReason,
    completion_tokens: usage?.completion_tokens ?? null,
    total_tokens: usage?.total_tokens ?? null,
    reasoning_frames: reasoningTokens,
  });

  yield { done: true, usage, finishReason };
}
