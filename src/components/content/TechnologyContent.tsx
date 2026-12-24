import * as React from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Section, SectionHead } from "@/components/homepage/Section";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Database, Zap, Globe, Search, Cpu, Layers, Sparkles, Shield, BookOpen, Archive, Check, X } from "lucide-react";

interface TechnologyContentProps {
  variant: 'landing' | 'dedicated';
}

/* Vergleichsblock: awRAG gut / Big-Tech-Bytes. Statusfarbe traegt die Bedeutung,
   die Flaeche bleibt neutral (2.5, kein getoenter Kasten). */
function VerdictBlock({
  positive,
  heading,
  items,
}: {
  positive: boolean;
  heading: string;
  items: string[];
}) {
  const Icon = positive ? Check : X;
  const tone = positive ? "text-[var(--success)]" : "text-[var(--danger)]";
  return (
    <div className="rounded-surface border border-[var(--card-hair)] bg-[var(--tile)] p-4">
      <p className="t-body-s mb-2 flex items-center gap-2 font-semibold text-[var(--ink)]">
        <Icon className={`h-4 w-4 flex-shrink-0 ${tone}`} />
        {heading}
      </p>
      <ul className="ml-6 space-y-1">
        {items.map((item) => (
          <li key={item} className="t-caption list-disc">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

const bulletsTheirs = [
  "Files you open and read yourself",
  "Keyword-only search, no understanding of content",
  "Locked inside their ecosystem",
  "Data scanned, sold, or handed over",
];

const bulletsOurs = [
  "Direct, cited answers from your documents",
  "Semantic search that understands what you mean",
  "Available everywhere, Gmail, Slack, Docs, any AI assistant",
  "EU servers only, never scanned or sold",
];

export function TechnologyContent({ variant }: TechnologyContentProps) {
  if (variant === 'landing') {
    return (
      <Section id="technology">
          <SectionHead
            title="More than file storage, intelligent access"
            eyebrow={
              <Badge variant="secondary">
                <Sparkles className="mr-2 inline h-4 w-4" />
                Knowledge Storage technology
              </Badge>
            }
            lede="Google Drive & Co store bytes. awRAG stores meaning. Your documents turned into answers, context, and citations, accessible from any AI tool, any website, all on EU servers."
          />

          <div className="mb-12 grid gap-[var(--grid-gap)] md:grid-cols-2">
            {/* Karte 1: RAG-Technologie */}
            <Card className="p-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                    <Database className="h-5 w-5 text-[var(--ink-2)]" />
                  </div>
                  <h3 className="t-h4">How the RAG technology works</h3>
                </div>

                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="what-is-rag">
                    <AccordionTrigger className="text-left">What is RAG?</AccordionTrigger>
                    <AccordionContent>
                      <p className="t-body-s">
                        Think of RAG as a smart librarian for your documents. Instead of searching
                        for exact words, it understands the <strong className="text-[var(--ink)]">meaning</strong>{" "}
                        of your questions and finds relevant answers even if they use different words.
                      </p>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="how-search-works">
                    <AccordionTrigger className="text-left">How does RAG search work?</AccordionTrigger>
                    <AccordionContent>
                      <ol className="space-y-2">
                        <li className="flex gap-2">
                          <Badge variant="secondary" className="h-5 flex-shrink-0">1</Badge>
                          <span className="t-body-s">Your documents are split into small, meaningful chunks</span>
                        </li>
                        <li className="flex gap-2">
                          <Badge variant="secondary" className="h-5 flex-shrink-0">2</Badge>
                          <span className="t-body-s">Each chunk becomes a 768-dimensional semantic vector (embedding)</span>
                        </li>
                        <li className="flex gap-2">
                          <Badge variant="secondary" className="h-5 flex-shrink-0">3</Badge>
                          <span className="t-body-s">Your question is converted to the same vector format</span>
                        </li>
                        <li className="flex gap-2">
                          <Badge variant="secondary" className="h-5 flex-shrink-0">4</Badge>
                          <span className="t-body-s">Vector similarity finds semantically related content</span>
                        </li>
                        <li className="flex gap-2">
                          <Badge variant="secondary" className="h-5 flex-shrink-0">5</Badge>
                          <span className="t-body-s">Results are reranked for maximum relevance</span>
                        </li>
                      </ol>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="why-better">
                    <AccordionTrigger className="text-left">Why is RAG better than regular search?</AccordionTrigger>
                    <AccordionContent>
                      <ul className="space-y-2">
                        <li className="flex items-start gap-2">
                          <Zap className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Sub-second search across millions of documents</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Globe className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">100+ languages with cross-language search capability</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Search className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Understands meaning, not just keywords</span>
                        </li>
                      </ul>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </div>
            </Card>

            {/* Karte 2: Unterschied */}
            <Card className="p-6">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                    <Cpu className="h-5 w-5 text-[var(--ink-2)]" />
                  </div>
                  <h3 className="t-h4">What makes awRAG.io different</h3>
                </div>

                <Accordion type="single" collapsible className="w-full">
                  <AccordionItem value="universal-ai">
                    <AccordionTrigger className="flex items-center justify-start gap-2 text-left">
                      <Sparkles className="h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                      <span>Upload once, access everywhere</span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <p className="t-body-s mb-3">
                        <strong className="text-[var(--ink)]">Upload your documents to awRAG once,</strong>{" "}
                        and any AI assistant or website can instantly search through all of them via
                        the browser extension on Gmail, Slack, Google Docs, or any AI platform like
                        Claude, GPT, Gemini.
                      </p>
                      <p className="t-body-s mb-3">
                        With Google Drive, iCloud &amp; Co? Each AI gets basic file access, and you
                        are locked inside their ecosystem.
                      </p>
                      <Badge variant="outline">Universal access, not locked in a silo</Badge>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="zotero-import">
                    <AccordionTrigger className="flex items-center justify-start gap-2 text-left">
                      <BookOpen className="h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                      <span>One-click Zotero import</span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <p className="t-body-s mb-3">
                        <strong className="text-[var(--ink)]">Import your entire Zotero library with one click.</strong>{" "}
                        Preview your collections, then import all or select specific ones. All your
                        research papers, PDFs, and academic documents are automatically processed
                        and ready for AI-powered search in minutes.
                      </p>
                      <p className="t-body-s mb-3">
                        Perfect for researchers and academics who want to make their existing Zotero
                        collections instantly searchable with any AI assistant.
                      </p>
                      <Badge variant="outline">Academic research made easy</Badge>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="multilingual">
                    <AccordionTrigger className="flex items-center justify-start gap-2 text-left">
                      <Globe className="h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                      <span>Cross-language semantic retrieval</span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-3">
                        <VerdictBlock
                          positive
                          heading="awRAG: true cross-language search"
                          items={[
                            "Ask in English, get answers from German docs.",
                            "Search in Chinese, find French content. 100+ languages.",
                          ]}
                        />
                        <VerdictBlock
                          positive={false}
                          heading="Google Drive, iCloud & Co: keyword-only search"
                          items={[
                            "No understanding of content.",
                            "No cross-language capability. Files you open and read yourself.",
                          ]}
                        />
                      </div>

                      <div className="mt-4 space-y-2">
                        <p className="t-label">Examples</p>
                        {[
                          { tag: "AR", query: '"التصميم"', origin: "Arabic", target: "German docs" },
                          { tag: "ES", query: '"diseño de aviones"', origin: "Spanish", target: "Japanese docs" },
                          { tag: "JA", query: '"研究方法"', origin: "Japanese", target: "English docs" },
                        ].map((row) => (
                          <div
                            key={row.tag}
                            className="flex items-center gap-3 rounded-control border border-[var(--card-hair)] bg-[var(--row)] p-2"
                          >
                            <span className="t-label w-6 text-[var(--ink-2)]">{row.tag}</span>
                            <div className="flex-1">
                              <span className="t-mono text-[var(--ink)]">{row.query}</span>
                              <span className="t-caption ml-2">({row.origin})</span>
                            </div>
                            <span className="t-caption text-[var(--accent-text)]" aria-hidden>
                              -&gt;
                            </span>
                            <span className="t-caption">{row.target}</span>
                          </div>
                        ))}
                      </div>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="google-drive">
                    <AccordionTrigger className="flex items-center justify-start gap-2 text-left">
                      <Database className="h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                      <span>Superior to Google Drive, iCloud &amp; Co</span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <div className="space-y-3">
                        <VerdictBlock
                          positive={false}
                          heading="Google Drive, iCloud & Co store bytes"
                          items={bulletsTheirs}
                        />
                        <VerdictBlock
                          positive
                          heading="awRAG stores meaning, Knowledge Storage"
                          items={bulletsOurs}
                        />
                      </div>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="technology">
                    <AccordionTrigger className="flex items-center justify-start gap-2 text-left">
                      <Layers className="h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                      <span>Production-grade technology</span>
                    </AccordionTrigger>
                    <AccordionContent>
                      <ul className="space-y-2">
                        <li className="flex items-start gap-2">
                          <Layers className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Advanced multilingual embeddings (768 dimensions, self-hosted)</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Database className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">
                            Our retrieval quality is measured per run; see the{" "}
                            <Link href="/benchmark" className="text-[var(--accent-text)] hover:underline">
                              benchmark page
                            </Link>
                            .
                          </span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Zap className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Advanced reranking for 15-30% precision improvement</span>
                        </li>
                      </ul>
                      <p className="t-caption mt-3">
                        Enterprise-grade infrastructure that typically requires 18+ months to build
                        from scratch.
                      </p>
                    </AccordionContent>
                  </AccordionItem>

                  <AccordionItem value="item-7">
                    <AccordionTrigger>
                      <div className="flex items-center gap-3">
                        <Archive className="h-5 w-5 text-[var(--ink-2)]" />
                        <span>RIS/BibTeX literature import</span>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <ul className="space-y-2">
                        <li className="flex items-start gap-2">
                          <Archive className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Support for academic reference formats (RIS and BibTeX)</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <BookOpen className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">One-click import from reference managers (Zotero, Mendeley, EndNote)</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Database className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Batch upload capability via ZIP export</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Shield className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Maintains metadata and citation information</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <Layers className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                          <span className="t-body-s">Swiss data storage (SOC 2 certified)</span>
                        </li>
                      </ul>
                      <p className="t-caption mt-3">
                        Perfect for researchers and academics managing large literature collections.
                      </p>
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </div>
            </Card>
          </div>

          <div className="text-center">
            <p className="t-caption">
              Your knowledge, safely on EU servers. Turned into answers, not just files. Available
              everywhere you work.
            </p>
          </div>
      </Section>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-12">
      <div className="space-y-4 text-center">
        <h1 className="t-h1">How it works</h1>
        <p className="t-lead">Your documents become searchable knowledge for any AI assistant</p>
      </div>

      <Card className="p-6 md:p-8">
        <div className="space-y-8">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                <Database className="h-7 w-7 text-[var(--ink-2)]" />
              </div>
              <h2 className="t-h3">How RAG actually works</h2>
            </div>

            <p className="t-body-s">
              Retrieval-Augmented Generation (RAG) is not just data storage; it is an intelligent
              retrieval system that understands the semantic meaning of your content.
            </p>

            <div className="space-y-4 rounded-surface border border-[var(--card-hair)] bg-[var(--row)] p-6">
              <h3 className="t-h4">The RAG pipeline</h3>
              <ol className="space-y-3">
                <li className="flex gap-3">
                  <Badge variant="secondary" className="flex-shrink-0">1</Badge>
                  <span className="t-body-s">
                    <strong className="text-[var(--ink)]">Document processing:</strong> your PDFs are
                    parsed and split into 200-token chunks with 20-token overlap to preserve context
                    at boundaries.
                  </span>
                </li>
                <li className="flex gap-3">
                  <Badge variant="secondary" className="flex-shrink-0">2</Badge>
                  <span className="t-body-s">
                    <strong className="text-[var(--ink)]">Embedding generation:</strong> each chunk is
                    transformed into a 768-dimensional vector using an advanced multilingual
                    embedding model, capturing semantic meaning across 100+ languages.
                  </span>
                </li>
                <li className="flex gap-3">
                  <Badge variant="secondary" className="flex-shrink-0">3</Badge>
                  <span className="t-body-s">
                    <strong className="text-[var(--ink)]">Vector storage:</strong> embeddings are
                    stored in PostgreSQL with the pgvector extension, indexed using HNSW
                    (Hierarchical Navigable Small World) for sub-100ms retrieval.
                  </span>
                </li>
                <li className="flex gap-3">
                  <Badge variant="secondary" className="flex-shrink-0">4</Badge>
                  <span className="t-body-s">
                    <strong className="text-[var(--ink)]">Hybrid search:</strong> queries use both
                    vector similarity (semantic) and PostgreSQL full-text search (keyword matching)
                    for optimal recall.
                  </span>
                </li>
                <li className="flex gap-3">
                  <Badge variant="secondary" className="flex-shrink-0">5</Badge>
                  <span className="t-body-s">
                    <strong className="text-[var(--ink)]">Reranking:</strong> a reranking pass refines
                    top-k results with a cross-encoder model, improving precision by 15-30% for
                    complex queries.
                  </span>
                </li>
              </ol>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                <Cpu className="h-7 w-7 text-[var(--ink-2)]" />
              </div>
              <h2 className="t-h3">What makes awRAG particularly sophisticated</h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Layers className="h-5 w-5 text-[var(--ink-2)]" />
                  Advanced embedding model
                </h3>
                <ul className="space-y-1">
                  <li className="t-body-s list-disc">Advanced multilingual embedding model (768 dimensions)</li>
                  <li className="t-body-s list-disc">100+ languages with cross-language search capability</li>
                  <li className="t-body-s list-disc">Trained on 1B English + 500M non-English pairs</li>
                  <li className="t-body-s list-disc">Float32 precision for maximum accuracy</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Database className="h-5 w-5 text-[var(--ink-2)]" />
                  Dual-index vector strategy
                </h3>
                <ul className="space-y-1">
                  <li className="t-body-s list-disc">
                    HNSW (primary): approximate nearest-neighbour search over the embedding index
                  </li>
                  <li className="t-body-s list-disc">
                    Retrieval quality is measured per run; see the{" "}
                    <Link href="/benchmark" className="text-[var(--accent-text)] hover:underline">
                      benchmark page
                    </Link>
                  </li>
                  <li className="t-body-s list-disc">IVFFlat (fallback): ensures query availability</li>
                  <li className="t-body-s list-disc">M=16, ef_construction=64 for optimal performance</li>
                  <li className="t-body-s list-disc">Cosine similarity for normalized embeddings</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Search className="h-5 w-5 text-[var(--ink-2)]" />
                  Industry-standard hybrid search
                </h3>
                <ul className="space-y-1">
                  <li className="t-body-s list-disc">Vector similarity for semantic understanding</li>
                  <li className="t-body-s list-disc">PostgreSQL full-text for keyword matching</li>
                  <li className="t-body-s list-disc">Universal language support (no detection overhead)</li>
                  <li className="t-body-s list-disc">Same approach as Pinecone, Weaviate, Elasticsearch</li>
                </ul>
              </div>

              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Zap className="h-5 w-5 text-[var(--ink-2)]" />
                  Production optimizations
                </h3>
                <ul className="space-y-1">
                  <li className="t-body-s list-disc">Token-based chunking (gpt-tokenizer, cl100k_base)</li>
                  <li className="t-body-s list-disc">Batch embedding (up to 96 chunks per API call)</li>
                  <li className="t-body-s list-disc">Memory-efficient processing (&lt;100MB for 50MB PDFs)</li>
                  <li className="t-body-s list-disc">Automatic deduplication (hash-based detection)</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                <Sparkles className="h-7 w-7 text-[var(--ink-2)]" />
              </div>
              <h2 className="t-h3">What makes awRAG special</h2>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Globe className="h-5 w-5 text-[var(--ink-2)]" />
                  Cross-language semantic retrieval
                </h3>
                <p className="t-body-s">
                  Ask in English, get answers from German docs. Search in Chinese, find French
                  content. 100+ languages with true cross-language understanding that competitors
                  do not offer.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-[var(--ink-2)]" />
                  Upload once, search from any AI
                </h3>
                <p className="t-body-s">
                  Upload your documents once, and every AI assistant (Claude, GPT, Gemini, future
                  models) can instantly search through all of them. With Google Drive, iCloud &amp;
                  Co, you are locked inside their ecosystem with basic file access.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Zap className="h-5 w-5 text-[var(--ink-2)]" />
                  Fast
                </h3>
                <p className="t-body-s">
                  Get answers in under 1 second, even across millions of documents.
                  Production-ready performance.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="t-h4 flex items-center gap-2">
                  <Shield className="h-5 w-5 text-[var(--ink-2)]" />
                  Enterprise security
                </h3>
                <p className="t-body-s">
                  Your documents are protected with enterprise-grade security and SOC 2-compliant
                  audit logging.
                </p>
              </div>
            </div>

            <div className="mt-8 space-y-4">
              <VerdictBlock
                positive
                heading="awRAG: true cross-language search"
                items={[
                  "Ask in English, get answers from German docs.",
                  "Search in Chinese, find French content. 100+ languages.",
                ]}
              />
              <VerdictBlock
                positive={false}
                heading="Google Drive, iCloud & Co: keyword-only search"
                items={[
                  "No understanding of content.",
                  "No cross-language capability. Files you open and read yourself.",
                ]}
              />
              <VerdictBlock positive={false} heading="Google Drive, iCloud & Co store bytes" items={bulletsTheirs} />
              <VerdictBlock positive heading="awRAG stores meaning, Knowledge Storage" items={bulletsOurs} />
            </div>
          </div>

          <div className="rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]">
            <h3 className="t-h4 mb-3 flex items-center gap-2">
              <Shield className="h-5 w-5 text-[var(--ink-2)]" />
              Why this matters for you
            </h3>
            <p className="t-body-s">
              Google Drive stores bytes. awRAG stores meaning. This is the technology behind
              Knowledge Storage, turning your documents into answers, context, and citations,
              accessible from anywhere on the web, all on EU servers that never scan or sell your
              data.
            </p>
          </div>
        </div>
      </Card>

      <div className="space-y-2 text-center">
        <p className="t-caption">Performance: ~700ms average query time, scalability: millions of documents</p>
        <p className="t-caption">Security: enterprise-grade RLS + OAuth 2.0, compliance: SOC 2 audit logging</p>
      </div>
    </div>
  );
}
