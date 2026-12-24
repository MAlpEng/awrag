import type { Metadata } from "next";
import { MainLayout } from "@/components/layout/MainLayout";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "How awRAG measures retrieval quality",
  description:
    "44 of 44 curated questions and 25 of 25 questions on a real 326-document library return the expected document in the top 8. Measured per run, raw results in the repository.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const benchmarkLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "How awRAG measures retrieval quality",
  url: `${SITE_URL}/benchmark`,
  about: { "@id": ORG_ID },
  publisher: { "@id": ORG_ID },
};

type ResultRow = {
  metric: string;
  measured: string;
};

const results: ResultRow[] = [
  {
    metric: "Recall@8, curated 96-paper set, 44 answerable questions",
    measured: "1.0000",
  },
  {
    metric: "Recall@8, real library, 326 documents, 25 answerable questions",
    measured: "1.0000",
  },
  {
    metric: "MRR@8, real library",
    measured: "0.8413",
  },
  {
    metric: "nDCG@8, curated set",
    measured: "0.9175",
  },
  {
    metric: "Refusal of unanswerable questions",
    measured: "1.00 (5 of 5)",
  },
  {
    metric: "Answers whose statements are backed by a cited passage",
    measured: "1.00 (15 of 15)",
  },
];

export default function BenchmarkPage() {
  return (
    <MainLayout>
      <JsonLd data={benchmarkLd} />
      <article className="mx-auto max-w-3xl py-10 md:py-16">
        <h1 className="t-h1 mb-4">How we measure awRAG</h1>
        <p className="t-lead mb-4">
          Every retrieval number on this site comes from a script in our repository, not from an
          estimate. This page says what is measured, how it is built, and what the numbers were in
          December 2026.
        </p>

        <section className="mt-14">
          <h2 className="t-h2 mb-4">What we measure</h2>
          <p className="t-body mb-4">
            Retrieval and answer quality are measured separately, because they fail in different
            ways. A search can find the right document and still be useless if the answer built on
            top of it invents a number.
          </p>
          <p className="t-body mb-3">Retrieval is scored per test question on three axes:</p>
          <ul className="t-body mb-4 space-y-2">
            <li>
              <strong className="text-[var(--ink)]">Recall@8</strong>, does the document we labelled
              as the answer appear in the eight results the system returns?
            </li>
            <li>
              <strong className="text-[var(--ink)]">MRR@8</strong>, at which rank does it appear? A
              hit at rank 1 counts 1.0, a hit at rank 8 counts 0.125.
            </li>
            <li>
              <strong className="text-[var(--ink)]">nDCG@8</strong>, is the ordering above the hit
              sensible, or does it put noise ahead of the second expected document?
            </li>
          </ul>
          <p className="t-body mb-4">
            The answer layer is measured on a different question: is every statement in an answer
            backed by a passage from the returned documents, and does the system decline when the
            corpus does not contain the answer? Citation coverage is a rule check against the
            stored answer.
          </p>
        </section>

        <section className="mt-14">
          <h2 className="t-h2 mb-4">How it is built</h2>
          <ul className="t-body space-y-3">
            <li>
              <strong className="text-[var(--ink)]">Two golden sets.</strong>{" "}
              <code className="t-mono text-[var(--ink)]">evals/golden-v1.jsonl</code> holds 50
              questions over a curated 96-paper scientific corpus in five fields: 44 answerable, 6
              marked unanswerable, 15 of the 50 reserved as holdout rows that are not looked at
              while tuning. <code className="t-mono text-[var(--ink)]">evals/golden-real-v1.jsonl</code>{" "}
              holds 30 questions over one real user library with 326 documents: 25 answerable, 5
              unanswerable, 9 holdout. It includes resume-trap questions, a CV that mentions a field
              without answering the question, so a keyword match cannot pass as a hit.
            </li>
            <li>
              <strong className="text-[var(--ink)]">Labels on document level.</strong> Each question
              carries the document keys that answer it, not a chunk id. A hit means &ldquo;the right
              paper&rdquo; and is checked by hand against the returned passages.
            </li>
            <li>
              <strong className="text-[var(--ink)]">Three passes per question.</strong> Every
              question runs three times against the full chain, query understanding and rerank
              included. The reported value is the mean of the three passes, so one lucky run does
              not become the number.
            </li>
            <li>
              <strong className="text-[var(--ink)]">Rule checks over stored answers.</strong> The
              answer runs keep every response, its citations and its per-rule verdicts, so a rule
              change can be re-applied to the same answers without a new model run.
            </li>
          </ul>
        </section>

        <section className="mt-14">
          <h2 className="t-h2 mb-4">Results</h2>
          <p className="t-body mb-6">
            December 2026. Every row is a script in the repository; the raw runs are linked below.
          </p>
          <div className="overflow-hidden rounded-surface border border-[var(--card-edge)] bg-[var(--card)] px-4 [box-shadow:var(--inner),var(--shadow-s)]">
            <div className="hidden border-b border-[var(--edge)] py-2 sm:grid sm:grid-cols-[minmax(0,1fr)_9rem] sm:gap-4">
              <span className="t-label">Metric</span>
              <span className="t-label">Measured</span>
            </div>
            {results.map((row) => (
              <div
                key={row.metric}
                className="border-b border-[var(--card-hair)] py-3 last:border-0 sm:grid sm:grid-cols-[minmax(0,1fr)_9rem] sm:items-baseline sm:gap-4"
              >
                <div className="t-body-s">{row.metric}</div>
                <div className="t-mono mt-1.5 font-semibold text-[var(--ink)] sm:mt-0">
                  {row.measured}
                </div>
              </div>
            ))}
          </div>
          <p className="t-caption mt-6">
            Source of the retrieval rows:{" "}
            <code className="t-mono text-[var(--ink)]">evals/results/v2/A1b.json</code> and{" "}
            <code className="t-mono text-[var(--ink)]">evals/results/v2/REAL1.json</code>; answer
            rows: <code className="t-mono text-[var(--ink)]">evals/results/answer-v1.json</code> and{" "}
            <code className="t-mono text-[var(--ink)]">evals/results/v2/answer-real-mirror.json</code>.
            The full report with all criteria is in{" "}
            <code className="t-mono text-[var(--ink)]">evals/report-production-readiness-2026-12.md</code>.
          </p>
        </section>

        <section className="mt-14">
          <h2 className="t-h2 mb-4">Reproduce</h2>
          <p className="t-body mb-4">
            The contract, the runner and the raw artefacts are in the repository:
          </p>
          <ul className="space-y-2">
            <li className="t-mono text-[var(--ink)]">evals/README.md, the evaluation contract</li>
            <li className="t-mono text-[var(--ink)]">evals/run_eval.py, retrieval runs</li>
            <li className="t-mono text-[var(--ink)]">evals/run_answer_eval.py, answer runs and rule checks</li>
            <li className="t-mono text-[var(--ink)]">evals/results/, every run, per question</li>
          </ul>
          <p className="t-caption mt-4">
            Runs against the production stack are executed from the host that holds the eval key;
            the key itself is not in the repository. Everything after the HTTP call can be
            re-computed from the stored responses.
          </p>
        </section>

        <section className="mt-14 border-t border-[var(--card-hair)] pt-8">
          <h2 className="t-h2 mb-4">Changelog</h2>
          <p className="t-body-s">
            December 2026: first published run. The numbers above are the ones committed in{" "}
            <code className="t-mono text-[var(--ink)]">85b0fec</code>.
          </p>
        </section>
      </article>
    </MainLayout>
  );
}
