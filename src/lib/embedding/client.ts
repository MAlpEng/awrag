/**
 * Self-hosted embedding service client
 * Replaces Cohere API with localhost HTTP calls to sentence-transformers service
 */

/**
 * Base URL of the embedding service.
 *
 * There is intentionally NO hardcoded port default: on a host where port 8000
 * is taken by another service (e.g. the Supabase proxy) such a default sends
 * requests to the wrong endpoint and surfaces as a confusing 401. Configure
 * EMBEDDING_SERVICE_URL (preferred) or EMBEDDING_SERVICE_URL_CPU (worker
 * convention); if neither is set we fail loudly instead of guessing.
 */
const EMBEDDING_SERVICE_URL =
  process.env.EMBEDDING_SERVICE_URL ||
  process.env.EMBEDDING_SERVICE_URL_CPU ||
  '';
const EMBEDDING_API_KEY = process.env.EMBEDDING_API_KEY;

/**
 * Embedding-Provider (Self-Host-Schalter, .env.example):
 *   local  (Default) = der mitgelieferte CPU-Service per HTTP (Verhalten wie bisher)
 *   openai           = OpenAI-kompatibler /embeddings-Endpunkt (auch "nebius")
 *
 * Die Dimension bleibt in beiden Faellen 768: document_chunks.embedding ist
 * vector(768), alles andere scheitert erst spaeter beim Insert.
 */
const EMBEDDING_PROVIDER = (process.env.EMBEDDING_PROVIDER || 'local').toLowerCase();
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'text-embedding-3-small';
const REMOTE_BASE_URL = process.env.OPENAI_BASE_URL || process.env.AI_SERVICE_URL || '';
const REMOTE_API_KEY = process.env.OPENAI_API_KEY || process.env.AI_SERVICE_KEY || '';
const REQUIRED_DIMENSIONS = 768;

function usesRemoteProvider(): boolean {
  return EMBEDDING_PROVIDER === 'openai' || EMBEDDING_PROVIDER === 'nebius';
}

/** Prueft, dass jeder Vektor die erwartete Laenge hat. */
function assertDimensions(vectors: number[][]): number[][] {
  for (const vec of vectors) {
    if (vec.length !== REQUIRED_DIMENSIONS) {
      throw new Error(
        `Embedding dimension ${vec.length} != ${REQUIRED_DIMENSIONS} ` +
          `(provider: ${EMBEDDING_PROVIDER}, model: ${EMBEDDING_MODEL})`
      );
    }
  }
  return vectors;
}

/** Embeddings von einem OpenAI-kompatiblen Endpunkt. */
async function generateRemoteEmbeddings(texts: string[]): Promise<number[][]> {
  if (!REMOTE_BASE_URL || !REMOTE_API_KEY) {
    throw new Error(
      'EMBEDDING_PROVIDER=' + EMBEDDING_PROVIDER + ' requires OPENAI_BASE_URL/OPENAI_API_KEY ' +
        '(or AI_SERVICE_URL/AI_SERVICE_KEY)'
    );
  }

  const response = await fetch(`${REMOTE_BASE_URL.replace(/\/$/, '')}/embeddings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${REMOTE_API_KEY}`,
    },
    // `dimensions` ist bei neueren OpenAI-Modellen unterstuetzt; Endpunkte, die
    // das Feld nicht kennen, ignorieren es und liefern ihre Default-Dimension,
    // was assertDimensions dann sichtbar ablehnt.
    body: JSON.stringify({ model: EMBEDDING_MODEL, input: texts, dimensions: REQUIRED_DIMENSIONS }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Remote embedding error: ${response.status} - ${error}`);
  }

  const data = (await response.json()) as { data?: Array<{ embedding: number[] }> };
  if (!data.data || data.data.length !== texts.length) {
    throw new Error(`Remote embedding returned ${data.data?.length ?? 0} vectors for ${texts.length} texts`);
  }

  return assertDimensions(data.data.map((d) => d.embedding));
}

export interface EmbeddingResponse {
  embeddings: number[][];
  model: string;
  dimensions: number;
}

/**
 * Generate embeddings using self-hosted sentence-transformers service
 * No more inputType parameter (sentence-transformers doesn't distinguish document vs query)
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (usesRemoteProvider()) {
    return generateRemoteEmbeddings(texts);
  }

  if (!EMBEDDING_SERVICE_URL) {
    throw new Error(
      'EMBEDDING_SERVICE_URL not configured (set EMBEDDING_SERVICE_URL or EMBEDDING_SERVICE_URL_CPU)'
    );
  }

  if (!EMBEDDING_API_KEY) {
    throw new Error('EMBEDDING_API_KEY not configured');
  }

  // Add timeout to prevent hanging requests
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout

  try {
    const response = await fetch(`${EMBEDDING_SERVICE_URL}/embed`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${EMBEDDING_API_KEY}`
      },
      body: JSON.stringify({ texts }),
      signal: controller.signal // Add abort signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Embedding service error: ${response.status} - ${error}`);
    }

    const data: EmbeddingResponse = await response.json();
    return data.embeddings;

  } catch (error: any) {
    clearTimeout(timeoutId);

    if (error.name === 'AbortError') {
      console.error('Embedding request timeout (30s exceeded)');
      throw new Error('Embedding service timeout - service may be overloaded');
    }

    console.error('Embedding generation failed:', error);
    throw new Error(`Failed to generate embeddings: ${error.message}`);
  }
}

/**
 * Health check for embedding service
 */
export async function checkEmbeddingServiceHealth(): Promise<boolean> {
  if (usesRemoteProvider()) {
    // Kein billiger Ping fuer fremde Endpunkte: konfiguriert gilt als gesund,
    // ein echter Fehler zeigt sich beim ersten /embeddings-Aufruf.
    return Boolean(REMOTE_BASE_URL && REMOTE_API_KEY);
  }

  if (!EMBEDDING_SERVICE_URL) {
    console.error('❌ EMBEDDING_SERVICE_URL not configured (set EMBEDDING_SERVICE_URL or EMBEDDING_SERVICE_URL_CPU)');
    return false;
  }

  try {
    const response = await fetch(`${EMBEDDING_SERVICE_URL}/health`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${EMBEDDING_API_KEY}` }
    });
    if (!response.ok) return false;
    const health = await response.json();
    return health.status === 'healthy' && health.model_loaded;
  } catch {
    return false;
  }
}

/**
 * Startup health check to fail fast if embedding service is unavailable
 * Add this to Next.js startup or deployment verification
 */
export async function verifyEmbeddingServiceOnStartup(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    console.log('🔍 Verifying embedding service health...');
    const healthy = await checkEmbeddingServiceHealth();

    if (!healthy) {
      console.error('❌ CRITICAL: Embedding service not available!');
      console.error('   Service URL:', EMBEDDING_SERVICE_URL);
      console.error('   Cannot start application without embedding service.');
      process.exit(1); // Prevent deployment with broken service
    }

    console.log('✅ Embedding service is healthy and ready');
  }
}
