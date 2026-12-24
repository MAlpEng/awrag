import type { Metadata } from "next";
import { MainLayout } from "@/components/layout/MainLayout";
import { Card } from "@/components/ui/card";
import { Users, Linkedin } from "lucide-react";
import { JsonLd } from "@/components/seo/JsonLd";

export const metadata: Metadata = {
  title: "Contact | awRAG.io",
  description: "Get in touch with the awRAG.io team.",
};

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

const contactLd = {
  "@context": "https://schema.org",
  "@type": "ContactPage",
  name: "Connect With Founder",
  url: `${SITE_URL}/founder`,
  mainEntity: { "@id": ORG_ID },
};

export default function Page() {
  return (
    <MainLayout>
      <JsonLd data={contactLd} />
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="space-y-4 text-center">
          <div className="flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-pill border border-[var(--edge)] bg-[var(--tile)]">
              <Users className="h-8 w-8 text-[var(--ink-2)]" />
            </div>
          </div>
          <h1 className="t-h1">Connect with founder</h1>
          <p className="t-lead">Let us discuss how awRAG can help you</p>
        </div>

        <Card className="p-6 md:p-8">
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-pill border border-[var(--edge)] bg-[var(--tile)]">
              <Users className="h-7 w-7 text-[var(--ink-2)]" />
            </div>
            <div className="flex-1">
              <h3 className="t-h4">Muhammed Alp</h3>
              <p className="t-caption">Founder &amp; CEO</p>
            </div>
            <a
              href="https://www.linkedin.com/in/muhammed-alp/"
              target="_blank"
              rel="noopener noreferrer"
              className="t-body-s flex items-center gap-2 font-semibold text-[var(--accent-text)] hover:underline"
            >
              <Linkedin className="h-5 w-5" />
              Connect on LinkedIn
            </a>
          </div>
        </Card>

        <div className="text-center">
          <p className="t-caption">I would like to hear about your use case and how awRAG can help</p>
        </div>
      </div>
    </MainLayout>
  );
}
