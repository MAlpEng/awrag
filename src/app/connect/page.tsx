import type { Metadata } from "next";
import { MainLayout } from "@/components/layout/MainLayout";
import { ConnectClientsContent } from "@/components/content/ConnectClientsContent";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Connect your agent | awRAG.io",
  description:
    "Point Claude Code, Cursor, n8n or any MCP-capable client at the awRAG endpoint: one URL, one API key, your own documents.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

/* Vorher trug diese Route ein ContactPage-Objekt (Seite „Connect with founder").
   Die Route ist jetzt der Agenten-Anschluss, also TechArticle. */
const connectLd = {
  "@context": "https://schema.org",
  "@type": "TechArticle",
  headline: "Connect your agent",
  url: `${SITE_URL}/connect`,
  about: { "@id": ORG_ID },
  publisher: { "@id": ORG_ID },
};

export default function Page() {
  return (
    <MainLayout>
      <JsonLd data={connectLd} />
      <ConnectClientsContent />
    </MainLayout>
  );
}
