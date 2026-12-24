import type { Metadata } from "next";
import Link from "next/link";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { JsonLd } from "@/components/seo/JsonLd";
import { SelfHostQuestions } from "@/components/self-host/SelfHostQuestions";
import {
  ArrowRight,
  BookOpen,
  Check,
  Cpu,
  Database,
  Github,
  LifeBuoy,
  Minus,
  Server,
  Terminal,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Self-hosting | awRAG.io",
  description:
    "Run awRAG on your own Linux host with Docker Compose: AGPL-3.0 source for the app, the schema, the extension and the embedding service, with your own model key.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;
const REPO = "https://github.com/MAlpEng/awrag";

const selfHostLd = {
  "@context": "https://schema.org",
  "@type": "TechArticle",
  headline: "Self-hosting awRAG",
  url: `${SITE_URL}/self-host`,
  about: { "@id": ORG_ID },
  publisher: { "@id": ORG_ID },
};

/* Was im Export liegt. Jede Zeile steht so in docs/self-host/README.md im
   oeffentlichen Repo — keine Zeile verspricht Feature-Paritaet mit dem
   gehosteten Dienst (Entscheidung 22.12.2026). */
const included = [
  {
    icon: Server,
    title: "Web app and extension",
    body: "Next.js app plus the source of the browser extension. Point it at your host, it works the same way.",
  },
  {
    icon: Database,
    title: "Schema, search, auth",
    body: "Postgres with pgvector, the hybrid search functions, row-level security, GoTrue auth, storage and the gateway.",
  },
  {
    icon: Cpu,
    title: "Local embeddings",
    body: "A CPU embedding service with 768 dimensions and multilingual weights. No external embedding API needed.",
  },
  {
    icon: Terminal,
    title: "One-shot install",
    body: "Docker Compose, a migration runner and an .env.example with every variable already named.",
  },
];

const requirements = [
  { label: "OS", value: "Linux x86_64" },
  { label: "Docker", value: "Engine 24+ with Compose v2" },
  { label: "RAM", value: "8 GB" },
  { label: "Disk", value: "25 GB" },
  { label: "CPU", value: "2 cores" },
  { label: "Network", value: "Outbound HTTPS during the build" },
];

const notIncluded = [
  "A hosted account, billing, plans or checkout",
  "Teams and shared workspaces",
  "Any language model or API key, you bring your own",
  "SLA, support contract or high availability",
];

const guides = [
  {
    icon: Github,
    label: "Repository",
    body: "The code, the licence and the issue tracker.",
    href: REPO,
  },
  {
    icon: BookOpen,
    label: "Documentation",
    body: "Step by step from clone to a running stack.",
    href: `${REPO}/blob/main/docs/self-host/README.md`,
  },
  {
    icon: LifeBuoy,
    label: "Troubleshooting",
    body: "The failure modes people actually hit.",
    href: `${REPO}/blob/main/docs/self-host/TROUBLESHOOTING.md`,
  },
];

export default function Page() {
  return (
    <MainLayout>
      <JsonLd data={selfHostLd} />

      {/* Hero-Block: Papier + Punkt-Raster, kein Gradient, kein Glow */}
      <div className="hero-block mb-12 overflow-hidden rounded-surface p-8 md:p-14">
        <div className="text-center">
          <div className="mb-6">
            <Badge variant="secondary">
              <Github className="mr-2 inline h-4 w-4 text-[var(--ink-2)]" aria-hidden="true" />
              AGPL-3.0-only
            </Badge>
          </div>
          <h1 className="t-display-1 mx-auto mb-4 max-w-[18ch]">
            Run it on <span className="hero-em">your hardware.</span>
          </h1>
          <p className="t-lead mx-auto mb-8 max-w-[58ch]">
            The whole stack is public: app, database schema, browser extension and the embedding
            service. Docker Compose on a Linux host, your own model key, no account and no billing.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a href={REPO} target="_blank" rel="noopener noreferrer">
              <Button>
                <Github className="mr-2 h-4 w-4" />
                Get the code
              </Button>
            </a>
            <Link href="/#pricing">
              <Button variant="secondary">Use managed hosting instead</Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Was im Export liegt */}
      <section className="mb-12">
        <h2 className="t-section mb-2">What you run</h2>
        <p className="t-lead mb-8 max-w-[62ch]">
          Everything the hosted service needs, except the operations. That part is yours, and it is
          the point.
        </p>
        <div className="grid grid-cols-1 gap-[var(--grid-gap)] md:grid-cols-2">
          {included.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-4 rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]"
              >
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                  <Icon className="h-5 w-5 text-[var(--ink-2)]" />
                </div>
                <div className="min-w-0">
                  <h3 className="t-h4 mb-2">{item.title}</h3>
                  <p className="t-body-s">{item.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Was es braucht + was nicht dabei ist */}
      <section className="mb-12 grid grid-cols-1 gap-[var(--grid-gap)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 md:p-8 [box-shadow:var(--inner),var(--shadow-s)]">
          <h2 className="t-h3 mb-1">What it needs</h2>
          <p className="t-caption mb-6">One host. Ports stay on the loopback interface.</p>
          <dl>
            {requirements.map((row, i) => (
              <div
                key={row.label}
                className={`flex items-baseline justify-between gap-6 py-3 ${
                  i < requirements.length - 1 ? "border-b border-[var(--card-hair)]" : ""
                }`}
              >
                <dt className="t-label text-[var(--ink-2)]">{row.label}</dt>
                <dd className="t-body-s text-right text-[var(--ink)]">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="t-caption mt-6">
            Single-host setup, not hardened for the open internet. Put a reverse proxy with TLS in
            front of it if other people should reach it.
          </p>
        </div>

        <div className="rounded-surface border border-[var(--card-edge)] bg-[var(--surface)] p-6 md:p-8">
          <h2 className="t-h3 mb-1">What you do not get</h2>
          <p className="t-caption mb-6">Said plainly, because nobody reads the fine print.</p>
          <ul className="space-y-3">
            {notIncluded.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <Minus className="mt-1 h-4 w-4 flex-shrink-0 text-[var(--ink-3)]" />
                <span className="t-body-s text-[var(--ink-2)]">{item}</span>
              </li>
            ))}
          </ul>
          <p className="t-caption mt-6">
            The hosted service runs ahead of the export on some paths. Nothing here promises that
            the two stay identical.
          </p>
        </div>
      </section>

      {/* Fragen, die vor dem Start kommen — nach den Anforderungen, vor der Doku */}
      <SelfHostQuestions />

      {/* Drei Wege in die Doku, als Karten */}
      <section className="mb-12">
        <h2 className="t-section mb-2">Start here</h2>
        <p className="t-lead mb-8 max-w-[62ch]">
          Clone, fill in the environment, migrate, log in. The guide takes about fifteen minutes.
        </p>
        <div className="grid grid-cols-1 gap-[var(--grid-gap)] md:grid-cols-3">
          {guides.map((guide) => {
            const Icon = guide.icon;
            return (
              <a
                key={guide.label}
                href={guide.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col gap-3 rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 transition-colors [transition-duration:var(--dur-1)] hover:border-[var(--edge-2)] [box-shadow:var(--inner),var(--shadow-s)]"
              >
                <Icon className="h-5 w-5 text-[var(--ink-2)]" />
                <span className="t-h4 text-[var(--ink)]">{guide.label}</span>
                <span className="t-body-s">{guide.body}</span>
                <span className="t-body-s mt-auto flex items-center gap-1.5 pt-2 font-semibold text-[var(--accent-text)]">
                  Open
                  <ArrowRight className="h-4 w-4" />
                </span>
              </a>
            );
          })}
        </div>
      </section>

      {/* Lizenz, ehrlich erklaert (Section 13 der AGPL) */}
      <section className="mb-12 rounded-surface border-l-2 border-[var(--accent-line)] bg-[var(--card)] p-6 pl-8 md:p-10 md:pl-12">
        <h2 className="t-h3 mb-3">One obligation, out of a two-page licence</h2>
        <p className="t-body mb-4 max-w-[74ch]">
          awRAG is licensed under AGPL-3.0-only. If you run it, modified or not, people who use your
          instance over a network must be able to get the corresponding source. For an unmodified
          copy that is the repository above.
        </p>
        <p className="t-body max-w-[74ch]">
          If someone else operates an instance for you, ask that operator for the source of their
          version. The obligation is theirs, and it is not a support promise from us. The name and
          the logo are not covered by the licence.
        </p>
        <div className="mt-6 flex flex-wrap gap-6">
          <a
            href={`${REPO}/blob/main/LICENSE`}
            target="_blank"
            rel="noopener noreferrer"
            className="t-body-s inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)] hover:underline"
          >
            Licence text
            <ArrowRight className="h-4 w-4" />
          </a>
          <a
            href={`${REPO}/blob/main/TRADEMARK.md`}
            target="_blank"
            rel="noopener noreferrer"
            className="t-body-s inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)] hover:underline"
          >
            Trademark policy
            <ArrowRight className="h-4 w-4" />
          </a>
          <Link
            href="/#pricing"
            className="t-body-s inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)] hover:underline"
          >
            Managed plans
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Abschluss: derselbe Betrieb, andere Zustaendigkeit */}
      <section className="mb-6 flex flex-wrap items-center gap-3 rounded-surface border border-[var(--edge)] bg-[var(--surface)] p-6 md:p-8">
        <Check className="h-5 w-5 flex-shrink-0 text-[var(--success)]" />
        <p className="t-body m-0 flex-1 text-[var(--ink-2)]">
          Same code, same retrieval, different responsibility. You keep the server, we keep ours.
        </p>
      </section>
    </MainLayout>
  );
}
