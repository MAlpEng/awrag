import * as React from "react";
import { CodeBlock } from "../CodeBlock";
import { MethodBadge } from "../MethodBadge";
import { ParamTable } from "../ParamTable";
import { PageNav } from "../PageNav";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { BookOpen, Bot, Brain, Check, Code2, Palette, Plug, Search, Target, X, Zap } from "lucide-react";

export interface DocPage {
  id: string;
  title: string;
  description?: string;
  content: React.ReactNode;
  prev?: { title: string; href: string };
  next?: { title: string; href: string };
  parentSection?: string;
}

export const docsPages: Record<string, DocPage> = {
  introduction: {
    id: "introduction",
    title: "Introduction",
    content: (
      <>
        <div className="mb-12 pb-8 border-b border-[var(--card-hair)]">
          <h1 id="introduction" className="t-h1 mb-4">
            awRAG API Documentation
          </h1>
          <p className="t-lead">
            Universal Knowledge Infrastructure for AI Assistants
          </p>
        </div>

        <section className="my-10 space-y-6">
          <p className="t-body">
            awRAG (awrag.io) is a universal RAG-as-a-Service platform that provides secure
            document storage, semantic search, and retrieval capabilities for AI assistants. As a
            decoupled knowledge infrastructure, awRAG connects to any AI platform including
            Claude, ChatGPT, Gemini, and custom applications.
          </p>

          <h3 className="t-h3 mt-8 mb-4">Key Features</h3>
          <ul className="t-body list-disc pl-5 space-y-2">
            <li className="t-body">
              <strong>Universal Compatibility</strong>: Connect any AI platform via standard
              OAuth 2.0 and REST APIs
            </li>
            <li className="t-body">
              <strong>Cross-Language Functionality</strong>: 100+ languages with true cross-language
              search capability - ask in Japanese, find knowledge from English docs
            </li>
            <li className="t-body">
              <strong>Hybrid Search</strong>: Vector similarity (768-dim) + keyword matching for
              optimal recall
            </li>
            <li className="t-body">
              <strong>Intelligent Reranking</strong>: Advanced reranking with cross-encoder model
              (15-30% precision improvement)
            </li>
            <li className="t-body">
              <strong>EU Data Sovereignty</strong>: EU only infrastructure - App hosted in Finland,
              Database in Switzerland
            </li>
            <li className="t-body">
              <strong>SOC 2 Certified Infrastructure</strong>: Built on security-compliant systems
              with comprehensive audit logging
            </li>
            <li className="t-body">
              <strong>Multi-tenant Security</strong>: Row-level security ensures complete data
              isolation
            </li>
            <li className="t-body">
              <strong>Project-based Organization</strong>: Context-scoped searches within specific
              research projects
            </li>
          </ul>

          <h3 className="t-h3 mt-8 mb-4">Base URL</h3>
          <CodeBlock
            code="Production: https://awrag.io"
            language="text"
          />
        </section>
      </>
    ),
    next: { title: "Authentication", href: "/docs/authentication" }
  },

  authentication: {
    id: "authentication",
    title: "Authentication",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">Authentication</h2>
        <p className="t-body">
          awRAG supports two authentication methods to accommodate different integration
          scenarios: OAuth 2.0 and API Keys. Choose the method that best fits your use case
          for secure access to the awRAG platform.
        </p>

        <h3 className="t-h3 mt-8 mb-4">Authentication Methods Overview</h3>

        <div className="space-y-4 mb-8">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h4 className="t-h4 mb-2">OAuth 2.0 (Recommended)</h4>
            <p className="t-body mb-2">
              Industry-standard authorization framework for applications accessing awRAG on behalf of users.
            </p>
            <p className="t-body">
              <strong>Best for:</strong> AI platforms, web applications, and services requiring user-delegated access
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h4 className="t-h4 mb-2">API Keys</h4>
            <p className="t-body mb-2">
              Direct authentication using long-lived API keys for personal and programmatic access.
            </p>
            <p className="t-body">
              <strong>Best for:</strong> Personal automation, scripts, and direct programmatic access
            </p>
          </div>
        </div>

        <p className="t-body">
          Select an authentication method below to view detailed implementation guides and examples.
        </p>
      </>
    ),
    prev: { title: "Introduction", href: "/docs" },
    next: { title: "OAuth 2.0", href: "/docs/oauth" }
  },

  oauth: {
    id: "oauth",
    title: "OAuth 2.0 Integration",
    parentSection: "Authentication",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">OAuth 2.0 Integration (Recommended)</h3>
        <p className="t-body">
          <strong>Best for:</strong> AI platforms, web applications, and services requiring
          user-delegated access
        </p>
        <p className="t-body">
          <strong>Flow:</strong> Authorization Code Grant (RFC 6749)
        </p>

        <p className="t-body">awRAG implements industry-standard OAuth 2.0 Authorization Code Grant flow, enabling your application to access user documents on their behalf.</p>

        <h4 className="t-h4 mt-8 mb-3">Prerequisites</h4>
        <ol className="t-body list-decimal pl-5 space-y-2">
          <li className="t-body">Register your application as an OAuth client with awRAG</li>
          <li className="t-body">Obtain <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">client_id</code> and <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">client_secret</code></li>
          <li className="t-body">Configure your <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">redirect_uri</code> (must be pre-registered)</li>
        </ol>

        <h4 className="t-h4 mt-8 mb-3">OAuth Flow Overview</h4>
        <div className="my-6 rounded-[var(--r-m)] overflow-hidden border border-[var(--card-hair)] bg-[var(--tile)]">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--card-hair)]">
            <span className="t-mono inline-flex items-center px-2 py-0.5 rounded-[var(--r-pill)] font-semibold bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-line)]">
              diagram
            </span>
          </div>
          <div className="p-6 flex justify-center">
            <img
              src="/media/OAUTHFlow_Graphic.svg"
              alt="OAuth 2.0 Flow Diagram showing 6-step authentication process between Your App and awRAG"
              className="h-auto"
              style={{ width: '85%' }}
            />
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-3">Step 1: Authorization Request</h4>
        <p className="t-body">Redirect users to awRAG&apos;s authorization endpoint:</p>
        <CodeBlock
          code="GET https://awrag.io/api/oauth/authorize"
          language="http"
        />

        <ParamTable
          parameters={[
            {
              name: "client_id",
              type: "string",
              required: true,
              description: "Your application's client ID",
            },
            {
              name: "redirect_uri",
              type: "string",
              required: true,
              description: "Where to redirect after authorization (must be pre-registered)",
            },
            {
              name: "state",
              type: "string",
              required: false,
              description: "Random string for CSRF protection (recommended)",
            },
            {
              name: "response_type",
              type: "string",
              required: true,
              default: "code",
              description: "Must be 'code'",
            },
          ]}
        />

        <h4 className="t-h4 mt-8 mb-3">Example Request:</h4>
        <CodeBlock
          code="https://awrag.io/api/oauth/authorize?client_id=your-app&redirect_uri=https://yourapp.com/oauth/callback&state=random_string_123&response_type=code"
          language="url"
        />

        <h4 className="t-h4 mt-8 mb-3">User Experience:</h4>
        <ul className="t-body list-disc pl-5 space-y-2">
          <li className="t-body">If user is not logged in → redirected to awRAG login page</li>
          <li className="t-body">After login → user sees authorization consent screen</li>
          <li className="t-body">After consent → user redirected back to your <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">redirect_uri</code></li>
        </ul>

        <h4 className="t-h4 mt-8 mb-3">Success Response:</h4>
        <CodeBlock
          code="https://yourapp.com/oauth/callback?code=64_char_authorization_code&state=random_string_123"
          language="url"
        />

        <h4 className="t-h4 mt-8 mb-3">Error Response:</h4>
        <CodeBlock
          code="https://yourapp.com/oauth/callback?error=invalid_client&error_description=Client+not+found&state=random_string_123"
          language="url"
        />

        <h4 className="t-h4 mt-8 mb-3">Step 2: Token Exchange</h4>
        <p className="t-body">Exchange the authorization code for access and refresh tokens:</p>
        <CodeBlock
          code="POST https://awrag.io/api/oauth/token"
          language="http"
        />

        <p className="t-body"><strong>Request Headers:</strong></p>
        <CodeBlock
          code="Content-Type: application/json"
          language="text"
        />

        <p className="t-body"><strong>Request Body:</strong></p>
        <CodeBlock
          code={`{
  "grant_type": "authorization_code",
  "code": "64_char_authorization_code",
  "client_id": "your-app",
  "client_secret": "your_client_secret",
  "redirect_uri": "https://yourapp.com/oauth/callback"
}`}
          language="json"
        />

        <h4 className="t-h4 mt-8 mb-3">Success Response (200 OK):</h4>
        <CodeBlock
          code={`{
  "access_token": "64_character_hex_token",
  "token_type": "Bearer",
  "expires_in": 3600,
  "refresh_token": "64_character_hex_refresh_token",
  "scope": "read:documents write:documents"
}`}
          language="json"
        />

        <h4 className="t-h4 mt-8 mb-3">Important Notes:</h4>
        <ul className="t-body list-disc pl-5 space-y-2">
          <li className="t-body">Authorization codes expire in 10 minutes</li>
          <li className="t-body">Authorization codes are single-use (replay attacks prevented)</li>
          <li className="t-body">Access tokens expire in 1 hour (3600 seconds)</li>
          <li className="t-body">Refresh tokens expire in 30 days</li>
          <li className="t-body">Store tokens securely (never expose in client-side code)</li>
        </ul>

        <h4 className="t-h4 mt-8 mb-3">cURL Example:</h4>
        <CodeBlock
          code={`curl -X POST https://awrag.io/api/oauth/token \\
  -H "Content-Type: application/json" \\
  -d '{
    "grant_type": "authorization_code",
    "code": "abc123...xyz",
    "client_id": "your-app",
    "client_secret": "your_secret",
    "redirect_uri": "https://yourapp.com/oauth/callback"
  }'`}
          language="bash"
        />

        <h4 className="t-h4 mt-8 mb-3">Step 3: Using Access Tokens</h4>
        <p className="t-body">Include the access token in the Authorization header for all API requests:</p>
        <CodeBlock
          code="Authorization: Bearer {access_token}"
          language="text"
        />

        <p className="t-body"><strong>Example:</strong></p>
        <CodeBlock
          code={`curl -X POST https://awrag.io/api/v1/search \\
  -H "Authorization: Bearer 64_character_hex_token" \\
  -H "Content-Type: application/json" \\
  -d '{"query": "machine learning", "limit": 5}'`}
          language="bash"
        />

        <h4 className="t-h4 mt-8 mb-3">Token Refresh (Coming Soon)</h4>
        <p className="t-body">When access tokens expire, use refresh tokens to obtain new access tokens without requiring user re-authentication:</p>
        <CodeBlock
          code="POST https://awrag.io/api/oauth/token"
          language="http"
        />

        <p className="t-body"><strong>Request Body:</strong></p>
        <CodeBlock
          code={`{
  "grant_type": "refresh_token",
  "refresh_token": "your_refresh_token",
  "client_id": "your-app",
  "client_secret": "your_client_secret"
}`}
          language="json"
        />

        <h4 className="t-h4 mt-8 mb-3">OAuth Error Codes</h4>
        <ParamTable
          parameters={[
            {
              name: "invalid_client",
              type: "Error",
              required: true,
              description: "Client ID not found or client_secret incorrect",
            },
            {
              name: "invalid_grant",
              type: "Error",
              required: true,
              description: "Authorization code invalid, expired, or already used",
            },
            {
              name: "invalid_redirect_uri",
              type: "Error",
              required: true,
              description: "Redirect URI doesn't match registered URI",
            },
            {
              name: "unsupported_grant_type",
              type: "Error",
              required: true,
              description: "Grant type not supported",
            },
            {
              name: "server_error",
              type: "Error",
              required: true,
              description: "Internal server error",
            },
          ]}
        />
      </>
    ),
    prev: { title: "Authentication", href: "/docs/authentication" },
    next: { title: "API Keys", href: "/docs/api-key" }
  },

  "api-key": {
    id: "api-key",
    title: "API Key Authentication",
    parentSection: "Authentication",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">API Key Authentication</h3>
        <p className="t-body">
          For direct programmatic access or personal automation, awRAG supports API key
          authentication.
        </p>

        <h4 className="t-h4 mt-8 mb-3">Obtaining API Keys</h4>
        <ol className="t-body list-decimal pl-5 space-y-2">
          <li className="t-body">Log in to awRAG at https://awrag.io</li>
          <li className="t-body">Navigate to Settings → API Keys</li>
          <li className="t-body">Click &quot;Generate New API Key&quot;</li>
          <li className="t-body">Copy the key immediately (shown only once)</li>
        </ol>

        <h4 className="t-h4 mt-8 mb-3">Using API Keys</h4>
        <p className="t-body">Include the API key in the Authorization header with Bearer scheme:</p>
        <CodeBlock
          code={`curl -X POST https://awrag.io/api/v1/search \\
  -H "Authorization: Bearer rbx_YOUR_API_KEY_HERE" \\
  -H "Content-Type: application/json" \\
  -d '{"query": "neural networks", "limit": 5}'`}
          language="bash"
        />
      </>
    ),
    prev: { title: "OAuth 2.0", href: "/docs/oauth" },
    next: { title: "API Reference", href: "/docs/api" }
  },

  api: {
    id: "api",
    title: "API Reference",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">API Reference</h2>
        <p className="t-body">
          The awRAG API provides RESTful endpoints for semantic document search, project management,
          file uploads, and system health monitoring. All endpoints require authentication via OAuth 2.0
          access tokens or API keys.
        </p>

        <h3 className="t-h3 mt-8 mb-4">Available Endpoints</h3>

        <div className="space-y-3 mb-8">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] flex items-start gap-3">
            <MethodBadge method="POST" />
            <div>
              <h4 className="t-h4 mb-1">/api/v1/search</h4>
              <p className="t-body">
                Perform semantic search across your document library with vector similarity and intelligent reranking
              </p>
            </div>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] flex items-start gap-3">
            <MethodBadge method="GET" />
            <div>
              <h4 className="t-h4 mb-1">/api/v1/projects</h4>
              <p className="t-body">
                List all projects for the authenticated user with metadata
              </p>
            </div>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] flex items-start gap-3">
            <MethodBadge method="POST" />
            <div>
              <h4 className="t-h4 mb-1">/api/v1/upload</h4>
              <p className="t-body">
                Upload documents (PDF, DOCX, TXT) for processing, chunking, and embedding generation
              </p>
            </div>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] flex items-start gap-3">
            <MethodBadge method="GET" />
            <div>
              <h4 className="t-h4 mb-1">/api/v1/health</h4>
              <p className="t-body">
                Verify API availability and system status
              </p>
            </div>
          </div>
        </div>

        <p className="t-body">
          Select an endpoint below to view detailed request/response formats, parameters, and code examples.
        </p>
      </>
    ),
    prev: { title: "API Keys", href: "/docs/api-key" },
    next: { title: "Search Documents", href: "/docs/search" }
  },

  search: {
    id: "search",
    title: "Search Documents",
    parentSection: "API Reference",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Search Documents</h3>
        <div className="flex items-center gap-2 mb-4">
          <MethodBadge method="POST" />
          <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">/api/v1/search</code>
        </div>

        <p className="t-body">Perform semantic search across your document library with optional project filtering.</p>

        <h4 className="t-h4 mt-8 mb-3">Request Body</h4>
        <ParamTable
          parameters={[
            {
              name: "query",
              type: "string",
              required: true,
              description: "Search query text (natural language)",
            },
            {
              name: "limit",
              type: "integer",
              required: false,
              default: "10",
              description: "Number of documents returned in results (default: 10)",
            },
            {
              name: "projectIds",
              type: "array",
              required: false,
              description: "Filter by specific project IDs",
            },
            {
              name: "enable_multi_concept",
              type: "boolean",
              required: false,
              default: "false",
              description: "Enable AI-powered multi-concept extraction for improved search accuracy (see Advanced Features below)",
            },
          ]}
        />

        <h4 className="t-h4 mt-8 mb-3">Example Request</h4>
        <CodeBlock
          code={`curl -X POST https://awrag.io/api/v1/search \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "cognitive load theory in education",
    "limit": 10,
    "projectIds": ["abc-123", "def-456"]
  }'`}
          language="bash"
        />

        <h4 className="t-h4 mt-8 mb-3">Response (200 OK)</h4>
        <CodeBlock
          code={`{
  "success": true,
  "data": {
    "results": [
      {
        "chunk_id": "uuid",
        "document_id": "uuid",
        "document_name": "research_paper.pdf",
        "project_id": "uuid",
        "project_name": "Machine Learning Research",
        "content": "Relevant text chunk about machine learning...",
        "chunk_index": 5,
        "similarity_score": 0.87
      }
    ],
    "query": "machine learning",
    "result_count": 5
  }
}`}
          language="json"
        />

        <h4 className="t-h4 mt-8 mb-3">Search Process:</h4>
        <ol className="t-body list-decimal pl-5 space-y-2">
          <li className="t-body"><strong>Query Analysis:</strong> Natural language query processed (with optional multi-concept extraction)</li>
          <li className="t-body"><strong>Embedding:</strong> Query embedded using advanced AI embedding technology (768-dimensional vectors)</li>
          <li className="t-body"><strong>Vector Search:</strong> Similarity search using pgvector (cosine similarity)</li>
          <li className="t-body"><strong>Reranking:</strong> Results reranked using intelligent semantic reranking</li>
          <li className="t-body"><strong>Results:</strong> Top results returned with rich metadata</li>
        </ol>

        <h4 className="t-h4 mt-8 mb-3">Response Fields Explained:</h4>
        <ul className="t-body list-disc pl-5 space-y-2">
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">chunk_id</code>: Unique identifier for the text chunk</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">document_id</code>: Source document UUID</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">document_name</code>: Original filename</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">project_id</code>: Parent project UUID</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">project_name</code>: Project name for context</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">content</code>: Extracted text chunk (~200 tokens)</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">chunk_index</code>: Position in document (0-based)</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">similarity_score</code>: Relevance score (0-1, higher is better)</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">concepts</code>: (Optional) Array of extracted concepts when multi-concept search is enabled</li>
          <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">concept_count</code>: (Optional) Number of concepts extracted (appears with concepts field)</li>
        </ul>

        <Accordion type="single" collapsible className="mt-8">
          <AccordionItem value="multi-concept">
            <AccordionTrigger className="font-semibold">
              Advanced: Multi-Concept Search
            </AccordionTrigger>
            <AccordionContent className="space-y-4 pt-4">
              <p className="t-body">
                Enable <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">enable_multi_concept: true</code> to activate AI-powered query analysis that
                automatically extracts 1-3 key concepts from natural language queries. This feature performs
                parallel vector searches for each concept and intelligently deduplicates results, significantly
                improving search accuracy for complex or multi-topic queries.
              </p>

              <h5 className="t-h4 mt-6 mb-3">How It Works:</h5>
              <ol className="t-body space-y-2 list-decimal pl-5">
                <li className="t-body"><strong>1. Concept Extraction:</strong> AI analyzes your query and identifies distinct concepts (e.g., "quantum computing and blockchain" → ["quantum computing", "blockchain"])</li>
                <li className="t-body"><strong>2. Parallel Search:</strong> Each concept is searched independently using vector similarity</li>
                <li className="t-body"><strong>3. Deduplication:</strong> Results are merged and duplicates removed (keeping highest relevance scores)</li>
                <li className="t-body"><strong>4. Unified Reranking:</strong> All unique chunks reranked together using original query for optimal relevance</li>
              </ol>

              <h5 className="t-h4 mt-6 mb-3">Example: Multi-Concept Search</h5>
              <CodeBlock
                code={`curl -X POST https://awrag.io/api/v1/search \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "quantum computing applications and blockchain consensus mechanisms",
    "limit": 10,
    "enable_multi_concept": true
  }'`}
                language="bash"
              />

              <h5 className="t-h4 mt-6 mb-3">Response with Multi-Concept:</h5>
              <CodeBlock
                code={`{
  "success": true,
  "data": {
    "results": [
      {
        "chunk_id": "uuid",
        "document_id": "uuid",
        "document_name": "quantum_research.pdf",
        "content": "Quantum computing applications...",
        "similarity_score": 0.89
      },
      {
        "chunk_id": "uuid",
        "document_id": "uuid",
        "document_name": "blockchain_consensus.pdf",
        "content": "Proof-of-stake consensus mechanisms...",
        "similarity_score": 0.85
      }
    ],
    "query": "quantum computing applications and blockchain consensus mechanisms",
    "result_count": 10,
    "concepts": ["quantum computing applications", "blockchain consensus mechanisms"],
    "concept_count": 2
  }
}`}
                language="json"
              />

              <div className="p-4 border rounded-[var(--r-m)] mt-4">
                <h6 className="t-h4 mb-2">When to Use Multi-Concept Search:</h6>
                <ul className="list-none t-body space-y-1">
                  <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> <strong>Complex queries</strong> with multiple distinct topics</li>
                  <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> <strong>Natural language</strong> questions spanning different concepts</li>
                  <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> <strong>Broad research</strong> requiring comprehensive coverage</li>
                  <li className="t-body"> <X className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" /> <strong>Simple keyword</strong> searches (use default for faster response)</li>
                </ul>
              </div>

              <div className="p-4 border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] rounded-[var(--r-m)] mt-4">
                <h6 className="t-h4 mb-2">Performance Notes:</h6>
                <ul className="t-body space-y-1 list-disc pl-5">
                  <li className="t-body">Multi-concept search is slightly slower due to parallel processing</li>
                  <li className="t-body">Usage tracking counts as <strong>one search</strong> regardless of concepts extracted</li>
                  <li className="t-body">Automatically falls back to single search if concept extraction fails</li>
                  <li className="t-body">Recommended for <strong>quality over speed</strong> use cases</li>
                </ul>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </>
    ),
    prev: { title: "API Reference", href: "/docs/api" },
    next: { title: "List Projects", href: "/docs/list-projects" }
  },

  "list-projects": {
    id: "list-projects",
    title: "List Projects",
    parentSection: "API Reference",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">List Projects</h3>
        <div className="flex items-center gap-2 mb-4">
          <MethodBadge method="GET" />
          <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">/api/v1/projects</code>
        </div>

        <p className="t-body">Retrieve all projects for the authenticated user.</p>

        <h4 className="t-h4 mt-8 mb-3">Example Request</h4>
        <CodeBlock
          code={`curl -X GET https://awrag.io/api/v1/projects \\
  -H "Authorization: Bearer YOUR_TOKEN"`}
          language="bash"
        />
      </>
    ),
    prev: { title: "Search Documents", href: "/docs/search" },
    next: { title: "Upload Document", href: "/docs/upload" }
  },

  upload: {
    id: "upload",
    title: "Upload Document",
    parentSection: "API Reference",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Upload Document</h3>
        <div className="flex items-center gap-2 mb-4">
          <MethodBadge method="POST" />
          <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">/api/v1/upload</code>
        </div>

        <p className="t-body">Upload documents for processing and embedding.</p>

        <h4 className="t-h4 mt-8 mb-3">Form Data</h4>
        <ParamTable
          parameters={[
            {
              name: "file",
              type: "file",
              required: true,
              description: "PDF, DOCX, or TXT file",
            },
            {
              name: "projectId",
              type: "string",
              required: true,
              description: "Target project UUID",
            },
          ]}
        />

        <h4 className="t-h4 mt-8 mb-3">Example Request</h4>
        <CodeBlock
          code={`curl -X POST https://awrag.io/api/v1/upload \\
  -H "Authorization: Bearer YOUR_TOKEN" \\
  -F "file=@document.pdf" \\
  -F "projectId=your-project-uuid"`}
          language="bash"
        />

        <h4 className="t-h4 mt-8 mb-3">Processing Pipeline:</h4>
        <ol className="t-body list-decimal pl-5 space-y-2">
          <li className="t-body">File upload validation</li>
          <li className="t-body">PDF/DOCX text extraction</li>
          <li className="t-body">Text chunking (200 tokens per chunk, 20-token overlap)</li>
          <li className="t-body">Batch embedding generation using advanced AI technology</li>
          <li className="t-body">Vector storage with pgvector</li>
          <li className="t-body">Status update to 'completed'</li>
        </ol>

        <h4 className="t-h4 mt-8 mb-3">Supported File Types:</h4>
        <ul className="t-body list-disc pl-5 space-y-2">
          <li className="t-body">PDF (text extraction via multiple parsers)</li>
          <li className="t-body">DOCX (Word documents)</li>
          <li className="t-body">TXT (plain text)</li>
        </ul>

        <h4 className="t-h4 mt-8 mb-3">File Size Limits:</h4>
        <ul className="t-body list-disc pl-5 space-y-2">
          <li className="t-body">Maximum file size: 10 MB</li>
          <li className="t-body">Maximum document length: ~50,000 words</li>
        </ul>
      </>
    ),
    prev: { title: "List Projects", href: "/docs/list-projects" },
    next: { title: "Health Check", href: "/docs/health" }
  },

  health: {
    id: "health",
    title: "Health Check",
    parentSection: "API Reference",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Health Check</h3>
        <div className="flex items-center gap-2 mb-4">
          <MethodBadge method="GET" />
          <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">/api/v1/health</code>
        </div>

        <p className="t-body">Verify API availability and connectivity.</p>

        <CodeBlock
          code={`{
  "status": "healthy",
  "timestamp": "2025-11-12T15:30:00Z",
  "version": "1.0.0"
}`}
          language="json"
        />
      </>
    ),
    prev: { title: "Upload Document", href: "/docs/upload" },
    next: { title: "Integration Examples", href: "/docs/integration" }
  },

  integrations: {
    id: "integrations",
    title: "Integration Methods",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">Integration Methods</h2>
        <p className="t-body mb-8">
          awRAG provides multiple integration methods to suit different use cases, from direct API access
          to platform-specific AI integrations. Choose the approach that best fits your technical requirements
          and user experience needs.
        </p>

        <div className="grid md:grid-cols-2 gap-8 mb-12">
          <div className="p-6 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h3 className="t-h3 mb-3 flex items-center gap-3">
              <Code2 className="h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              <span>Direct API Integration</span>
            </h3>
            <p className="t-body mb-4">
              Full control via REST API endpoints. Perfect for custom applications, server-side integrations,
              and when you need complete flexibility over the user experience.
            </p>
            <div className="t-caption">
              <strong>Best for:</strong> Custom apps, enterprise integrations, full control
            </div>
          </div>

          <div className="p-6 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h3 className="t-h3 mb-3 flex items-center gap-3">
              <Bot className="h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              <span>Automation Platforms</span>
            </h3>
            <p className="t-body mb-4">
              No-code/low-code integration via platforms like n8n, Zapier, and Make. Connect awRAG
              to your existing workflows without writing custom code.
            </p>
            <div className="t-caption">
              <strong>Best for:</strong> Workflow automation, business processes, no-code solutions
            </div>
          </div>

          <div className="p-6 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h3 className="t-h3 mb-3 flex items-center gap-3">
              <Plug className="h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              <span>MCP Protocol</span>
            </h3>
            <p className="t-body mb-4">
              Universal AI agent connectivity via the Model Context Protocol. Works with any MCP-compatible
              AI platform, providing standardized document search capabilities.
            </p>
            <div className="t-caption">
              <strong>Best for:</strong> AI agents, universal compatibility, future-proof integrations
            </div>
          </div>

          <div className="p-6 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h3 className="t-h3 mb-3 flex items-center gap-3">
              <Palette className="h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              <span>AI Platform Integrations</span>
            </h3>
            <p className="t-body mb-4">
              Platform-specific UI integrations with guided setup flows. Easy one-click connections
              for popular AI platforms like Claude.ai, ChatGPT, and more.
            </p>
            <div className="t-caption">
              <strong>Best for:</strong> End users, quick setup, platform-optimized experience
            </div>
          </div>
        </div>

        <div className="p-6 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-3">Which Integration Method Should You Choose?</h4>
          <ul className="t-body space-y-2 list-disc pl-5">
            <li className="t-body"><strong>Building a custom application?</strong> → Use Direct API Integration</li>
            <li className="t-body"><strong>Connecting existing business tools?</strong> → Use Automation Platforms (n8n, Zapier)</li>
            <li className="t-body"><strong>Building AI agents or tools?</strong> → Use MCP Protocol for maximum compatibility</li>
            <li className="t-body"><strong>End user connecting to Claude.ai, ChatGPT?</strong> → Use AI Platform Integrations</li>
          </ul>
        </div>
      </>
    ),
    prev: { title: "Health Check", href: "/docs/health" },
    next: { title: "Direct API Integration", href: "/docs/direct-api" }
  },

  "direct-api": {
    id: "direct-api",
    title: "Direct API Integration",
    parentSection: "Integration Methods",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Direct API Integration</h3>
        <p className="t-body mb-6">
          Build custom integrations using awRAG's REST API endpoints. This method provides full control
          and flexibility for custom applications, enterprise integrations, and server-side implementations.
        </p>

        <h4 className="t-h4 mt-8 mb-4">Example: Search Function</h4>
        <p className="t-body mb-4">Implement document search in your application:</p>
        <CodeBlock
          code={`async function searchDocuments(query, options = {}) {
  const response = await fetch('https://awrag.io/api/v1/search', {
    method: 'POST',
    headers: {
      'Authorization': \`Bearer \${process.env.AWRAG_API_KEY}\`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      query,
      limit: options.limit || 5,
      projectIds: options.projectIds
    })
  });

  if (!response.ok) {
    throw new Error(\`Search failed: \${response.statusText}\`);
  }

  const data = await response.json();
  return data.results;
}`}
          language="javascript"
        />

        <h4 className="t-h4 mt-8 mb-4">Authentication</h4>
        <p className="t-body mb-4">Two authentication methods are available:</p>
        <div className="space-y-4">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">API Keys (Developer Access)</h5>
            <p className="t-body mb-2">
              Simple, direct access using your personal API key. Best for server-side applications and development.
            </p>
            <CodeBlock
              code="Authorization: Bearer rbx_YOUR_API_KEY_HERE"
              language="text"
            />
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">OAuth 2.0 (Application Access)</h5>
            <p className="t-body mb-2">
              Secure, user-delegated access for applications. Required for accessing user documents on their behalf.
            </p>
            <CodeBlock
              code="Authorization: Bearer oauth_access_token"
              language="text"
            />
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Use Cases</h4>
        <ul className="t-body space-y-2 mb-6 list-disc pl-5">
          <li className="t-body"><strong>Custom web applications</strong> - Integrate document search into your app's UI</li>
          <li className="t-body"><strong>Enterprise systems</strong> - Connect awRAG to CRM, ERP, or internal tools</li>
          <li className="t-body"><strong>Backend services</strong> - Build APIs that leverage awRAG's search capabilities</li>
          <li className="t-body"><strong>Data pipelines</strong> - Automate document processing and analysis workflows</li>
          <li className="t-body"><strong>Mobile applications</strong> - Add intelligent document search to mobile apps</li>
        </ul>

        <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-m)]">
          <h5 className="t-h4 mb-2">Pro Tip</h5>
          <p className="t-body">
            Start with API keys for development and testing, then implement OAuth 2.0 when you're ready
            to access user documents in production. This gives you the fastest path to integration.
          </p>
        </div>
      </>
    ),
    prev: { title: "Integration Methods", href: "/docs/integrations" },
    next: { title: "Automation Platforms", href: "/docs/automation" }
  },

  automation: {
    id: "automation",
    title: "Automation Platforms",
    parentSection: "Integration Methods",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Automation Platforms</h3>
        <p className="t-body mb-6">
          Connect awRAG to your existing workflows using popular no-code and low-code automation platforms.
          Perfect for integrating document search into business processes without custom development.
        </p>

        <h4 className="t-h4 mt-8 mb-4">n8n Integration</h4>
        <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] mb-6">
          <h5 className="t-h4 mb-3 flex items-center gap-2">
            <span>Available Now</span>
          </h5>
          <p className="t-body mb-4">
            Use the awRAG HTTP Request node in n8n to build powerful document search workflows.
          </p>

          <h6 className="t-h4 mb-2">Example Workflow: Document Search Alert</h6>
          <div className="t-caption bg-[var(--tile)] p-3 rounded-[var(--r-xs)] mb-3">
            <div className="font-mono">
              Cron Trigger → awRAG Search → Email Alert
            </div>
          </div>

          <p className="t-body mb-3"><strong>Configuration:</strong></p>
          <ul className="t-body space-y-1 list-disc pl-5">
            <li className="t-body"><strong>URL:</strong> https://awrag.io/api/v1/search</li>
            <li className="t-body"><strong>Method:</strong> POST</li>
            <li className="t-body"><strong>Headers:</strong> Authorization: Bearer YOUR_API_KEY</li>
            <li className="t-body"><strong>Body:</strong> {`{"query": "quarterly reports", "limit": 10}`}</li>
          </ul>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Zapier Integration</h4>
        <div className="p-4 border border-[var(--warning)] bg-[var(--warning-soft)] rounded-[var(--r-m)] mb-6">
          <h5 className="t-h4 mb-3 flex items-center gap-2">
            <span>Coming Soon</span>
          </h5>
          <p className="t-body mb-4">
            Official Zapier integration with pre-built awRAG triggers and actions is in development.
          </p>

          <h6 className="t-h4 mb-2">Planned Features:</h6>
          <ul className="t-body space-y-1 list-disc pl-5">
            <li className="t-body">Document upload triggers</li>
            <li className="t-body">Search action with natural language queries</li>
            <li className="t-body">Project management actions</li>
            <li className="t-body">Webhook support for real-time updates</li>
          </ul>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Make (formerly Integromat)</h4>
        <div className="p-4 border border-[var(--warning)] bg-[var(--warning-soft)] rounded-[var(--r-m)] mb-6">
          <h5 className="t-h4 mb-3 flex items-center gap-2">
            <span>Coming Soon</span>
          </h5>
          <p className="t-body">
            Native Make integration with visual workflow builder support is planned for Q2 2025.
          </p>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Common Use Cases</h4>
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Business Intelligence</h5>
            <p className="t-body">
              Automatically search documents for KPIs, generate reports, and send alerts when
              specific information is found or updated.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Smart Notifications</h5>
            <p className="t-body">
              Monitor document libraries for mentions of projects, clients, or keywords,
              then automatically notify relevant team members.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Data Synchronization</h5>
            <p className="t-body">
              Keep external systems updated by searching for changes in documents and
              pushing relevant data to CRM, project management, or other tools.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Customer Support</h5>
            <p className="t-body">
              Automatically search knowledge bases when support tickets are created,
              providing agents with relevant documentation instantly.
            </p>
          </div>
        </div>
      </>
    ),
    prev: { title: "Direct API Integration", href: "/docs/direct-api" },
    next: { title: "Chrome Extension (Universal)", href: "/docs/chrome-extension" }
  },

  "chrome-extension": {
    id: "chrome-extension",
    title: "Chrome Extension - Universal AI Access",
    parentSection: "Integration Methods",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Chrome Extension - Universal AI Access</h3>
        <p className="t-body mb-6">
          Access your awRAG knowledge library from any major AI platform with a single Chrome extension.
          Search your documents seamlessly while using Claude.ai, ChatGPT, Perplexity, Gemini, or NotebookLM.
        </p>

        <div className="my-6 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-2">Key Benefits</h4>
          <ul className="t-body space-y-2 list-disc pl-5">
            <li className="t-body"><strong>Universal Compatibility:</strong> One extension works with 5 major AI platforms</li>
            <li className="t-body"><strong>Instant Context Injection:</strong> Automatic or clipboard-based context insertion</li>
            <li className="t-body"><strong>No Platform Lock-in:</strong> Use the same knowledge base across all AI tools</li>
            <li className="t-body"><strong>Simple Keyboard Shortcut:</strong> Cmd+Shift+K (Mac) or Ctrl+Shift+K (Windows)</li>
          </ul>
        </div>

        <div className="my-6 p-4 border-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-3">
            Works with AI-Powered Browsers
          </h4>
          <p className="t-body font-medium mb-2">
            This extension is fully compatible with the latest AI browsers:
          </p>
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>Perplexity Comet Browser</strong>
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>OpenAI ChatGPT Atlas Browser</strong>
            </div>
          </div>
          <p className="t-body mt-3">
            Both browsers are built on Chromium, ensuring seamless compatibility with zero setup required.
          </p>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Browser Compatibility</h4>
        <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] mb-6">
          <p className="t-body mb-4">
            The awRAG Chrome Extension works with all Chromium-based browsers:
          </p>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="flex items-center gap-2 p-3 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-xs)]">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>Perplexity Comet Browser</strong>
            </div>
            <div className="flex items-center gap-2 p-3 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-xs)]">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>OpenAI ChatGPT Atlas</strong>
            </div>
            <div className="flex items-center gap-2 p-3 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-xs)]">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>Google Chrome</strong>
            </div>
            <div className="flex items-center gap-2 p-3 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-xs)]">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>Microsoft Edge</strong>
            </div>
            <div className="flex items-center gap-2 p-3 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-xs)]">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>Brave Browser</strong>
            </div>
            <div className="flex items-center gap-2 p-3 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-xs)]">
              <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
              <strong>Any Chromium Browser</strong>
            </div>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Installation</h4>
        <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] mb-6">
          <h5 className="t-h4 mb-3">Install from Chrome Web Store</h5>
          <p className="t-body mb-4">
            Download and install the awRAG Chrome Extension from the official Chrome Web Store.
          </p>
          <div className="bg-[var(--tile)] p-3 rounded-[var(--r-xs)] mb-4">
            <a
              href="https://chrome.google.com/webstore"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-text)] hover:underline font-medium"
            >
              Chrome Web Store - awRAG Extension
            </a>
          </div>

          <h5 className="t-h4 mb-3 mt-6">API Key Configuration</h5>
          <p className="t-body mb-3">
            After installation, configure your awRAG API key:
          </p>
          <ol className="t-body space-y-2 list-decimal list-inside">
            <li className="t-body">Click the awRAG extension icon in your Chrome toolbar</li>
            <li className="t-body">Navigate to Settings</li>
            <li className="t-body">Enter your API key from the <a href="/app/dashboard" className="text-[var(--accent-text)] hover:underline">awRAG Dashboard</a></li>
            <li className="t-body">Save and you're ready to go.</li>
          </ol>
        </div>

        <h4 className="t-h4 mt-8 mb-4">How to Use</h4>
        <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)] mb-6">
          <p className="t-body mb-4">
            Using the awRAG Chrome extension is incredibly simple:
          </p>

          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 bg-[var(--accent-soft)] rounded-[var(--r-pill)] flex items-center justify-center font-semibold text-[var(--accent-text)]">
                1
              </div>
              <div className="flex-1">
                <p className="t-body font-medium">Open any supported AI platform</p>
                <p className="t-body">Navigate to Claude.ai, ChatGPT, Perplexity, or Gemini</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 bg-[var(--accent-soft)] rounded-[var(--r-pill)] flex items-center justify-center font-semibold text-[var(--accent-text)]">
                2
              </div>
              <div className="flex-1">
                <p className="t-body font-medium">Type your question</p>
                <p className="t-body">Enter your query in the AI chat interface</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 bg-[var(--accent-soft)] rounded-[var(--r-pill)] flex items-center justify-center font-semibold text-[var(--accent-text)]">
                3
              </div>
              <div className="flex-1">
                <p className="t-body font-medium">Press the keyboard shortcut</p>
                <p className="t-body">
                  <span className="font-mono bg-[var(--tile)] px-2 py-1 rounded-[var(--r-xs)]">Cmd+Shift+K</span> (Mac) or{" "}
                  <span className="font-mono bg-[var(--tile)] px-2 py-1 rounded-[var(--r-xs)]">Ctrl+Shift+K</span> (Windows)
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 bg-[var(--accent-soft)] rounded-[var(--r-pill)] flex items-center justify-center font-semibold text-[var(--accent-text)]">
                4
              </div>
              <div className="flex-1">
                <p className="t-body font-medium">Context automatically added</p>
                <p className="t-body">
                  Relevant context from your awRAG library is injected (or copied to clipboard for Perplexity)
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-8 h-8 bg-[var(--accent-soft)] rounded-[var(--r-pill)] flex items-center justify-center font-semibold text-[var(--accent-text)]">
                5
              </div>
              <div className="flex-1">
                <p className="t-body font-medium">Submit to AI</p>
                <p className="t-body">Send your enriched query to get context-aware answers</p>
              </div>
            </div>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Advanced Multi-Concept Search</h4>
        <div className="my-6 p-5 border border-[var(--accent-line)] rounded-[var(--r-m)]">
          <p className="t-body mb-4">
            The awRAG Chrome extension automatically analyzes your queries using AI to extract multiple concepts,
            delivering more comprehensive search results without any configuration needed.
          </p>

          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <Brain className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              <div>
                <p className="t-body font-semibold">Intelligent Query Analysis</p>
                <p className="t-body">
                  AI extracts 1-3 key concepts from your natural language queries automatically
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Zap className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              <div>
                <p className="t-body font-semibold">Parallel Search & Deduplication</p>
                <p className="t-body">
                  Each concept is searched independently, then results are merged and duplicates removed
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Target className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              <div>
                <p className="t-body font-semibold">Better Results for Complex Queries</p>
                <p className="t-body">
                  Perfect for multi-topic searches like "quantum computing and blockchain consensus"
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 p-3 bg-[var(--tile)] rounded-[var(--r-xs)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)]">
            <p className="t-body">
              <strong>Example:</strong> Query
              <span className="font-mono mx-1">"AI safety and ethics"</span>
              → Searches both <span className="font-semibold">"AI safety"</span> and <span className="font-semibold">"ethics"</span>
              separately → Returns comprehensive results covering both topics.
            </p>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Platform Support</h4>
        <div className="overflow-x-auto mb-6">
          <table className="w-full border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <thead>
              <tr className="bg-[var(--tile)]">
                <th className="t-label text-left p-3 font-semibold border-b border-[var(--card-hair)]">AI Platform</th>
                <th className="t-label text-left p-3 font-semibold border-b border-[var(--card-hair)]">Status</th>
                <th className="t-label text-left p-3 font-semibold border-b border-[var(--card-hair)]">Injection Method</th>
                <th className="t-label text-left p-3 font-semibold border-b border-[var(--card-hair)]">Notes</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-[var(--card-hair)]">
                <td className="t-small p-3 font-medium">Claude.ai</td>
                <td className="t-small p-3">
                  <span className="t-caption inline-flex items-center gap-1 px-2 py-1 bg-[var(--success-soft)] rounded-[var(--r-xs)]">
                    Automatic
                  </span>
                </td>
                <td className="t-small p-3">Direct Injection</td>
                <td className="t-small p-3">Seamless context insertion</td>
              </tr>
              <tr className="border-b border-[var(--card-hair)]">
                <td className="t-small p-3 font-medium">ChatGPT</td>
                <td className="t-small p-3">
                  <span className="t-caption inline-flex items-center gap-1 px-2 py-1 bg-[var(--success-soft)] rounded-[var(--r-xs)]">
                    Automatic
                  </span>
                </td>
                <td className="t-small p-3">Direct Injection</td>
                <td className="t-small p-3">Seamless context insertion</td>
              </tr>
              <tr className="border-b border-[var(--card-hair)]">
                <td className="t-small p-3 font-medium">Gemini</td>
                <td className="t-small p-3">
                  <span className="t-caption inline-flex items-center gap-1 px-2 py-1 bg-[var(--success-soft)] rounded-[var(--r-xs)]">
                    Automatic
                  </span>
                </td>
                <td className="t-small p-3">Direct Injection</td>
                <td className="t-small p-3">Seamless context insertion</td>
              </tr>
              <tr className="border-b border-[var(--card-hair)]">
                <td className="t-small p-3 font-medium">Perplexity</td>
                <td className="t-small p-3">
                  <span className="t-caption inline-flex items-center gap-1 px-2 py-1 bg-[var(--accent-soft)] rounded-[var(--r-xs)]">
                    Clipboard
                  </span>
                </td>
                <td className="t-small p-3">Copy & Paste</td>
                <td className="t-small p-3">
                  Context copied to clipboard (Lexical editor workaround)
                </td>
              </tr>
              <tr>
                <td className="t-small p-3 font-medium">Google NotebookLM</td>
                <td className="t-small p-3">
                  <span className="t-caption inline-flex items-center gap-1 px-2 py-1 bg-[var(--warning-soft)] rounded-[var(--r-xs)]">
                    Source Library
                  </span>
                </td>
                <td className="t-small p-3">Source Addition</td>
                <td className="t-small p-3">
                  Add context as persistent source (see setup below for optimal flow)
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <h4 className="t-h4 mt-8 mb-4">AI Browser Setup</h4>
        <p className="t-body mb-4">
          The extension works seamlessly with AI-powered browsers. Here's how to set it up:
        </p>

        <div className="space-y-6 mb-6">
          <div className="p-4 border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] rounded-[var(--r-m)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex-shrink-0 w-10 h-10 bg-[var(--accent-soft)] rounded-[var(--r-pill)] flex items-center justify-center">
                <Search className="h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              </div>
              <h5 className="t-h4">Perplexity Comet Browser</h5>
            </div>

            <div className="space-y-3 ml-13">
              <div>
                <p className="t-body font-semibold mb-1">Platform Availability</p>
                <p className="t-body">
                  Windows 10/11 | macOS (Apple Silicon) | Android
                </p>
              </div>

              <div>
                <p className="t-body font-semibold mb-1">Installation</p>
                <ol className="t-body space-y-1 list-decimal list-inside">
                  <li className="t-body">Visit the Chrome Web Store</li>
                  <li className="t-body">Search for "awRAG Chrome Extension"</li>
                  <li className="t-body">Click <strong>"Add to Comet"</strong></li>
                  <li className="t-body">Configure your API key in extension settings</li>
                </ol>
              </div>

              <div>
                <p className="t-body font-semibold mb-1">Extension Management</p>
                <p className="t-body">
                  Access your extensions at <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5 dark:bg-[var(--accent-soft)]">comet://extensions/</code>
                </p>
              </div>

              <div className="p-3 bg-[var(--tile)] rounded-[var(--r-xs)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)]">
                <p className="t-body">
                  <strong>Chromium-Based:</strong> Comet is built on Chromium, ensuring 100% compatibility with the awRAG extension.
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] bg-[var(--tile)] rounded-[var(--r-m)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex-shrink-0 w-10 h-10 bg-[var(--accent-soft)] rounded-[var(--r-pill)] flex items-center justify-center">
                <Bot className="h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              </div>
              <h5 className="t-h4">OpenAI ChatGPT Atlas Browser</h5>
            </div>

            <div className="space-y-3 ml-13">
              <div>
                <p className="t-body font-semibold mb-1">Platform Availability</p>
                <p className="t-body">
                  macOS | ⏳ Windows, iOS, Android (coming soon)
                </p>
              </div>

              <div>
                <p className="t-body font-semibold mb-1">Installation</p>
                <ol className="t-body space-y-1 list-decimal list-inside">
                  <li className="t-body">Open the Chrome Web Store in Atlas</li>
                  <li className="t-body">Search for "awRAG Chrome Extension"</li>
                  <li className="t-body">Click <strong>"Add to Chrome"</strong> (Atlas is recognized as Chromium)</li>
                  <li className="t-body">Configure your API key in extension settings</li>
                </ol>
              </div>

              <div>
                <p className="t-body font-semibold mb-1">Extension Compatibility</p>
                <p className="t-body">
                  All Chrome extensions work natively in Atlas with full API compatibility.
                </p>
              </div>

              <div className="p-3 bg-[var(--tile)] rounded-[var(--r-xs)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)]">
                <p className="t-body">
                  <strong>Chromium-Based:</strong> Atlas uses Chromium's web engine with OpenAI's custom OWL architecture, maintaining full extension support.
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 border-[var(--success)] bg-[var(--success-soft)] rounded-[var(--r-m)]">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex-shrink-0 w-10 h-10 bg-[var(--success-soft)] rounded-[var(--r-pill)] flex items-center justify-center">
                <BookOpen className="h-5 w-5 shrink-0 text-[var(--ink-2)]" aria-hidden="true" />
              </div>
              <h5 className="t-h4">Google NotebookLM</h5>
            </div>

            <div className="space-y-3 ml-13">
              <div>
                <p className="t-body font-semibold mb-1">Platform Availability</p>
                <p className="t-body">
                  Web-based (All platforms - Windows, macOS, Linux, ChromeOS)
                </p>
              </div>

              <div>
                <p className="t-body font-semibold mb-1">Optimal Usage Flow</p>
                <p className="t-body mb-2">
                  NotebookLM has query length limitations, so we use a different approach:
                </p>
                <ol className="t-body space-y-1 list-decimal list-inside">
                  <li className="t-body">In NotebookLM, click <strong>"Add new source"</strong> → <strong>"Text"</strong></li>
                  <li className="t-body">Enter your topic title in the text field</li>
                  <li className="t-body">Press <strong>Cmd+Shift+K</strong> (Mac) or <strong>Ctrl+Shift+K</strong> (Windows)</li>
                  <li className="t-body">Context from your awRAG library is injected into the source input field</li>
                  <li className="t-body">Click <strong>"Add to sources"</strong></li>
                </ol>
              </div>

              <div>
                <p className="t-body font-semibold mb-1">Why This Works Better</p>
                <ul className="list-none t-body space-y-1">
                  <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> <strong>Bypasses query length limits</strong> - Context added as source, not query</li>
                  <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> <strong>Persistent library</strong> - Build your NotebookLM library with awRAG content</li>
                  <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> <strong>Cleaner UX</strong> - Sources are organized and reusable across queries</li>
                  <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> <strong>Multiple sessions</strong> - Sources persist across NotebookLM sessions</li>
                </ul>
              </div>

              <div className="p-3 bg-[var(--success-soft)] rounded-[var(--r-xs)] border border-[var(--success)]">
                <p className="t-body">
                  <strong>Pro Tip:</strong> Create separate NotebookLM sources for different topics from your awRAG library. This gives you an organized, topic-based knowledge library that works across all NotebookLM conversations.
                </p>
              </div>
            </div>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Troubleshooting</h4>
        <div className="space-y-4 mb-6">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Browser Permissions</h5>
            <p className="t-body mb-2">
              The extension requires permissions to access and modify content on AI platform websites.
            </p>
            <p className="t-body">
              <strong>Solution:</strong> When installing, click "Allow" when Chrome requests permissions.
              You can review permissions in Chrome → Extensions → awRAG → Details.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Clipboard Permission (Perplexity)</h5>
            <p className="t-body mb-2">
              Perplexity uses a clipboard-based approach due to its Lexical editor architecture.
            </p>
            <p className="t-body">
              <strong>Solution:</strong> Grant clipboard permissions when prompted. After pressing the shortcut,
              paste the context manually with Cmd+V (Mac) or Ctrl+V (Windows).
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">⌨️ Keyboard Shortcut Conflicts</h5>
            <p className="t-body mb-2">
              The default shortcut might conflict with other extensions or system shortcuts.
            </p>
            <p className="t-body">
              <strong>Solution:</strong> Go to Chrome → Extensions → Keyboard shortcuts and customize the
              awRAG shortcut to avoid conflicts.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">API Key Issues</h5>
            <p className="t-body mb-2">
              Extension not working or showing authentication errors.
            </p>
            <p className="t-body">
              <strong>Solution:</strong> Verify your API key in the extension settings. Get a fresh key from the{" "}
              <a href="/app/dashboard" className="text-[var(--accent-text)] hover:underline">awRAG Dashboard</a> if needed.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Context Not Appearing</h5>
            <p className="t-body mb-2">
              Context injection doesn't work on specific AI platforms.
            </p>
            <p className="t-body">
              <strong>Solution:</strong> Ensure you're on the correct page (chat interface), refresh the page,
              and check if the extension is enabled for that domain in Chrome settings.
            </p>
          </div>
        </div>

        <div className="my-6 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-2">Pro Tip</h4>
          <p className="t-body">
            For the best experience, keep your awRAG knowledge library organized with clear project names.
            The extension will search across all your projects, so well-structured content leads to better AI responses.
          </p>
        </div>
      </>
    ),
    prev: { title: "Automation Platforms", href: "/docs/automation" },
    next: { title: "MCP Protocol", href: "/docs/mcp-protocol" }
  },

  mcp: {
    id: "mcp",
    title: "MCP Integration",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">MCP Integration</h2>

        <p className="t-body mb-6">
          Connect Claude.ai directly to your awRAG document library using the Model Context Protocol (MCP).
          This integration enables Claude to search your uploaded documents in real-time during conversations.
        </p>

        <h3 className="t-h3 mt-10 mb-4">Overview</h3>
        <p className="t-body">
          The awRAG MCP Server provides a standardized way for Claude.ai to access your document library.
          Once connected, you can ask Claude questions about your documents, and it will automatically search
          your awRAG knowledge base to provide accurate, source-backed answers.
        </p>

        <div className="my-6 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-2">Key Benefits</h4>
          <ul className="t-body space-y-2 list-disc pl-5">
            <li className="t-body"><strong>Universal Compatibility:</strong> Your documents work with any AI platform via MCP</li>
            <li className="t-body"><strong>Real-time Search:</strong> Claude queries your documents during active conversations</li>
            <li className="t-body"><strong>Secure Access:</strong> OAuth 2.0 authentication with user-scoped data isolation</li>
            <li className="t-body"><strong>No Vendor Lock-in:</strong> Your knowledge base remains portable across AI assistants</li>
          </ul>
        </div>
      </>
    ),
    prev: { title: "Integration Examples", href: "/docs/integration" },
    next: { title: "What is MCP?", href: "/docs/mcp-overview" }
  },

  "mcp-overview": {
    id: "mcp-overview",
    title: "What is MCP?",
    parentSection: "MCP Integration",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">What is MCP?</h3>
        <p className="t-body mb-4">
          The Model Context Protocol (MCP) is an open standard that enables AI models to securely connect to external data sources and tools.
          MCP breaks vendor lock-in by allowing you to use the same data with any AI model that supports the protocol.
        </p>

        <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)] mb-6">
          <p className="t-body">
            <strong>Universal Standard:</strong> MCP works with ANY AI model that supports the protocol; not just Claude.ai.
            Upload your documents once, query with any compatible AI.
          </p>
        </div>

        <div className="space-y-4 mb-6">
          <h4 className="t-h4">Why MCP Matters</h4>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
              <h5 className="t-h4 mb-2">Breaks Vendor Lock-in</h5>
              <p className="t-body">
                Your documents aren't trapped in one AI platform. Switch between GPT, Claude, Gemini, or any MCP-compatible model.
              </p>
            </div>
            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
              <h5 className="t-h4 mb-2">Security First</h5>
              <p className="t-body">
                Built-in authentication ensures your data stays secure across all AI interactions.
              </p>
            </div>
            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
              <h5 className="t-h4 mb-2">Future Proof</h5>
              <p className="t-body">
                As new AI models add MCP support, you automatically get access without rebuilding your knowledge base.
              </p>
            </div>
            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
              <h5 className="t-h4 mb-2">Standardized</h5>
              <p className="t-body">
                Industry-standard protocol means consistent behavior across all AI platforms that support it.
              </p>
            </div>
          </div>
        </div>

      </>
    ),
    prev: { title: "MCP Integration", href: "/docs/mcp" },
    next: { title: "awRAG MCP Server", href: "/docs/mcp-server-setup" }
  },

  "mcp-server-setup": {
    id: "mcp-server-setup",
    title: "awRAG MCP Server",
    parentSection: "MCP Integration",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">awRAG MCP Server Setup</h3>

        <h4 className="t-h4 mt-6 mb-3">Prerequisites</h4>
        <ul className="t-body space-y-2 mb-6 list-disc pl-5">
          <li className="t-body">Active Claude.ai account (Pro or Teams plan recommended)</li>
          <li className="t-body">awRAG account with documents uploaded and indexed</li>
          <li className="t-body">At least one project with processed documents in your awRAG library</li>
        </ul>

        <h4 className="t-h4 mt-6 mb-3">Connection Steps</h4>
        <ol className="t-body space-y-3 mb-6 list-decimal pl-5">
          <li className="t-body">
            <strong>Open Claude.ai Settings:</strong> Navigate to your Claude.ai account settings and locate
            the "Integrations" or "MCP Servers" section.
          </li>
          <li className="t-body">
            <strong>Add awRAG MCP Server:</strong> Click "Add Server" and enter the awRAG MCP endpoint:
            <CodeBlock
              code="https://awrag.io/api/v1/mcp"
              language="text"
            />
          </li>
          <li className="t-body">
            <strong>Authorize Access:</strong> You'll be redirected to awRAG's OAuth authorization page.
            Log in with your awRAG credentials and grant Claude.ai read access to your documents.
          </li>
          <li className="t-body">
            <strong>Confirm Connection:</strong> Return to Claude.ai settings and verify the awRAG server
            shows as "Connected" with a green status indicator.
          </li>
          <li className="t-body">
            <strong>Enable in Conversations:</strong> In any Claude conversation, toggle the awRAG integration
            to activate document search capabilities.
          </li>
        </ol>

      </>
    ),
    prev: { title: "What is MCP?", href: "/docs/mcp-overview" },
    next: { title: "MCP Commands", href: "/docs/mcp-commands" }
  },

  "mcp-commands": {
    id: "mcp-commands",
    title: "MCP Commands",
    parentSection: "MCP Integration",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">MCP Commands and Functions</h3>
        <p className="t-body mb-4">
          The awRAG MCP server provides these commands that AI models can use to interact with your documents.
          You can reference these when working with any MCP-compatible AI:
        </p>

        <div className="space-y-4 mb-6">
          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <p className="t-body font-semibold mb-2">Example 1: Topic-based Search</p>
            <CodeBlock
              code='"Search my documents about machine learning optimization techniques"'
              language="text"
            />
            <p className="t-body mt-2">
              Claude will search across all your documents for content related to ML optimization,
              returning the most relevant passages with source citations.
            </p>
          </div>

          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <p className="t-body font-semibold mb-2">Example 2: Project-specific Query</p>
            <CodeBlock
              code='"Find research papers related to neural networks in my AI Research project"'
              language="text"
            />
            <p className="t-body mt-2">
              Narrows the search to documents within a specific project, useful when you have
              documents organized by topic or research area.
            </p>
          </div>

          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <p className="t-body font-semibold mb-2">Example 3: Analytical Question</p>
            <CodeBlock
              code='"What do my uploaded documents say about climate change mitigation strategies?"'
              language="text"
            />
            <p className="t-body mt-2">
              Claude will search your documents and synthesize findings, providing a comprehensive
              answer based on multiple sources from your knowledge base.
            </p>
          </div>

          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <p className="t-body font-semibold mb-2">Example 4: Comparative Analysis</p>
            <CodeBlock
              code='"Compare what my documents say about transformer architectures versus traditional RNNs"'
              language="text"
            />
            <p className="t-body mt-2">
              Claude can perform comparative analysis across your documents, identifying key differences
              and similarities between concepts.
            </p>
          </div>
        </div>

      </>
    ),
    prev: { title: "awRAG MCP Server", href: "/docs/mcp-server-setup" },
    next: { title: "Troubleshooting", href: "/docs/mcp-troubleshooting" }
  },

  "mcp-troubleshooting": {
    id: "mcp-troubleshooting",
    title: "Troubleshooting",
    parentSection: "MCP Integration",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Troubleshooting</h3>

        <Accordion type="single" collapsible className="mb-6">
          <AccordionItem value="connection-fails">
            <AccordionTrigger className="font-semibold">
              Connection fails during setup
            </AccordionTrigger>
            <AccordionContent className="space-y-2">
              <p className="t-body"><strong>Solution:</strong></p>
              <ul className="t-body list-disc list-inside space-y-1">
                <li className="t-body">Verify you entered the correct MCP endpoint: <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">https://awrag.io/api/v1/mcp</code></li>
                <li className="t-body">Check your awRAG account credentials are valid</li>
                <li className="t-body">Ensure you have an active internet connection</li>
                <li className="t-body">Try removing and re-adding the MCP server in Claude.ai settings</li>
              </ul>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="no-results">
            <AccordionTrigger className="font-semibold">
              No results returned when searching
            </AccordionTrigger>
            <AccordionContent className="space-y-2">
              <p className="t-body"><strong>Solution:</strong></p>
              <ul className="t-body list-disc list-inside space-y-1">
                <li className="t-body">Verify documents are uploaded and successfully processed in your awRAG dashboard</li>
                <li className="t-body">Check that vector embeddings have been generated (processing status shows "Complete")</li>
                <li className="t-body">Try broader search queries - very specific queries may not match your document content</li>
                <li className="t-body">Ensure you're searching within projects that contain documents</li>
              </ul>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="auth-errors">
            <AccordionTrigger className="font-semibold">
              Authentication or authorization errors
            </AccordionTrigger>
            <AccordionContent className="space-y-2">
              <p className="t-body"><strong>Solution:</strong></p>
              <ul className="t-body list-disc list-inside space-y-1">
                <li className="t-body">Re-authorize the awRAG integration in Claude.ai settings</li>
                <li className="t-body">Check that your OAuth token hasn't expired (default: 30-day expiration)</li>
                <li className="t-body">Log out and log back in to awRAG to refresh your session</li>
                <li className="t-body">Verify your awRAG account is in good standing (not suspended or expired)</li>
              </ul>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="tool-not-appearing">
            <AccordionTrigger className="font-semibold">
              Search tool not appearing in conversation
            </AccordionTrigger>
            <AccordionContent className="space-y-2">
              <p className="t-body"><strong>Solution:</strong></p>
              <ul className="t-body list-disc list-inside space-y-1">
                <li className="t-body">Toggle the awRAG integration in the conversation settings panel</li>
                <li className="t-body">Verify the MCP server shows as "Connected" in Claude.ai settings</li>
                <li className="t-body">Start a new conversation - some conversations may not have MCP enabled</li>
                <li className="t-body">Check Claude.ai service status - MCP features may be temporarily unavailable</li>
              </ul>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

      </>
    ),
    prev: { title: "MCP Commands", href: "/docs/mcp-commands" },
    next: { title: "Technical Details", href: "/docs/mcp-technical" }
  },

  "mcp-technical": {
    id: "mcp-technical",
    title: "Technical Implementation",
    parentSection: "MCP Integration",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Technical Implementation</h3>

        <div className="space-y-4 mb-6">
          <div>
            <h4 className="t-h4 mb-2">Transport Protocol</h4>
            <ul className="t-body list-disc list-inside space-y-1">
              <li className="t-body">Protocol: MCP Streamable HTTP (2025-03-26 specification)</li>
              <li className="t-body">Supported Methods: POST (JSON-RPC 2.0), GET (server info)</li>
              <li className="t-body">SSE Streaming: Not supported (returns 405 Method Not Allowed)</li>
              <li className="t-body">Session Management: Stateless (no session ID required)</li>
            </ul>
          </div>

          <div>
            <h4 className="t-h4 mb-2">MCP Endpoint</h4>
            <CodeBlock
              code="https://awrag.io/api/v1/mcp"
              language="text"
            />
            <p className="t-body mt-1">
              Primary MCP server endpoint for Claude.ai integration
            </p>
          </div>

          <div>
            <h4 className="t-h4 mb-2">OAuth Discovery Endpoint</h4>
            <CodeBlock
              code="https://awrag.io/.well-known/oauth-authorization-server"
              language="text"
            />
            <p className="t-body mt-1">
              OAuth 2.0 server metadata for automatic client configuration
            </p>
          </div>

          <div>
            <h4 className="t-h4 mb-2">Protocol Version</h4>
            <CodeBlock
              code="MCP 2025-03-26 (Streamable HTTP)"
              language="text"
            />
            <p className="t-body mt-1">
              Model Context Protocol with Streamable HTTP transport (GET/POST support)
            </p>
          </div>

          <div>
            <h4 className="t-h4 mb-2">Supported Operations</h4>
            <CodeBlock
              code={`Tool: search_documents
Type: Read-only (non-destructive)
Description: Search user's document library using vector similarity
Parameters:
  - query (required): Natural language search query
  - project_ids (optional): Filter by specific project UUIDs
  - limit (optional): Number of documents returned (default: 5)`}
              language="text"
            />
          </div>

          <div>
            <h4 className="t-h4 mb-2">Security</h4>
            <ul className="t-body list-disc list-inside space-y-1">
              <li className="t-body">OAuth 2.0 with PKCE (Proof Key for Code Exchange)</li>
              <li className="t-body">Row Level Security (RLS) for multi-tenant data isolation</li>
              <li className="t-body">TLS 1.3 encryption for all API communication</li>
              <li className="t-body">Access tokens expire after 30 days (configurable)</li>
              <li className="t-body">Refresh tokens for seamless re-authorization</li>
            </ul>
          </div>
        </div>

        <div className="my-8 p-6 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-3">Need Help?</h4>
          <p className="t-body mb-4">
            For additional support with MCP integration, contact our team:
          </p>
          <ul className="t-body space-y-2 list-disc pl-5">
            <li className="t-body"><strong>Email:</strong> <a href="mailto:support@awrag.io" className="text-[var(--accent-text)] hover:underline">support@awrag.io</a></li>
            <li className="t-body"><strong>Documentation:</strong> <a href="/docs" className="text-[var(--accent-text)] hover:underline">awRAG API Docs</a></li>
            <li className="t-body"><strong>Privacy Policy:</strong> <a href="/privacy-policy" className="text-[var(--accent-text)] hover:underline">https://awrag.io/privacy-policy</a></li>
          </ul>
        </div>
      </>
    ),
    prev: { title: "Troubleshooting", href: "/docs/mcp-troubleshooting" },
    next: { title: "AI Platform Integrations", href: "/docs/ai-platforms" }
  },

  "claude-connector": {
    id: "claude-connector",
    title: "Claude.ai Custom Connector",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">Claude.ai Custom Connector</h2>

        <div className="my-6 p-6 border border-[var(--accent-line)] rounded-[var(--r-m)]">
          <h3 className="t-h3 mb-3 text-[var(--accent-text)]">Connect awRAG to Claude.ai in 3 Minutes</h3>
          <p className="t-body mb-4">
            Transform your Claude conversations with instant access to your entire document library.
            This integration lets Claude search your uploaded documents in real-time to provide accurate,
            source-backed answers from your own knowledge base.
          </p>
          <div className="t-caption flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-1 rounded-[var(--r-pill)] bg-[var(--success-soft)] border border-[var(--success)]">
              Quick Setup
            </span>
            <span className="inline-flex items-center px-2 py-1 rounded-[var(--r-pill)] bg-[var(--accent-soft)] border border-[var(--accent-line)]">
              Secure OAuth
            </span>
            <span className="inline-flex items-center px-2 py-1 rounded-[var(--r-pill)] bg-[var(--accent-soft)] border border-[var(--accent-line)]">
              Universal Access
            </span>
          </div>
        </div>

        <h3 className="t-h3 mt-10 mb-4">Why Use Custom Connectors?</h3>
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h4 className="t-h4 mb-2 flex items-center gap-2">
              <span>Real-time Document Search</span>
            </h4>
            <p className="t-body">
              Claude automatically searches your awRAG document library during conversations,
              providing instant access to your knowledge base without manual uploads.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h4 className="t-h4 mb-2 flex items-center gap-2">
              <span>Secure & Private</span>
            </h4>
            <p className="t-body">
              OAuth 2.0 authentication ensures your documents remain secure. Claude only accesses
              search results on-demand - your full library stays private.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h4 className="t-h4 mb-2 flex items-center gap-2">
              <span>No Vendor Lock-in</span>
            </h4>
            <p className="t-body">
              Your documents remain in awRAG, accessible by any AI platform. Switch between
              Claude, ChatGPT, or other tools while keeping the same knowledge base.
            </p>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h4 className="t-h4 mb-2 flex items-center gap-2">
              <span>Source Citations</span>
            </h4>
            <p className="t-body">
              Every answer includes document names, relevance scores, and specific content chunks,
              so you always know where information comes from.
            </p>
          </div>
        </div>

        <h3 className="t-h3 mt-10 mb-4">Prerequisites</h3>
        <div className="space-y-3 mb-8">
          <div className="flex items-center gap-3">
            <Check className="h-6 w-6 shrink-0 text-[var(--success)]" aria-hidden="true" />
            <span><strong>Claude.ai account</strong> - Pro, Team, or Enterprise plan required for Custom Connectors</span>
          </div>
          <div className="flex items-center gap-3">
            <Check className="h-6 w-6 shrink-0 text-[var(--success)]" aria-hidden="true" />
            <span><strong>awRAG.io account</strong> with uploaded and processed documents</span>
          </div>
          <div className="flex items-center gap-3">
            <Check className="h-6 w-6 shrink-0 text-[var(--success)]" aria-hidden="true" />
            <span><strong>3 minutes</strong> for one-time setup</span>
          </div>
        </div>

        <div className="my-8 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-2">Quick Tip</h4>
          <p className="t-body">
            Make sure your documents are fully processed in awRAG (status shows "Complete") before connecting.
            This ensures Claude can immediately find relevant content when you start asking questions.
          </p>
        </div>
      </>
    ),
    prev: { title: "Technical Details", href: "/docs/mcp-technical" },
    next: { title: "Claude Setup", href: "/docs/claude-setup" }
  },

  "claude-setup": {
    id: "claude-setup",
    title: "Claude Setup",
    parentSection: "Claude.ai Custom Connector",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Step-by-Step Setup Guide</h3>
        <p className="t-body mb-6">
          Follow these exact steps to connect your awRAG document library to Claude.ai.
          The entire process takes about 3 minutes and only needs to be done once.
        </p>

        <div className="space-y-8">
          <div className="relative pl-8 border-l-2 border-[var(--accent-line)]">
            <div className="absolute -left-[9px] top-0 w-5 h-5 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">
              <span className="t-caption font-bold text-[var(--ink)]">1</span>
            </div>
            <h4 className="t-h4 mb-3">Open Claude.ai Settings</h4>
            <ol className="t-body space-y-2 mb-4 list-decimal pl-5">
              <li className="t-body">Sign in to <strong><a href="https://claude.ai" className="text-[var(--accent-text)] hover:underline">claude.ai</a></strong></li>
              <li className="t-body">Click your <strong>profile icon</strong> (top-right corner)</li>
              <li className="t-body">Select <strong>"Settings"</strong> from the dropdown menu</li>
            </ol>
          </div>

          <div className="relative pl-8 border-l-2 border-[var(--accent-line)]">
            <div className="absolute -left-[9px] top-0 w-5 h-5 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">
              <span className="t-caption font-bold text-[var(--ink)]">2</span>
            </div>
            <h4 className="t-h4 mb-3">Add Custom Connector</h4>
            <ol className="t-body space-y-2 mb-4 list-decimal pl-5">
              <li className="t-body">Click <strong>"Connectors"</strong> in the left sidebar</li>
              <li className="t-body">Click <strong>"Add connector"</strong> button</li>
              <li className="t-body">Select <strong>"Custom connector"</strong> from the options</li>
            </ol>
          </div>

          <div className="relative pl-8 border-l-2 border-[var(--accent-line)]">
            <div className="absolute -left-[9px] top-0 w-5 h-5 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">
              <span className="t-caption font-bold text-[var(--ink)]">3</span>
            </div>
            <h4 className="t-h4 mb-3">Configure Connection Details</h4>
            <p className="t-body mb-3">Enter these exact values in the connector configuration form:</p>
            <div className="bg-[var(--tile)] p-4 rounded-[var(--r-m)] border space-y-3">
              <div className="grid grid-cols-[140px_1fr] gap-4 items-center">
                <span className="font-semibold">Connection Name:</span>
                <CodeBlock code="awRAG.io Documents" language="text" />
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-4 items-center">
                <span className="font-semibold">Server URL:</span>
                <CodeBlock code="https://awrag.io/api/v1/mcp" language="text" />
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-4 items-center">
                <span className="font-semibold">Display Name:</span>
                <CodeBlock code="awRAG" language="text" />
              </div>
              <div className="grid grid-cols-[140px_1fr] gap-4 items-center">
                <span className="font-semibold">Description:</span>
                <CodeBlock code="Access your uploaded documents" language="text" />
              </div>
            </div>
          </div>

          <div className="relative pl-8 border-l-2 border-[var(--accent-line)]">
            <div className="absolute -left-[9px] top-0 w-5 h-5 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">
              <span className="t-caption font-bold text-[var(--ink)]">4</span>
            </div>
            <h4 className="t-h4 mb-3">Authorize Access</h4>
            <ol className="t-body space-y-3 mb-4 list-decimal pl-5">
              <li className="t-body">Click the <strong>"Connect"</strong> button</li>
              <li className="t-body">You'll be redirected to the <strong>awRAG.io login page</strong></li>
              <li className="t-body"><strong>Sign in</strong> with your awRAG.io credentials</li>
              <li className="t-body"><strong>Review permissions</strong> requested by Claude.ai:
                <ul className="t-body ml-6 mt-2 space-y-1 list-disc pl-5">
                  <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">read:documents</code> - Search and retrieve your documents</li>
                  <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">write:documents</code> - Upload new documents (optional)</li>
                </ul>
              </li>
              <li className="t-body">Click <strong>"Authorize"</strong> to grant access</li>
              <li className="t-body">You'll be redirected back to Claude.ai automatically</li>
            </ol>
            <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
              <p className="t-body">
                <strong>Security Note:</strong> awRAG uses OAuth 2.0 for secure authorization.
                Your awRAG password is never shared with Claude.ai, and you can revoke access anytime.
              </p>
            </div>
          </div>

          <div className="relative pl-8 border-l-2 border-[var(--accent-line)]">
            <div className="absolute -left-[9px] top-0 w-5 h-5 bg-[var(--success-soft)] rounded-[var(--r-pill)] flex items-center justify-center">
              <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
            </div>
            <h4 className="t-h4 mb-3">Verify Success</h4>
            <p className="t-body mb-3">You should see these confirmation signals:</p>
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span>Green <strong>"Connected"</strong> status in your connector settings</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span>awRAG.io appears in your <strong>"Search and tools"</strong> menu</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-5 w-5 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span>No error messages or warnings displayed</span>
              </div>
            </div>

            <div className="mt-6 p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-m)]">
              <h5 className="t-h4 mb-2">Setup Complete</h5>
              <p className="t-body">
                Your awRAG document library is now connected to Claude.ai. You can start asking Claude
                questions about your documents in any conversation.
              </p>
            </div>
          </div>
        </div>
      </>
    ),
    prev: { title: "Claude.ai Custom Connector", href: "/docs/claude-connector" },
    next: { title: "Claude Usage", href: "/docs/claude-usage" }
  },

  "claude-usage": {
    id: "claude-usage",
    title: "Claude Usage",
    parentSection: "Claude.ai Custom Connector",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Using awRAG with Claude</h3>
        <p className="t-body mb-6">
          Once connected, simply ask Claude to search your documents using natural language.
          Claude will automatically access your awRAG library and provide answers with source citations.
        </p>

        <h4 className="t-h4 mt-8 mb-4">Basic Document Search</h4>
        <p className="t-body mb-4">Use these simple patterns to search your document library:</p>

        <div className="space-y-4 mb-8">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">General Topic Search</h5>
            <CodeBlock
              code='"Search my documents for information about [topic]"'
              language="text"
            />
            <CodeBlock
              code='"What do my files say about [subject]?"'
              language="text"
            />
            <CodeBlock
              code='"Find all references to [keyword] in my documents"'
              language="text"
            />
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Example Conversation</h4>
        <div className="bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)] p-6 mb-6">
          <div className="space-y-6">
            <div>
              <div className="font-semibold mb-2">You:</div>
              <p className="t-body pl-4 border-l-2 border-[var(--accent-line)]">"Search my documents for quarterly sales figures"</p>
            </div>

            <div>
              <div className="font-semibold mb-2">Claude:</div>
              <div className="pl-4 border-l-2 border-[var(--success)] space-y-2">
                <p className="t-body">I found 3 relevant documents in your awRAG.io library:</p>
                <ul className="t-body space-y-2 list-disc pl-5">
                  <li className="t-body"><strong>"Q3 Sales Report.pdf"</strong> (92% relevance) - Contains detailed Q3 sales figures showing 15% growth...</li>
                  <li className="t-body"><strong>"Financial Summary.docx"</strong> (87% relevance) - Quarterly comparison data with charts...</li>
                  <li className="t-body"><strong>"Board Presentation.pdf"</strong> (76% relevance) - High-level sales performance metrics...</li>
                </ul>
                <p className="t-body">Based on these documents, your Q3 sales figures show...</p>
              </div>
            </div>

            <div>
              <div className="font-semibold mb-2">You:</div>
              <p className="t-body pl-4 border-l-2 border-[var(--accent-line)]">"Tell me more about the 15% growth mentioned in the Q3 report"</p>
            </div>

            <div>
              <div className="font-semibold mb-2">Claude:</div>
              <div className="pl-4 border-l-2 border-[var(--success)]">
                <p className="t-body">According to the Q3 Sales Report, the 15% growth was driven by...</p>
              </div>
            </div>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Advanced Search Examples</h4>

        <div className="grid md:grid-cols-2 gap-6 mb-8">
          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Project-Specific Search</span>
            </h5>
            <CodeBlock
              code='"Search only my Research project for AI ethics papers"'
              language="text"
            />
            <CodeBlock
              code='"Find documents in Client Files mentioning deliverables"'
              language="text"
            />
            <p className="t-body mt-2">
              Narrow searches to specific projects when you have documents organized by topic or client.
            </p>
          </div>

          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Analytical Questions</span>
            </h5>
            <CodeBlock
              code='"What do my documents say about climate change strategies?"'
              language="text"
            />
            <CodeBlock
              code='"Compare findings about transformer vs RNN architectures"'
              language="text"
            />
            <p className="t-body mt-2">
              Ask analytical questions that require synthesizing information from multiple documents.
            </p>
          </div>

          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Data Discovery</span>
            </h5>
            <CodeBlock
              code='"Find budget information in my Excel files"'
              language="text"
            />
            <CodeBlock
              code='"Search for contract terms in my legal documents"'
              language="text"
            />
            <p className="t-body mt-2">
              Discover specific data points or information buried in large document collections.
            </p>
          </div>

          <div className="p-4 bg-[var(--tile)] border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Temporal Searches</span>
            </h5>
            <CodeBlock
              code='"Search recent uploads about sustainability"'
              language="text"
            />
            <CodeBlock
              code='"Find documents from 2024 containing revenue data"'
              language="text"
            />
            <p className="t-body mt-2">
              Filter by document upload date or search for time-sensitive information.
            </p>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Understanding Search Results</h4>
        <p className="t-body mb-4">Claude provides rich context with every search result:</p>

        <div className="space-y-4 mb-6">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Document Information</h5>
            <ul className="t-body space-y-1 list-disc pl-5">
              <li className="t-body"><strong>Document name:</strong> Original filename for easy identification</li>
              <li className="t-body"><strong>Project context:</strong> Which awRAG project contains the document</li>
              <li className="t-body"><strong>Relevance score:</strong> How closely the content matches your query (0-100%)</li>
            </ul>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">Source Citations</h5>
            <ul className="t-body space-y-1 list-disc pl-5">
              <li className="t-body"><strong>Chunk references:</strong> Specific sections of documents containing relevant information</li>
              <li className="t-body"><strong>Direct quotes:</strong> Exact text passages that support Claude's answers</li>
              <li className="t-body"><strong>Multiple sources:</strong> Information synthesized from several documents when applicable</li>
            </ul>
          </div>
        </div>

        <div className="my-8 p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-2">Pro Tip: Natural Conversations</h4>
          <p className="t-body">
            You don't need special commands or syntax. Just ask Claude questions about your documents
            the same way you'd ask a colleague who has access to your files. Claude will automatically
            search when your question relates to information that might be in your documents.
          </p>
        </div>
      </>
    ),
    prev: { title: "Claude Setup", href: "/docs/claude-setup" },
    next: { title: "Claude Management", href: "/docs/claude-management" }
  },

  "claude-management": {
    id: "claude-management",
    title: "Claude Management",
    parentSection: "Claude.ai Custom Connector",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Managing Your Connection</h3>
        <p className="t-body mb-6">
          Learn how to check connection status, manage permissions, and troubleshoot common connection issues
          between Claude.ai and your awRAG document library.
        </p>

        <h4 className="t-h4 mt-8 mb-4">Check Connection Status</h4>
        <div className="space-y-4 mb-6">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Quick Status Check</span>
            </h5>
            <ol className="t-body space-y-2 list-decimal pl-5">
              <li className="t-body">Go to <strong>Claude.ai Settings → Connectors</strong></li>
              <li className="t-body">Look for <strong>awRAG.io</strong> in your connected services list</li>
              <li className="t-body">Status should show <span className="t-caption inline-flex items-center px-2 py-1 rounded-[var(--r-xs)] bg-[var(--success-soft)] border border-[var(--success)]"><strong>"Connected"</strong></span></li>
            </ol>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Connection Details</span>
            </h5>
            <p className="t-body mb-3">When properly connected, you should see:</p>
            <div className="t-caption space-y-2">
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span><strong>Connection Name:</strong> awRAG.io Documents</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span><strong>Server URL:</strong> https://awrag.io/api/v1/mcp</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span><strong>Last Active:</strong> Recent timestamp</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span><strong>Permissions:</strong> Read Documents, Search Tools</span>
              </div>
            </div>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Enable/Disable in Conversations</h4>
        <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)] mb-6">
          <h5 className="t-h4 mb-3">Conversation-Level Control</h5>
          <p className="t-body mb-3">
            You can enable or disable awRAG search on a per-conversation basis for privacy and control.
          </p>
          <div className="t-caption space-y-2">
            <div className="flex items-start gap-3">
              <span className="t-label inline-flex items-center justify-center w-5 h-5 rounded-[var(--r-pill)] bg-[var(--accent-soft)] text-[var(--accent-text)]">1</span>
              <span>Open any conversation in Claude.ai</span>
            </div>
            <div className="flex items-start gap-3">
              <span className="t-label inline-flex items-center justify-center w-5 h-5 rounded-[var(--r-pill)] bg-[var(--accent-soft)] text-[var(--accent-text)]">2</span>
              <span>Look for the <strong>"Search and tools"</strong> menu or gear icon</span>
            </div>
            <div className="flex items-start gap-3">
              <span className="t-label inline-flex items-center justify-center w-5 h-5 rounded-[var(--r-pill)] bg-[var(--accent-soft)] text-[var(--accent-text)]">3</span>
              <span>Toggle <strong>awRAG</strong> on/off as needed</span>
            </div>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Reconnect if Needed</h4>
        <div className="space-y-4 mb-6">
          <div className="p-4 border border-[var(--warning)] bg-[var(--warning-soft)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-2">When to Reconnect</h5>
            <ul className="t-body space-y-1 list-disc pl-5">
              <li className="t-body">Authentication expires (typically after 30 days)</li>
              <li className="t-body">Connection shows "Disconnected" or "Error" status</li>
              <li className="t-body">Claude can't access your documents despite being connected</li>
              <li className="t-body">You changed your awRAG.io password</li>
            </ul>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3">Reconnection Steps</h5>
            <ol className="t-body space-y-2 list-decimal pl-5">
              <li className="t-body">Go to <strong>Claude.ai Settings → Connectors</strong></li>
              <li className="t-body">Click <strong>"Disconnect"</strong> next to awRAG.io</li>
              <li className="t-body">Confirm disconnection when prompted</li>
              <li className="t-body">Click <strong>"Add connector"</strong> again</li>
              <li className="t-body">Repeat the <a href="/docs/claude-setup" className="text-[var(--accent-text)] hover:underline">original setup process</a></li>
            </ol>
            <p className="t-body mt-3">
              <strong>Note:</strong> Your documents remain safe in awRAG.io - disconnecting only removes Claude's access token.
            </p>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Remove Connection</h4>
        <div className="p-4 border border-[var(--danger)] bg-[var(--danger-soft)] rounded-[var(--r-m)] mb-6">
          <h5 className="t-h4 mb-3">Permanent Disconnection</h5>
          <p className="t-body mb-3">
            If you no longer want Claude.ai to access your awRAG documents:
          </p>
          <ol className="t-body space-y-2 list-decimal pl-5">
            <li className="t-body">Go to <strong>Settings → Connectors</strong> in Claude.ai</li>
            <li className="t-body">Click <strong>"Disconnect"</strong> next to awRAG.io</li>
            <li className="t-body">Confirm disconnection in the popup dialog</li>
            <li className="t-body"><em>Optional:</em> Revoke OAuth permissions in your awRAG.io account settings</li>
          </ol>
          <div className="mt-4 p-3 bg-[var(--danger-soft)] border border-[var(--danger)] rounded-[var(--r-xs)]">
            <p className="t-body">
              <strong>Privacy Assured:</strong> Your documents remain completely safe and private in awRAG.io.
              Disconnecting only removes Claude's permission to search them.
            </p>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Permission Management</h4>
        <div className="grid md:grid-cols-2 gap-6 mb-6">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>What Claude Can Access</span>
            </h5>
            <div className="t-caption space-y-2">
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span><strong>Search results:</strong> Content chunks matching your queries</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span><strong>Document metadata:</strong> Names, projects, relevance scores</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                <span><strong>OAuth tokens:</strong> For secure API authentication</span>
              </div>
            </div>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>What Claude Cannot Access</span>
            </h5>
            <div className="t-caption space-y-2">
              <div className="flex items-center gap-3">
                <X className="h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                <span><strong>Your awRAG password:</strong> Never shared with Claude</span>
              </div>
              <div className="flex items-center gap-3">
                <X className="h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                <span><strong>Full documents:</strong> Only relevant chunks are shared</span>
              </div>
              <div className="flex items-center gap-3">
                <X className="h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" />
                <span><strong>Account details:</strong> Personal info stays private</span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-3">Connection Health Tips</h4>
          <ul className="t-body space-y-2 list-disc pl-5">
            <li className="t-body"><strong>Regular monitoring:</strong> Check connection status monthly</li>
            <li className="t-body"><strong>Document updates:</strong> New awRAG uploads are automatically searchable</li>
            <li className="t-body"><strong>Multiple projects:</strong> Claude searches across all your awRAG projects by default</li>
            <li className="t-body"><strong>Performance:</strong> Search speed depends on document library size and query complexity</li>
          </ul>
        </div>
      </>
    ),
    prev: { title: "Claude Usage", href: "/docs/claude-usage" },
    next: { title: "Claude Troubleshooting", href: "/docs/claude-troubleshooting" }
  },

  "claude-troubleshooting": {
    id: "claude-troubleshooting",
    title: "Claude Troubleshooting",
    parentSection: "Claude.ai Custom Connector",
    content: (
      <>
        <h3 className="t-h3 mt-10 mb-4">Troubleshooting Guide</h3>
        <p className="t-body mb-6">
          Quick solutions to common issues when connecting and using awRAG with Claude.ai.
          Most problems can be resolved in just a few steps.
        </p>

        <h4 className="t-h4 mt-8 mb-4">Common Issues & Solutions</h4>

        <Accordion type="single" collapsible className="space-y-4 mb-8">
          <AccordionItem value="connection-fails" className="border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <AccordionTrigger className="font-semibold px-4 hover:no-underline">
              Connection fails during setup
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4 space-y-3">
              <div className="p-4 bg-[var(--danger-soft)] border border-[var(--danger)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Symptoms:</p>
                <ul className="t-body space-y-1 list-disc pl-5">
                  <li className="t-body">"Connection error" or "Failed to connect" message</li>
                  <li className="t-body">Redirect loop during OAuth authorization</li>
                  <li className="t-body">"Server not responding" error</li>
                </ul>
              </div>
              <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Solutions:</p>
                <ol className="t-body space-y-2 list-decimal pl-5">
                  <li className="t-body"><strong>Verify server URL:</strong> Ensure you entered <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">https://awrag.io/api/v1/mcp</code> exactly</li>
                  <li className="t-body"><strong>Check awRAG account:</strong> Log into awRAG.io directly to verify your account is active</li>
                  <li className="t-body"><strong>Clear browser cache:</strong> Clear cookies and cache for both claude.ai and awrag.io</li>
                  <li className="t-body"><strong>Try incognito mode:</strong> Test connection in a private browser window</li>
                  <li className="t-body"><strong>Disable extensions:</strong> Temporarily disable ad blockers and privacy extensions</li>
                  <li className="t-body"><strong>Check network:</strong> Ensure stable internet connection and no corporate firewalls</li>
                </ol>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="no-results" className="border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <AccordionTrigger className="font-semibold px-4 hover:no-underline">
              No results returned when searching
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4 space-y-3">
              <div className="p-4 bg-[var(--warning-soft)] border border-[var(--warning)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Symptoms:</p>
                <ul className="t-body space-y-1 list-disc pl-5">
                  <li className="t-body">Claude says "I couldn't find any relevant documents"</li>
                  <li className="t-body">Empty search results despite having uploaded documents</li>
                  <li className="t-body">Search tool appears inactive or grayed out</li>
                </ul>
              </div>
              <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Solutions:</p>
                <ol className="t-body space-y-2 list-decimal pl-5">
                  <li className="t-body"><strong>Verify document processing:</strong> Check awRAG.io dashboard - documents should show "Complete" status</li>
                  <li className="t-body"><strong>Wait for indexing:</strong> Large documents may take 5-10 minutes to be searchable</li>
                  <li className="t-body"><strong>Try broader queries:</strong> Use general topics rather than very specific terms</li>
                  <li className="t-body"><strong>Check project access:</strong> Ensure documents are in projects you have permission to access</li>
                  <li className="t-body"><strong>Test with known content:</strong> Search for words you know exist in your documents</li>
                  <li className="t-body"><strong>Enable search tool:</strong> Toggle awRAG on/off in conversation settings</li>
                </ol>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="auth-errors" className="border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <AccordionTrigger className="font-semibold px-4 hover:no-underline">
              Authentication or authorization errors
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4 space-y-3">
              <div className="p-4 bg-[var(--danger-soft)] border border-[var(--danger)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Symptoms:</p>
                <ul className="t-body space-y-1 list-disc pl-5">
                  <li className="t-body">"Unauthorized" or "Token expired" messages</li>
                  <li className="t-body">Repeated requests to log in to awRAG</li>
                  <li className="t-body">"Permission denied" errors when searching</li>
                </ul>
              </div>
              <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Solutions:</p>
                <ol className="t-body space-y-2 list-decimal pl-5">
                  <li className="t-body"><strong>Reconnect integration:</strong> Disconnect and reconnect awRAG in Claude settings</li>
                  <li className="t-body"><strong>Check token expiration:</strong> OAuth tokens expire after 30 days - reauthorize if needed</li>
                  <li className="t-body"><strong>Verify account status:</strong> Ensure your awRAG subscription is active and in good standing</li>
                  <li className="t-body"><strong>Review permissions:</strong> Make sure you granted both read and search permissions</li>
                  <li className="t-body"><strong>Clear OAuth cache:</strong> Log out of both awRAG and Claude, then reconnect</li>
                  <li className="t-body"><strong>Contact support:</strong> If issues persist, reach out to awRAG support team</li>
                </ol>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="tool-not-appearing" className="border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <AccordionTrigger className="font-semibold px-4 hover:no-underline">
              Search tool not appearing in conversation
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4 space-y-3">
              <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Symptoms:</p>
                <ul className="t-body space-y-1 list-disc pl-5">
                  <li className="t-body">Can't see awRAG in "Search and tools" menu</li>
                  <li className="t-body">Claude doesn't automatically search documents</li>
                  <li className="t-body">No mention of document search in Claude responses</li>
                </ul>
              </div>
              <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Solutions:</p>
                <ol className="t-body space-y-2 list-decimal pl-5">
                  <li className="t-body"><strong>Enable per conversation:</strong> Toggle awRAG in conversation settings panel</li>
                  <li className="t-body"><strong>Verify connection:</strong> Check Claude settings show awRAG as "Connected"</li>
                  <li className="t-body"><strong>Start new conversation:</strong> Some conversations may not have MCP features enabled</li>
                  <li className="t-body"><strong>Check plan requirements:</strong> Ensure you have Claude Pro/Team/Enterprise (required for connectors)</li>
                  <li className="t-body"><strong>Refresh page:</strong> Reload Claude.ai to refresh available tools</li>
                  <li className="t-body"><strong>Check service status:</strong> Claude.ai MCP features may be temporarily unavailable</li>
                </ol>
              </div>
            </AccordionContent>
          </AccordionItem>

          <AccordionItem value="slow-responses" className="border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <AccordionTrigger className="font-semibold px-4 hover:no-underline">
              Slow or delayed search responses
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4 space-y-3">
              <div className="p-4 bg-[var(--warning-soft)] border border-[var(--warning)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Symptoms:</p>
                <ul className="t-body space-y-1 list-disc pl-5">
                  <li className="t-body">Long delays before search results appear</li>
                  <li className="t-body">Claude appears to be "thinking" for extended periods</li>
                  <li className="t-body">Timeout errors during document search</li>
                </ul>
              </div>
              <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-xs)]">
                <p className="t-body font-semibold mb-2">Solutions:</p>
                <ol className="t-body space-y-2 list-decimal pl-5">
                  <li className="t-body"><strong>Optimize queries:</strong> Use specific, focused search terms rather than very broad questions</li>
                  <li className="t-body"><strong>Check document count:</strong> Large libraries (1000+ documents) may have slower search times</li>
                  <li className="t-body"><strong>Organize projects:</strong> Use project filtering to search smaller subsets of documents</li>
                  <li className="t-body"><strong>Monitor awRAG status:</strong> Check awrag.io for any service maintenance or degraded performance</li>
                  <li className="t-body"><strong>Try off-peak hours:</strong> Search may be faster during non-peak usage times</li>
                  <li className="t-body"><strong>Simplify questions:</strong> Break complex multi-part questions into simpler, focused queries</li>
                </ol>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        <h4 className="t-h4 mt-8 mb-4">Performance Optimization</h4>
        <div className="grid md:grid-cols-2 gap-6 mb-8">
          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Query Best Practices</span>
            </h5>
            <ul className="t-body space-y-2 list-disc pl-5">
              <li className="t-body"><strong>Specific topics:</strong> "quarterly revenue" vs. "business information"</li>
              <li className="t-body"><strong>Clear context:</strong> "machine learning algorithms" vs. "AI"</li>
              <li className="t-body"><strong>Document types:</strong> "search my PDFs for contracts" vs. "find contracts"</li>
              <li className="t-body"><strong>Time frames:</strong> "2024 budget data" vs. "budget information"</li>
            </ul>
          </div>

          <div className="p-4 border border-[var(--card-hair)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3 flex items-center gap-2">
              <span>Library Organization</span>
            </h5>
            <ul className="t-body space-y-2 list-disc pl-5">
              <li className="t-body"><strong>Clear project names:</strong> "Legal Contracts" vs. "Project A"</li>
              <li className="t-body"><strong>Logical grouping:</strong> Organize by topic, client, or time period</li>
              <li className="t-body"><strong>Document naming:</strong> Use descriptive filenames for better matching</li>
              <li className="t-body"><strong>Regular cleanup:</strong> Archive or remove outdated documents</li>
            </ul>
          </div>
        </div>

        <h4 className="t-h4 mt-8 mb-4">Getting Additional Help</h4>
        <div className="space-y-4 mb-6">
          <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3">awRAG Support</h5>
            <div className="t-caption space-y-2">
              <div>
                <strong>Email:</strong> <a href="mailto:support@awrag.io" className="hover:underline">support@awrag.io</a>
              </div>
              <div>
                <strong>Documentation:</strong> <a href="/docs" className="hover:underline">awrag.io/docs</a>
              </div>
              <div>
                <strong>Status Page:</strong> <a href="https://status.awrag.io" className="hover:underline">status.awrag.io</a>
              </div>
            </div>
          </div>

          <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
            <h5 className="t-h4 mb-3">Claude.ai Support</h5>
            <div className="t-caption space-y-2">
              <div>
                <strong>Help Center:</strong> <a href="https://support.anthropic.com" className="hover:underline">support.anthropic.com</a>
              </div>
              <div>
                <strong>Search Topic:</strong> "Custom Connectors" or "MCP Integration"
              </div>
              <div>
                <strong>Community:</strong> Claude.ai Discord or Reddit communities
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 p-6 border border-[var(--success)] rounded-[var(--r-m)]">
          <h4 className="t-h4 mb-3">Still Having Issues?</h4>
          <p className="t-body mb-4">
            If you've tried these solutions and still experiencing problems, we're here to help.
            Include these details when contacting support:
          </p>
          <ul className="t-body space-y-1 ml-4 list-disc pl-5">
            <li className="t-body">Exact error message or symptoms</li>
            <li className="t-body">Steps you've already tried</li>
            <li className="t-body">Browser and operating system</li>
            <li className="t-body">Screenshots of the issue (if applicable)</li>
            <li className="t-body">Your awRAG project ID (found in URL or settings)</li>
          </ul>
        </div>
      </>
    ),
    prev: { title: "Claude Management", href: "/docs/claude-management" },
    next: { title: "MCP Protocol", href: "/docs/mcp-protocol" }
  },

  "mcp-protocol": {
    id: "mcp-protocol",
    title: "MCP Protocol",
    description: "Universal AI model connectivity standard",
    content: (
      <div className="space-y-6">
        <div>
          <h1 className="t-h1 mb-4">MCP Protocol</h1>
          <p className="t-body mb-6">
            The Model Context Protocol (MCP) is an open standard that enables seamless integration between AI models and external data sources.
          </p>
        </div>

        <div className="p-4 border border-[var(--accent-line)] rounded-[var(--r-m)]">
          <p className="t-body">
            <strong>Universal Standard:</strong> MCP works with ANY AI model that supports the protocol.
            Upload your documents once, query with any compatible AI - no vendor lock-in.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h2 className="t-h2">How MCP Works</h2>
            <div className="space-y-3">
              <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
                <h3 className="t-h3 mb-2">1. Universal Server</h3>
                <p className="t-body">
                  awRAG runs an MCP server that any compatible AI can connect to securely.
                </p>
              </div>
              <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
                <h3 className="t-h3 mb-2">2. Secure Authentication</h3>
                <p className="t-body">
                  OAuth 2.0 ensures only authorized AI models can access your documents.
                </p>
              </div>
              <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
                <h3 className="t-h3 mb-2">3. Real-time Access</h3>
                <p className="t-body">
                  AI models search your documents in real-time during conversations.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="t-h2">Key Benefits</h2>
            <div className="space-y-3">
              <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
                <h3 className="t-h3 mb-2">No Vendor Lock-in</h3>
                <p className="t-body">
                  Switch between GPT, Claude, Gemini, or any MCP-compatible AI freely.
                </p>
              </div>
              <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
                <h3 className="t-h3 mb-2">Future-Proof</h3>
                <p className="t-body">
                  Automatically compatible with new AI models as they add MCP support.
                </p>
              </div>
              <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
                <h3 className="t-h3 mb-2">Standardized</h3>
                <p className="t-body">
                  Industry standard means consistent behavior across platforms.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--edge)] pt-6">
          <h2 className="t-h2 mb-4">Quick Navigation</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <a href="/docs/mcp-overview" className="block p-4 border border-[var(--edge)] rounded-[var(--r-m)] hover:bg-[var(--tile)] transition-colors">
              <h3 className="t-h3 mb-2">What is MCP?</h3>
              <p className="t-body">Learn about the protocol and why it matters</p>
            </a>
            <a href="/docs/mcp-server-setup" className="block p-4 border border-[var(--edge)] rounded-[var(--r-m)] hover:bg-[var(--tile)] transition-colors">
              <h3 className="t-h3 mb-2">awRAG MCP Server</h3>
              <p className="t-body">Set up MCP server connection</p>
            </a>
            <a href="/docs/mcp-commands" className="block p-4 border border-[var(--edge)] rounded-[var(--r-m)] hover:bg-[var(--tile)] transition-colors">
              <h3 className="t-h3 mb-2">MCP Commands</h3>
              <p className="t-body">Available functions and example usage</p>
            </a>
            <a href="/docs/mcp-technical" className="block p-4 border border-[var(--edge)] rounded-[var(--r-m)] hover:bg-[var(--tile)] transition-colors">
              <h3 className="t-h3 mb-2">Technical Implementation</h3>
              <p className="t-body">Detailed technical specifications</p>
            </a>
          </div>
        </div>
      </div>
    ),
    prev: { title: "Automation Platforms", href: "/docs/automation" },
    next: { title: "What is MCP?", href: "/docs/mcp-overview" }
  },

  "ai-platforms": {
    id: "ai-platforms",
    title: "AI Platform Integrations",
    description: "Connect awRAG with your favorite AI platforms",
    content: (
      <div className="space-y-6">
        <div>
          <h1 className="t-h1 mb-4">AI Platform Integrations</h1>
          <p className="t-body mb-6">
            Connect awRAG with any AI platform that supports the Model Context Protocol (MCP) or use our platform-specific integrations.
          </p>
        </div>

        <div className="p-4 border border-[var(--accent-line)] rounded-[var(--r-m)]">
          <p className="t-body">
            <strong>Universal Access:</strong> Upload your documents once to awRAG, then query them with any AI model.
            No vendor lock-in, complete flexibility.
          </p>
        </div>

        <div>
          <h2 className="t-h2 mb-4">MCP-Compatible AI Platforms</h2>
          <p className="t-body mb-4">
            These AI platforms support the Model Context Protocol and can connect directly to awRAG:
          </p>

          <div className="grid md:grid-cols-2 gap-4 mb-6">
            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-[var(--r-m)] flex items-center justify-center bg-[var(--accent-soft)]">
                  <span className="t-caption text-[var(--accent-text)] font-bold">C</span>
                </div>
                <div>
                  <h3 className="t-h3">Claude.ai</h3>
                  <span className="t-caption bg-[var(--success-soft)] px-2 py-1 rounded-[var(--r-pill)]">Available Now</span>
                </div>
              </div>
              <p className="t-body">
                Connect through custom connectors or MCP protocol. Supports all Claude models.
              </p>
            </div>

            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4 bg-[var(--row)]">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-[var(--r-m)] flex items-center justify-center bg-[var(--accent-soft)]">
                  <span className="t-caption text-[var(--accent-text)] font-bold">G</span>
                </div>
                <div>
                  <h3 className="t-h3 text-[var(--ink-3)]">ChatGPT</h3>
                  <span className="t-caption bg-[var(--warning-soft)] px-2 py-1 rounded-[var(--r-pill)] border border-[var(--warning)]">Coming Soon</span>
                </div>
              </div>
              <p className="t-body text-[var(--ink-3)]">
                Waiting for OpenAI to add official MCP support. Custom integration in development.
              </p>
            </div>

            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4 bg-[var(--row)]">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-[var(--r-m)] flex items-center justify-center bg-[var(--accent-soft)]">
                  <span className="t-caption text-[var(--accent-text)] font-bold">G</span>
                </div>
                <div>
                  <h3 className="t-h3 text-[var(--ink-3)]">Google Gemini</h3>
                  <span className="t-caption bg-[var(--warning-soft)] px-2 py-1 rounded-[var(--r-pill)] border border-[var(--warning)]">Coming Soon</span>
                </div>
              </div>
              <p className="t-body text-[var(--ink-3)]">
                Integration planned pending Google's MCP protocol support.
              </p>
            </div>

            <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4 bg-[var(--row)]">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-[var(--r-m)] flex items-center justify-center bg-[var(--accent-soft)]">
                  <span className="t-caption text-[var(--accent-text)] font-bold">P</span>
                </div>
                <div>
                  <h3 className="t-h3 text-[var(--ink-3)]">Perplexity</h3>
                  <span className="t-caption bg-[var(--warning-soft)] px-2 py-1 rounded-[var(--r-pill)] border border-[var(--warning)]">Coming Soon</span>
                </div>
              </div>
              <p className="t-body text-[var(--ink-3)]">
                Monitoring for MCP support announcement. Integration ready when available.
              </p>
            </div>
          </div>
        </div>

        <div>
          <h2 className="t-h2 mb-4">Native Integrations</h2>
          <div className="border border-[var(--edge)] rounded-[var(--r-m)] p-4">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-8 h-8 rounded-[var(--r-m)] flex items-center justify-center bg-[var(--accent-soft)]">
                <span className="t-caption text-[var(--accent-text)] font-bold">L</span>
              </div>
              <div>
                <h3 className="t-h3">Laiers.ai</h3>
                <span className="t-caption bg-[var(--accent-soft)] px-2 py-1 rounded-[var(--r-pill)]">Native Integration</span>
              </div>
            </div>
            <p className="t-body mb-3">
              Seamless integration with Laiers.ai branching conversations. OAuth-based authentication for secure access.
            </p>
            <div className="t-caption">
              Connect via OAuth button in Laiers.ai → Settings → Integrations
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--edge)] pt-6">
          <h2 className="t-h2 mb-4">Getting Started</h2>
          <div className="space-y-3">
            <div className="flex gap-4">
              <div className="t-label flex-shrink-0 w-8 h-8 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">1</div>
              <div>
                <h3 className="t-h3">Choose Your AI Platform</h3>
                <p className="t-body">Select from available integrations or wait for upcoming platforms.</p>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="t-label flex-shrink-0 w-8 h-8 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">2</div>
              <div>
                <h3 className="t-h3">Follow Platform-Specific Guide</h3>
                <p className="t-body">Each platform has unique setup steps. Follow the detailed guide for your chosen AI.</p>
              </div>
            </div>
            <div className="flex gap-4">
              <div className="t-label flex-shrink-0 w-8 h-8 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">3</div>
              <div>
                <h3 className="t-h3">Start Querying Your Documents</h3>
                <p className="t-body">Once connected, ask questions about your documents using natural language.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    prev: { title: "MCP Protocol", href: "/docs/mcp-protocol" },
    next: { title: "Claude.ai Integration", href: "/docs/claude-ai" }
  },

  "claude-ai": {
    id: "claude-ai",
    title: "Claude.ai Integration",
    description: "Connect Claude.ai to your awRAG documents",
    content: (
      <div className="space-y-6">
        <div>
          <h1 className="t-h1 mb-4">Claude.ai Integration</h1>
          <p className="t-body mb-6">
            Connect your awRAG.io document library to Claude.ai in just 3 minutes using custom connectors. Search all your uploaded documents directly from Claude conversations.
          </p>
        </div>

        <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-m)]">
          <p className="t-body font-semibold mb-3">Prerequisites</p>
          <ul className="list-none t-body space-y-1">
            <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> Claude.ai account (Pro, Team, or Enterprise plan required)</li>
            <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> awRAG.io account with uploaded documents</li>
            <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> 3 minutes for setup</li>
          </ul>
        </div>

        <div>
          <h2 className="t-h2 mb-4">Setup Instructions</h2>

          <div className="space-y-6">
            <div className="border border-[var(--card-hair)] rounded-[var(--r-m)] p-4">
              <h3 className="t-h3 mb-3">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--r-pill)] bg-[var(--tile)] border border-[var(--edge)] text-[var(--ink)] mr-2">1</span>
                Open Claude Settings
              </h3>
              <ol className="t-body space-y-2 ml-10 list-decimal pl-5">
                <li className="t-body">Sign in to <a href="https://claude.ai" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">claude.ai</a></li>
                <li className="t-body">Click your <strong>profile icon</strong> (top-right corner)</li>
                <li className="t-body">Select <strong>"Settings"</strong> from the dropdown</li>
              </ol>
            </div>

            <div className="border border-[var(--card-hair)] rounded-[var(--r-m)] p-4">
              <h3 className="t-h3 mb-3">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--r-pill)] bg-[var(--tile)] border border-[var(--edge)] text-[var(--ink)] mr-2">2</span>
                Add Custom Connector
              </h3>
              <ol className="t-body space-y-2 ml-10 list-decimal pl-5">
                <li className="t-body">Click <strong>"Connectors"</strong> in the left sidebar</li>
                <li className="t-body">Click <strong>"Add connector"</strong> button</li>
                <li className="t-body">Select <strong>"Custom connector"</strong></li>
              </ol>
            </div>

            <div className="border border-[var(--card-hair)] rounded-[var(--r-m)] p-4">
              <h3 className="t-h3 mb-3">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--r-pill)] bg-[var(--tile)] border border-[var(--edge)] text-[var(--ink)] mr-2">3</span>
                Configure Connection
              </h3>
              <p className="t-body mb-3 ml-10">Enter these exact details:</p>
              <div className="ml-10 overflow-x-auto">
                <table className="min-w-full border border-[var(--card-hair)] rounded-[var(--r-xs)]">
                  <thead className="bg-[var(--tile)]">
                    <tr>
                      <th className="t-label px-4 py-2 text-left font-semibold">Field</th>
                      <th className="t-label px-4 py-2 text-left font-semibold">Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-[var(--card-hair)]">
                      <td className="t-small px-4 py-2 font-medium">Connection Name</td>
                      <td className="t-small px-4 py-2"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">awRAG.io Documents</code></td>
                    </tr>
                    <tr className="border-t border-[var(--card-hair)]">
                      <td className="t-small px-4 py-2 font-medium">Server URL</td>
                      <td className="t-small px-4 py-2"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">https://awrag.io/api/v1/mcp</code></td>
                    </tr>
                    <tr className="border-t border-[var(--card-hair)]">
                      <td className="t-small px-4 py-2 font-medium">Display Name</td>
                      <td className="t-small px-4 py-2"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">awRAG</code></td>
                    </tr>
                    <tr className="border-t border-[var(--card-hair)]">
                      <td className="t-small px-4 py-2 font-medium">Description</td>
                      <td className="t-small px-4 py-2"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">Access your uploaded documents</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="border border-[var(--card-hair)] rounded-[var(--r-m)] p-4">
              <h3 className="t-h3 mb-3">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--r-pill)] bg-[var(--tile)] border border-[var(--edge)] text-[var(--ink)] mr-2">4</span>
                Authenticate
              </h3>
              <ol className="t-body space-y-2 ml-10 list-decimal pl-5">
                <li className="t-body">Click the <strong>"Connect"</strong> button</li>
                <li className="t-body">You'll be redirected to <strong>awRAG.io login page</strong></li>
                <li className="t-body"><strong>Sign in</strong> with your awRAG.io credentials</li>
                <li className="t-body"><strong>Review permissions</strong> requested:
                  <ul className="t-body ml-6 mt-1 space-y-1 list-disc pl-5">
                    <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">read:documents</code> - Search and retrieve your documents</li>
                    <li className="t-body"><code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">write:documents</code> - Upload new documents (optional)</li>
                  </ul>
                </li>
                <li className="t-body">Click <strong>"Authorize"</strong></li>
                <li className="t-body">You'll be redirected back to Claude.ai</li>
              </ol>
            </div>

            <div className="border border-[var(--card-hair)] rounded-[var(--r-m)] p-4 bg-[var(--success-soft)]">
              <h3 className="t-h3 mb-3">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--r-pill)] bg-[var(--tile)] border border-[var(--edge)] text-[var(--success-text)] mr-2">5</span>
                Verify Success
              </h3>
              <p className="t-body ml-10 mb-2">You should see:</p>
              <ul className="t-body space-y-1 ml-10 list-disc pl-5">
                <li className="t-body">Green <strong>"Connected"</strong> status</li>
                <li className="t-body">awRAG.io appears in your <strong>"Search and tools"</strong> menu</li>
                <li className="t-body">No error messages</li>
              </ul>
            </div>
          </div>
        </div>

        <div>
          <h2 className="t-h2 mb-4">Using awRAG in Claude</h2>
          <p className="t-body mb-4">Simply ask Claude to search your documents:</p>

          <CodeBlock language="text" title="Basic Search Prompts">
{`Search my documents for information about quarterly sales

What do my files say about project timelines?

Find all references to market trends in my documents`}
          </CodeBlock>

          <div className="mt-6 p-4 bg-[var(--tile)] rounded-[var(--r-m)] border border-[var(--card-hair)]">
            <h3 className="t-h3 mb-3">Example Conversation</h3>
            <div className="t-caption space-y-3">
              <div className="p-3 bg-background rounded-[var(--r-xs)] border-l-2 border-[var(--accent-line)]">
                <p className="t-body font-medium mb-1">You:</p>
                <p className="t-body">Search my documents for information about renewable energy investments</p>
              </div>
              <div className="p-3 bg-[var(--tile)] rounded-[var(--r-xs)] border-[var(--edge)] border-l-2 border-l-[var(--accent-line)]">
                <p className="t-body font-medium mb-1">Claude:</p>
                <p className="t-body">I found 3 relevant documents in your awRAG.io library:</p>
                <ul className="t-body mt-2 space-y-1 list-disc pl-5">
                  <li className="t-body">"Q3 Investment Report.pdf" (92% relevance) discusses solar panel investments...</li>
                  <li className="t-body">"Sustainability Strategy.docx" (87% relevance) mentions wind farm projects...</li>
                  <li className="t-body">"Board Meeting Notes.txt" (76% relevance) contains discussion about green bonds...</li>
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div>
          <h2 className="t-h2 mb-4">Troubleshooting</h2>

          <div className="overflow-x-auto">
            <table className="min-w-full border border-[var(--card-hair)] rounded-[var(--r-m)]">
              <thead className="bg-[var(--tile)]">
                <tr>
                  <th className="t-label px-4 py-3 text-left font-semibold">Problem</th>
                  <th className="t-label px-4 py-3 text-left font-semibold">Solution</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-[var(--card-hair)]">
                  <td className="t-small px-4 py-3 font-medium">"Connection error" message</td>
                  <td className="t-small px-4 py-3">Check your awRAG.io account is active and has documents uploaded</td>
                </tr>
                <tr className="border-t border-[var(--card-hair)]">
                  <td className="t-small px-4 py-3 font-medium">"No results found"</td>
                  <td className="t-small px-4 py-3">Ensure documents are fully processed in awRAG.io (check processing status)</td>
                </tr>
                <tr className="border-t border-[var(--card-hair)]">
                  <td className="t-small px-4 py-3 font-medium">Can't see connector option</td>
                  <td className="t-small px-4 py-3">Verify you have Claude Pro/Team/Enterprise plan (required for custom connectors)</td>
                </tr>
                <tr className="border-t border-[var(--card-hair)]">
                  <td className="t-small px-4 py-3 font-medium">Authentication fails</td>
                  <td className="t-small px-4 py-3">Try logging into awRAG.io directly first, then retry the connection setup</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
            <p className="t-body">
              <strong>Need Help?</strong> Contact <a href="mailto:support@awrag.io" className="text-[var(--accent-text)] hover:underline">support@awrag.io</a> or visit <a href="https://awrag.io/docs" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">awrag.io/docs</a> for more information.
            </p>
          </div>
        </div>

        <div>
          <h2 className="t-h2 mb-4">Security & Privacy</h2>

          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 border border-[var(--success)] bg-[var(--success-soft)] rounded-[var(--r-m)]">
              <h3 className="t-h3 mb-2">What's Shared</h3>
              <ul className="t-body space-y-1 list-disc pl-5">
                <li className="t-body">Search queries (to find relevant content)</li>
                <li className="t-body">Document search results (on-demand only)</li>
                <li className="t-body">OAuth tokens (for secure authentication)</li>
              </ul>
            </div>

            <div className="p-4 border border-[var(--danger)] bg-[var(--danger-soft)] rounded-[var(--r-m)]">
              <h3 className="t-h3 mb-2">NOT Shared</h3>
              <ul className="t-body space-y-1 list-disc pl-5">
                <li className="t-body">Your awRAG.io password</li>
                <li className="t-body">All your documents (only search results)</li>
                <li className="t-body">Personal account details</li>
              </ul>
            </div>
          </div>

          <div className="mt-4 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
            <p className="t-body">
              <strong>Security Features:</strong> OAuth 2.1 encryption, token-based access (revocable anytime),
              no data storage by Claude, and audit logs available in your awRAG.io dashboard.
            </p>
          </div>
        </div>
      </div>
    ),
    prev: { title: "AI Platform Integrations", href: "/docs/ai-platforms" },
    next: { title: "ChatGPT Integration", href: "/docs/chatgpt" }
  },

  "chatgpt": {
    id: "chatgpt",
    title: "ChatGPT Integration",
    description: "ChatGPT integration coming soon",
    content: (
      <div className="space-y-6">
        <div>
          <h1 className="t-h1 mb-4">ChatGPT Integration</h1>
          <p className="t-body mb-6">
            ChatGPT integration with awRAG is coming soon, pending OpenAI's MCP protocol support.
          </p>
        </div>

        <div className="p-4 bg-[var(--warning-soft)] border border-[var(--warning)] rounded-[var(--r-m)]">
          <p className="t-body">
            <strong>⏳ Coming Soon:</strong> Waiting for OpenAI to add official MCP support to ChatGPT.
            We'll notify you as soon as it's available.
          </p>
        </div>

        <div className="text-center py-12">
          <h3 className="t-h3 mb-4">Notify Me When Ready</h3>
          <p className="t-body">We're monitoring OpenAI's announcements for MCP protocol support.</p>
          <p className="t-body mt-2">Follow our updates at <a href="https://awrag.io/blog" className="text-[var(--accent-text)] hover:underline">awrag.io/blog</a></p>
        </div>
      </div>
    ),
    prev: { title: "Claude.ai Integration", href: "/docs/claude-ai" },
    next: { title: "Gemini Integration", href: "/docs/gemini" }
  },

  "gemini": {
    id: "gemini",
    title: "Gemini Integration",
    description: "Gemini integration coming soon",
    content: (
      <div className="space-y-6">
        <div>
          <h1 className="t-h1 mb-4">Google Gemini Integration</h1>
          <p className="t-body mb-6">
            Google Gemini integration is planned pending Google's MCP protocol support announcement.
          </p>
        </div>

        <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <p className="t-body">
            <strong>In Development:</strong> We're preparing for Google's upcoming MCP support.
            Integration will be available as soon as Google announces compatibility.
          </p>
        </div>

        <div className="text-center py-12">
          <h3 className="t-h3 mb-4">Early Access List</h3>
          <p className="t-body">Be among the first to try Gemini integration when it becomes available.</p>
          <p className="t-body mt-2">Join our newsletter at <a href="https://awrag.io" className="text-[var(--accent-text)] hover:underline">awrag.io</a></p>
        </div>
      </div>
    ),
    prev: { title: "ChatGPT Integration", href: "/docs/chatgpt" },
    next: { title: "Perplexity Integration", href: "/docs/perplexity" }
  },

  "perplexity": {
    id: "perplexity",
    title: "Perplexity Integration",
    description: "Perplexity integration coming soon",
    content: (
      <div className="space-y-6">
        <div>
          <h1 className="t-h1 mb-4">Perplexity Integration</h1>
          <p className="t-body mb-6">
            Perplexity integration is being planned as we monitor for MCP protocol compatibility announcements.
          </p>
        </div>

        <div className="p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <p className="t-body">
            <strong>Monitoring:</strong> We're tracking Perplexity's roadmap for MCP support.
            Integration will be prioritized based on community demand.
          </p>
        </div>

        <div className="text-center py-12">
          <h3 className="t-h3 mb-4">Request This Integration</h3>
          <p className="t-body">Let us know you want Perplexity integration to help prioritize development.</p>
          <p className="t-body mt-2">Contact us at <a href="mailto:hello@awrag.io" className="text-[var(--accent-text)] hover:underline">hello@awrag.io</a></p>
        </div>
      </div>
    ),
    prev: { title: "Gemini Integration", href: "/docs/gemini" },
    next: { title: "Laiers.ai Integration", href: "/docs/laiers" }
  },

  "laiers": {
    id: "laiers",
    title: "Laiers.ai Integration",
    description: "Native integration with Laiers.ai",
    content: (
      <div className="space-y-6">
        <div>
          <h1 className="t-h1 mb-4">Laiers.ai Integration</h1>
          <p className="t-body mb-6">
            Native integration with Laiers.ai branching conversations. Connect via OAuth for secure, seamless access.
          </p>
        </div>

        <div className="p-4 bg-[var(--success-soft)] border border-[var(--success)] rounded-[var(--r-m)]">
          <p className="t-body">
            <strong>Native Integration:</strong> Laiers.ai has built-in awRAG support.
            Connect via OAuth for the most seamless experience.
          </p>
        </div>

        <div className="space-y-6">
          <div>
            <h2 className="t-h2 mb-4">Quick Setup</h2>
            <ol className="t-body space-y-3 list-decimal pl-5">
              <li className="t-body flex gap-3">
                <span className="t-label flex-shrink-0 w-6 h-6 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">1</span>
                <span>Log into your <a href="https://laiers.ai" className="text-[var(--accent-text)] hover:underline">Laiers.ai</a> account</span>
              </li>
              <li className="t-body flex gap-3">
                <span className="t-label flex-shrink-0 w-6 h-6 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">2</span>
                <span>Navigate to <strong>Settings → Integrations</strong></span>
              </li>
              <li className="t-body flex gap-3">
                <span className="t-label flex-shrink-0 w-6 h-6 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">3</span>
                <span>Click the <strong>"Connect awRAG"</strong> OAuth button</span>
              </li>
              <li className="t-body flex gap-3">
                <span className="t-label flex-shrink-0 w-6 h-6 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">4</span>
                <span>Authorize access using your awRAG credentials</span>
              </li>
              <li className="t-body flex gap-3">
                <span className="t-label flex-shrink-0 w-6 h-6 bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-pill)] flex items-center justify-center text-[var(--ink)]">5</span>
                <span>Start creating branching conversations with your documents.</span>
              </li>
            </ol>
          </div>

          <div className="border-t border-[var(--edge)] pt-6">
            <h2 className="t-h2 mb-4">Benefits</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="p-4 bg-[var(--tile)] rounded-[var(--r-m)]">
                <h3 className="t-h3 mb-2">Branching Conversations</h3>
                <p className="t-body">
                  Create multiple conversation paths with your documents using Laiers.ai's unique branching interface.
                </p>
              </div>
              <div className="p-4 bg-[var(--tile)] rounded-[var(--r-m)]">
                <h3 className="t-h3 mb-2">Secure OAuth</h3>
                <p className="t-body">
                  Industry-standard OAuth authentication keeps your credentials safe and secure.
                </p>
              </div>
              <div className="p-4 bg-[var(--tile)] rounded-[var(--r-m)]">
                <h3 className="t-h3 mb-2">Real-time Sync</h3>
                <p className="t-body">
                  Access your latest awRAG documents instantly in Laiers conversations.
                </p>
              </div>
              <div className="p-4 bg-[var(--tile)] rounded-[var(--r-m)]">
                <h3 className="t-h3 mb-2">Native Experience</h3>
                <p className="t-body">
                  Purpose-built integration designed specifically for optimal user experience.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    prev: { title: "Perplexity Integration", href: "/docs/perplexity" },
    next: { title: "Error Handling", href: "/docs/errors" }
  },

  errors: {
    id: "errors",
    title: "Error Handling",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">Error Handling</h2>
        <p className="t-body">awRAG uses standard HTTP status codes and provides detailed error messages.</p>

        <h3 className="t-h3 mt-10 mb-4">HTTP Status Codes</h3>
        <ParamTable
          parameters={[
            { name: "200", type: "OK", required: true, description: "Request successful" },
            {
              name: "400",
              type: "Bad Request",
              required: true,
              description: "Invalid request parameters",
            },
            {
              name: "401",
              type: "Unauthorized",
              required: true,
              description: "Missing or invalid authentication",
            },
            {
              name: "429",
              type: "Too Many Requests",
              required: true,
              description: "Rate limit exceeded",
            },
            {
              name: "500",
              type: "Internal Server Error",
              required: true,
              description: "Server error",
            },
          ]}
        />

        <h3 className="t-h3 mt-10 mb-4">Error Response Format</h3>
        <CodeBlock
          code={`{
  "success": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "Invalid request parameters",
    "details": {
      "field": "query",
      "reason": "Query parameter is required"
    }
  }
}`}
          language="json"
        />

        <div className="mt-8 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h3 className="t-h3 mb-2">Need Help?</h3>
          <p className="t-body mb-2">
            For additional support with error handling or troubleshooting, contact our team:
          </p>
          <p className="t-body">
            <strong>Email:</strong> <a href="mailto:support@awrag.io" className="text-[var(--accent-text)] hover:underline">support@awrag.io</a><br/>
            <strong>Documentation:</strong> <a href="https://awrag.io/docs" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">awRAG API Docs</a><br/>
            <strong>Privacy Policy:</strong> <a href="https://awrag.io/privacy-policy" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">https://awrag.io/privacy-policy</a>
          </p>
        </div>
      </>
    ),
    prev: { title: "Laiers.ai Integration", href: "/docs/laiers" },
    next: { title: "Security & Best Practices", href: "/docs/security" }
  },

  security: {
    id: "security",
    title: "Security & Best Practices",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">Security & Best Practices</h2>

        <h3 className="t-h3 mt-10 mb-4">Token Security</h3>
        <p className="t-body"><strong>DO:</strong></p>
        <ul className="list-none t-body space-y-2">
          <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> Store tokens securely (encrypted database, secure key management)</li>
          <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> Use HTTPS for all API requests</li>
          <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> Implement token refresh before expiration</li>
          <li className="t-body"> <Check className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--success)]" aria-hidden="true" /> Revoke tokens when no longer needed</li>
        </ul>

        <p className="t-body"><strong>DON&apos;T:</strong></p>
        <ul className="list-none t-body space-y-2">
          <li className="t-body"> <X className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" /> Store tokens in localStorage (vulnerable to XSS)</li>
          <li className="t-body"> <X className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" /> Expose tokens in client-side code</li>
          <li className="t-body"> <X className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" /> Commit tokens to version control</li>
          <li className="t-body"> <X className="mr-1.5 inline align-[-2px] h-4 w-4 shrink-0 text-[var(--danger)]" aria-hidden="true" /> Log tokens in application logs</li>
        </ul>

        <h3 className="t-h3 mt-10 mb-4">OAuth Security</h3>
        <p className="t-body"><strong>State Parameter:</strong></p>
        <p className="t-body">Always use the <code className="t-mono bg-[var(--tile)] border border-[var(--edge)] rounded-[var(--r-xs)] px-1.5 py-0.5">state</code> parameter to prevent CSRF attacks:</p>
        <CodeBlock
          code={`// Generate random state
const state = crypto.randomBytes(32).toString('hex');

// Store in session
session.oauthState = state;

// Include in authorization URL
const authUrl = \`https://awrag.io/api/oauth/authorize?client_id=\${clientId}&redirect_uri=\${redirectUri}&state=\${state}\`;

// Verify on callback
if (req.query.state !== session.oauthState) {
  throw new Error('CSRF attack detected');
}`}
          language="typescript"
        />
        <p className="t-body"><strong>PKCE (Proof Key for Code Exchange):</strong> Coming soon for enhanced security in public clients.</p>

        <div className="mt-8 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h3 className="t-h3 mb-2">Need Help?</h3>
          <p className="t-body mb-2">
            For additional support with security best practices or implementation guidance, contact our team:
          </p>
          <p className="t-body">
            <strong>Email:</strong> <a href="mailto:support@awrag.io" className="text-[var(--accent-text)] hover:underline">support@awrag.io</a><br/>
            <strong>Documentation:</strong> <a href="https://awrag.io/docs" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">awRAG API Docs</a><br/>
            <strong>Privacy Policy:</strong> <a href="https://awrag.io/privacy-policy" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">https://awrag.io/privacy-policy</a>
          </p>
        </div>
      </>
    ),
    prev: { title: "Error Handling", href: "/docs/errors" },
    next: { title: "FAQ", href: "/docs/faq" }
  },

  faq: {
    id: "faq",
    title: "FAQ",
    content: (
      <>
        <h2 className="t-h2 mt-16 mb-6 pb-4 border-b border-[var(--card-hair)]">FAQ</h2>

        <div className="mt-8 space-y-6">
          <div>
            <h3 className="t-h3 mb-4">General FAQ</h3>
            <Accordion type="multiple" className="space-y-2">
              <AccordionItem value="oauth-vs-api-keys" className="border-b">
                <AccordionTrigger className="hover:no-underline text-left font-medium">
                  What&apos;s the difference between OAuth and API keys?
                </AccordionTrigger>
                <AccordionContent>
                  OAuth is designed for applications that access awRAG on behalf of users
                  (user-delegated access). API keys are for direct programmatic access and personal
                  automation. OAuth tokens expire and refresh automatically; API keys are long-lived and
                  require manual management.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="multiple-ai-platforms" className="border-b">
                <AccordionTrigger className="hover:no-underline text-left font-medium">
                  Can I use awRAG with multiple AI platforms simultaneously?
                </AccordionTrigger>
                <AccordionContent>
                  Yes, awRAG is designed as universal knowledge infrastructure. You can connect Claude,
                  ChatGPT, Gemini, and custom applications to the same awRAG account simultaneously.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="file-types" className="border-b">
                <AccordionTrigger className="hover:no-underline text-left font-medium">
                  What file types are supported?
                </AccordionTrigger>
                <AccordionContent>
                  Currently: PDF, DOCX, TXT. Coming soon: Excel, CSV, PowerPoint, images, and code files.
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="document-limits" className="border-b">
                <AccordionTrigger className="hover:no-underline text-left font-medium">
                  How many documents can I store?
                </AccordionTrigger>
                <AccordionContent>
                  Storage limits depend on your subscription tier. See pricing at{" "}
                  <a href="/#pricing" className="text-[var(--accent-text)] hover:underline">
                    awrag.io/#pricing
                  </a>
                </AccordionContent>
              </AccordionItem>

              <AccordionItem value="self-hosting" className="border-b">
                <AccordionTrigger className="hover:no-underline text-left font-medium">
                  Can I self-host awRAG?
                </AccordionTrigger>
                <AccordionContent>
                  Yes. The app, the database schema, the migration runner, the browser extension
                  and the local embedding service are published under AGPL-3.0 and run with Docker
                  Compose on your own Linux host. Requirements, the update path and the known limits
                  are on{" "}
                  <a href="/self-host" className="text-[var(--accent-text)] hover:underline">
                    awrag.io/self-host
                  </a>
                  .
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </div>
        </div>

        <div className="mt-8 p-4 bg-[var(--tile)] border border-[var(--edge)] border-l-2 border-l-[var(--accent-line)] rounded-[var(--r-m)]">
          <h3 className="t-h3 mb-2">Need Help?</h3>
          <p className="t-body mb-2">
            For additional support or questions not covered in this FAQ, contact our team:
          </p>
          <p className="t-body">
            <strong>Email:</strong> <a href="mailto:support@awrag.io" className="text-[var(--accent-text)] hover:underline">support@awrag.io</a><br/>
            <strong>Documentation:</strong> <a href="https://awrag.io/docs" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">awRAG API Docs</a><br/>
            <strong>Privacy Policy:</strong> <a href="https://awrag.io/privacy-policy" className="text-[var(--accent-text)] hover:underline" target="_blank" rel="noopener noreferrer">https://awrag.io/privacy-policy</a>
          </p>
        </div>
      </>
    ),
    prev: { title: "Security & Best Practices", href: "/docs/security" }
  }
};
