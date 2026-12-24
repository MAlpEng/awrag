import { Lock, Search, FileText, Check, X, Shield, Globe, Code2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Section, SectionHead } from "@/components/homepage/Section";

interface ComparisonRow {
  label: string;
  icon: typeof Lock;
  theirs: React.ReactNode;
  ours: React.ReactNode;
}

const comparisonRows: ComparisonRow[] = [
  {
    label: "Finding what you need",
    icon: Search,
    theirs: (
      <>
        A haystack you dig through yourself, keyword-only, no understanding of content
      </>
    ),
    ours: (
      <>
        AI finds the needle and hands it to you, semantic search that understands what you mean
      </>
    ),
  },
  {
    label: "What you get back",
    icon: FileText,
    theirs: (
      <>
        A file you have to open and read yourself
      </>
    ),
    ours: (
      <>
        A direct, cited answer generated from your documents
      </>
    ),
  },
  {
    label: "Where you can access it",
    icon: Globe,
    theirs: (
      <>
        Locked inside their ecosystem
      </>
    ),
    ours: (
      <>
        Gmail, Slack, Docs, any website, any AI tool
      </>
    ),
  },
  {
    label: "What happens to your files",
    icon: Lock,
    theirs: (
      <>
        Scanned for ads, AI training, and subject to US government requests
      </>
    ),
    ours: (
      <>
        Stored encrypted. Never scanned, sold, or shared
      </>
    ),
  },
  {
    label: "Jurisdiction",
    icon: Shield,
    theirs: (
      <>
        Subject to US law. Government can access your data without court order
      </>
    ),
    ours: (
      <>
        EU-hosted in Finland. GDPR protection, no US court orders, no backdoors
      </>
    ),
  },
  {
    label: "Who can run it",
    icon: Code2,
    theirs: (
      <>
        Closed source. You rent the software and stay
      </>
    ),
    ours: (
      <>
        AGPL-3.0 on GitHub. Self-host it, or let us run it for you
      </>
    ),
  },
];

export function ComparisonTable() {
  return (
    <Section id="knowledge-storage" tight>
        <div className="cmp-split">
          <div className="cmp-copy">
          <SectionHead
            title="Storing meaning, not just files"
            eyebrow={
              <Badge variant="secondary">
                <Shield className="mr-2 inline h-4 w-4" />
                A Different Cloud Storage
              </Badge>
            }
            lede="Google Drive & Co. just store files. awRAG.io understands them, all without the data exploitation of Big Tech."
          />
          </div>

          <div className="cmp-body">
        {/* Desktop table: --card, th --edge, td --card-hair */}
        <div className="hidden overflow-hidden rounded-surface border border-[var(--card-edge)] bg-[var(--card)] [box-shadow:var(--inner),var(--shadow-s)] md:block">
          {/* Kopfzeile */}
          <div className="cmp-headrow cmp-grid grid border-b border-[var(--edge)]">
            <div className="cmp-cell-tight flex items-end">
              <span className="cmp-label">Feature</span>
            </div>
            <div className="cmp-cell-tight flex items-end border-l border-[var(--edge)]">
              <span className="cmp-label">Google Drive, iCloud, OneDrive</span>
            </div>
            <div className="cmp-col-ours cmp-cell-tight flex items-end border-l border-[var(--edge)]">
              <span className="cmp-brand">awRAG.io</span>
            </div>
          </div>

          {/* Zeilen */}
          {comparisonRows.map((row, i) => {
            const Icon = row.icon;
            return (
              <div
                key={row.label}
                className={`cmp-grid grid ${i < comparisonRows.length - 1 ? "border-b border-[var(--card-hair)]" : ""}`}
              >
                <div className="cmp-cell flex items-start gap-3">
                  <Icon className="mt-[3px] h-4 w-4 flex-shrink-0 text-[var(--ink-2)]" />
                  <span className="cmp-rowlabel">{row.label}</span>
                </div>
                <div className="cmp-cell flex items-start border-l border-[var(--card-hair)]">
                  <span className="cmp-theirs">{row.theirs}</span>
                </div>
                <div className="cmp-col-ours cmp-cell flex items-start border-l border-[var(--card-hair)]">
                  <span className="cmp-ours">{row.ours}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Mobile: gestapelte Karten, 16 px Abstand */}
        <div className="space-y-4 md:hidden">
          {comparisonRows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.label}
                className="space-y-3 rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-6 [box-shadow:var(--inner),var(--shadow-s)]"
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-5 w-5 text-[var(--ink-2)]" />
                  <span className="cmp-rowlabel">{row.label}</span>
                </div>

                <div className="flex items-start gap-3 pl-8">
                  <X className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--danger)]" />
                  <span className="cmp-theirs">{row.theirs}</span>
                </div>

                <div className="flex items-start gap-3 pl-8">
                  <Check className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--success)]" />
                  <span className="cmp-ours">{row.ours}</span>
                </div>
              </div>
            );
          })}
          </div>
        </div>
        </div>
    </Section>
  );
}
