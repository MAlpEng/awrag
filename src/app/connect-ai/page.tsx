import type { Metadata } from "next";
import { MainLayout } from "@/components/layout/MainLayout";
import { ConnectAIContent } from "@/components/content/ConnectAIContent";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Connect Your AI | awRAG.io",
  description: "Connect awRAG.io to ChatGPT, Claude, Gemini, or Perplexity via REST API, OAuth, or MCP.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const connectAiLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "awRAG Browser Extension",
  applicationCategory: "BrowserExtension",
  url: `${SITE_URL}/connect-ai`,
  publisher: { "@id": ORG_ID },
  supportsApplication: ["ChatGPT", "Claude", "Gemini", "Perplexity"],
};

export default function Page() {
  return (
    <MainLayout>
      <JsonLd data={connectAiLd} />
      <ConnectAIContent variant="dedicated" />
    </MainLayout>
  );
}
