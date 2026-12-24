import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Section, SectionHead } from "@/components/homepage/Section";
import { Mail, MessageSquare, FileText, Search, Globe, ArrowRight, Sparkles } from "lucide-react";

const useCases = [
  {
    icon: Mail,
    title: "Compose smarter in Gmail",
    description: "Draft emails backed by your research. Pull citations, facts, and talking points directly into your inbox.",
  },
  {
    icon: MessageSquare,
    title: "Reply faster in Slack",
    description: "Answer team questions with your institutional knowledge. No tab-switching, no re-typing.",
  },
  {
    icon: FileText,
    title: "Write better docs",
    description: "Build reports, proposals, and documentation powered by your document library, right inside Google Docs.",
  },
  {
    icon: Search,
    title: "Research with any AI",
    description: "ChatGPT, Claude, Gemini, your knowledge travels with you. Zero vendor lock-in.",
  },
  {
    icon: Globe,
    title: "Any website, any task",
    description: "LinkedIn posts, Jira tickets, Notion pages, GitHub PRs. If it is in your browser, awRAG is there.",
  },
];

export function UseCasesSection() {
  return (
    <Section id="use-cases" tight>
        <SectionHead
          title="Your documents, on every website you use"
          eyebrow={
            <Badge variant="secondary">
              <Sparkles className="mr-2 inline h-4 w-4" />
              Accessible from everywhere
            </Badge>
          }
          lede="Upload once, query from Gmail, Slack, Docs, or any AI tool. Your files stay in your vault, never exposed to third parties."
        />

        <div className="mb-12 grid grid-cols-1 gap-[var(--grid-gap)] sm:grid-cols-2 lg:grid-cols-3">
          {useCases.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.title}
                className="flex h-full flex-col gap-3 p-6 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--tile)]">
                  <Icon className="h-5 w-5 text-[var(--ink-2)]" />
                </div>
                <h3 className="t-h4">{item.title}</h3>
                <p className="t-body-s">{item.description}</p>
              </Card>
            );
          })}
        </div>

        <div className="text-center">
          <Link href="/signup">
            <Button size="lg">
              Create Account
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <p className="t-caption mt-4">Free with your awRAG account, Chrome and Firefox</p>
        </div>
    </Section>
  );
}
