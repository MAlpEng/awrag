import type { Metadata } from "next";
import { MainLayout } from "@/components/layout/MainLayout";
import { TechnologyContent } from "@/components/content/TechnologyContent";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Technology | awRAG.io",
  description: "How awRAG.io works: vector embeddings, hybrid search, EU-only infrastructure.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const techLd = {
  "@context": "https://schema.org",
  "@type": "TechArticle",
  headline: "How It Works",
  url: `${SITE_URL}/technology`,
  about: { "@id": ORG_ID },
  publisher: { "@id": ORG_ID },
};

export default function Page() {
  return (
    <MainLayout>
      <JsonLd data={techLd} />
      <TechnologyContent variant="dedicated" />
    </MainLayout>
  );
}
