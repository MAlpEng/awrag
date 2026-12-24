// GENERATED FILE — do not edit.
// Source: docs/diagrams/search-path.spec.json
// Builder: node docs/diagrams/build-search-path.mjs
// Change the spec (or the .sp-* rules in src/app/globals.css) and rebuild.
import * as React from "react";

export function SearchPathDiagram() {
  return (
    <figure className="sp" data-diagram="search-path">
    <div className="sp-strands">
    <div className="sp-strand" data-strand="write">
    <header className="sp-strand-head">
    <span className="sp-eyebrow">direction · in</span>
    <h3 className="sp-strand-title">Write-Time</h3>
    <p className="sp-strand-note">A document goes in once and becomes searchable passages.</p>
    </header>
    <ol className="sp-list">
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">01</span>
    <span className="sp-key">write</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">01 · write</span>
    <h3 className="sp-title">Where a document comes in</h3>
    <span className="sp-tag">the other direction</span>
    </div>
    <p className="sp-line">Reading is half of it. A document reaches the library through one of three doors:</p>
    <p className="sp-chain"><span className="sp-chain-item">MCP <code className="sp-code">add_file</code>: Base64, up to 4 MB</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">add_markdown</code> for plain text</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">POST /api/v1/documents/file</code>: multipart, up to 50 MB</span></p>
    <p className="sp-note">The extension has no write path yet; the two tool descriptions name their size limit, so an agent finds the right door itself.</p>
    </div>
    </li>
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">02</span>
    <span className="sp-key">gate</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">02 · gate</span>
    <h3 className="sp-title">The same guard as reading</h3>
    <span className="sp-tag">before a byte is stored</span>
    </div>
    <p className="sp-chain"><span className="sp-chain-item"><code className="sp-code">Authorization: Bearer rbx_…</code></span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">scope <code className="sp-code">documents:write</code></span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">project boundary</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">Idempotency-Key</code></span></p>
    <p className="sp-note">The answer is 202 with a <code className="sp-code">Location</code>, not a finished document.</p>
    </div>
    </li>
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">03</span>
    <span className="sp-key">ingest</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">03 · ingest</span>
    <h3 className="sp-title">Convert, then cut</h3>
    <span className="sp-tag">deterministic</span>
    </div>
    <p className="sp-chain"><span className="sp-chain-item">PDF/DOCX/XLSX → Markdown</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">chunker carries page, section and kind</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">back-matter filter drops <code className="sp-code">AWRAG_DROP_REFERENCES</code> sections</span></p>
    <p className="sp-note">Reference lists never become a chunk, so they cannot outrank an answer later.</p>
    </div>
    </li>
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">04</span>
    <span className="sp-key">embed</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">04 · embed</span>
    <h3 className="sp-title">Embed in batches</h3>
    <span className="sp-tag">asynchronous</span>
    </div>
    <p className="sp-chain"><span className="sp-chain-item">embedding sidecar on :8011</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">25 chunks per write, 40 per read</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">processing</code> → <code className="sp-code">completed</code></span></p>
    <p className="sp-note">A watchdog re-queues documents whose embedding run died, so nothing stays invisible.</p>
    </div>
    </li>
    <li className="sp-row is-source">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">05</span>
    <span className="sp-key">store</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">05 · store</span>
    <h3 className="sp-title">One table feeds both channels</h3>
    <span className="sp-tag">the hinge</span>
    </div>
    <p className="sp-line"><code className="sp-code">document_chunks</code> holds the text, the vector, the page, the section and the chunk kind. Every retrieval channel below reads exactly this table. There is no second index for agents.</p>
    </div>
    </li>
    </ol>
    </div>
    <div className="sp-strand" data-strand="query">
    <header className="sp-strand-head">
    <span className="sp-eyebrow">direction · out</span>
    <h3 className="sp-strand-title">Query-Time</h3>
    <p className="sp-strand-note">A question comes back as passages that you can point at.</p>
    </header>
    <ol className="sp-list">
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">01</span>
    <span className="sp-key">gate</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">01 · gate</span>
    <h3 className="sp-title">Authenticate the key</h3>
    <span className="sp-tag">before anything else</span>
    </div>
    <p className="sp-chain"><span className="sp-chain-item"><code className="sp-code">Authorization: Bearer rbx_…</code></span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">scope check</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">project boundary</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item">60 requests/min per key</span></p>
    <p className="sp-note">Nothing is embedded and no channel is queried before this passes.</p>
    </div>
    </li>
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">02</span>
    <span className="sp-key">query</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">02 · query</span>
    <h3 className="sp-title">One question, two shapes</h3>
    
    </div>
    <p className="sp-line">The same question is turned into two search inputs at the same time:</p>
    <p className="sp-chain"><span className="sp-chain-item"><code className="sp-code">query embedding</code> from the sidecar on :8011</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">tsquery</code> from the same words</span></p>
    </div>
    </li>
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">03</span>
    <span className="sp-key">retrieval</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">03 · retrieval</span>
    <h3 className="sp-title">Two channels, in parallel</h3>
    <span className="sp-tag">‖ parallel</span>
    </div>
    <div className="sp-channels">
    <div className="sp-channel">
    <span className="sp-channel-label">Vector</span>
    <p className="sp-line">pgvector, cosine distance</p>
    <p className="sp-line"><code className="sp-code">candidate_limit</code> nearest chunks</p>
    </div>
    <span className="sp-channel-split" aria-hidden="true">‖</span>
    <div className="sp-channel">
    <span className="sp-channel-label">Full text</span>
    <p className="sp-line"><code className="sp-code">content_tsv</code></p>
    <p className="sp-line"><code className="sp-code">ts_rank</code>, top 20</p>
    </div>
    </div>
    <p className="sp-note">Neither channel waits for the other; each returns its own ranking.</p>
    </div>
    </li>
    <li className="sp-row is-accent">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">04</span>
    <span className="sp-key">fusion</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">04 · fusion</span>
    <h3 className="sp-title">Reciprocal Rank Fusion</h3>
    <span className="sp-tag">the join</span>
    </div>
    <p className="sp-formula"><code className="sp-formula-code">1 / (60 + rank)</code><span className="sp-formula-text">per channel, summed → <code className="sp-code">rrf_score</code></span></p>
    <p className="sp-line">A channel that did not return a chunk contributes nothing for it. The score is a rank score, not a similarity.</p>
    </div>
    </li>
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">05</span>
    <span className="sp-key">gate</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">05 · gate</span>
    <h3 className="sp-title">Trim the candidate</h3>
    
    </div>
    <p className="sp-chain"><span className="sp-chain-item"><code className="sp-code">min_doc_score</code>, default 0.01</span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">threshold</code></span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">limit</code></span><span className="sp-arrow" aria-hidden="true">→</span><span className="sp-chain-item"><code className="sp-code">kinds</code> filter</span></p>
    <p className="sp-note"><code className="sp-code">limit</code> caps documents, not chunks; the chunk pool came from <code className="sp-code">candidate_limit</code>.</p>
    </div>
    </li>
    <li className="sp-row is-optional">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">06</span>
    <span className="sp-key">rerank</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">06 · rerank</span>
    <h3 className="sp-title">Rerank the list</h3>
    <span className="sp-tag">optional</span>
    </div>
    <p className="sp-line">A chat model scores the candidate list in one listwise call.</p>
    <p className="sp-line">Behind <code className="sp-code">RERANK_ENABLED</code>. If the model fails or times out, the RRF order stands unchanged.</p>
    </div>
    </li>
    <li className="sp-row">
    <div className="sp-rail" aria-hidden="true">
    <span className="sp-dot"></span>
    <span className="sp-step">07</span>
    <span className="sp-key">response</span>
    </div>
    <div className="sp-node">
    <div className="sp-head">
    <span className="sp-eyebrow">07 · response</span>
    <h3 className="sp-title">Grouped by document</h3>
    
    </div>
    <p className="sp-line">Top-k chunks per document. Every chunk keeps its provenance, so a passage can be pointed at:</p>
    <ul className="sp-chips"><li className="sp-chip">document_id</li><li className="sp-chip">title</li><li className="sp-chip">page</li><li className="sp-chip">section</li><li className="sp-chip">chunk kind</li></ul>
    </div>
    </li>
    </ol>
    </div>
    </div>
    <figcaption className="sp-caption">
    <span>Every arrow is taken from the running service. Write path: MCP tools or multipart into the same ingest pipeline; read path: two channels, fusion by rank with <code className="sp-code">k_const := 60.0</code>, trimmed candidate list.</span>
    <ul className="sp-legend"><li className="sp-legend-item">dashed edge: optional, behind a runtime switch or not a step</li><li className="sp-legend-item">tinted edge: the fusion step, the one a technical reader looks for</li></ul>
    </figcaption>
    </figure>
  );
}
