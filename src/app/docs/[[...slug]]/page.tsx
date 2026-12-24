import * as React from "react";
import { notFound } from "next/navigation";
import { MainLayout } from "@/components/layout/MainLayout";
import { DocsLayout } from "@/components/docs/DocsLayout";
import { Sidebar } from "@/components/docs/Sidebar";
import { TableOfContents } from "@/components/docs/TableOfContents";
import { PageNav } from "@/components/docs/PageNav";
import { docsPages } from "@/components/docs/content/docsContentData";

interface DocsPageParams {
  params: Promise<{ slug?: string[] }>;
}

export function generateStaticParams() {
  return Object.keys(docsPages).map((pageId) => ({
    slug: pageId.split("/"),
  }));
}

export default async function DocsPage({ params }: DocsPageParams) {
  const { slug } = await params;
  const pageId = slug && slug.length > 0 ? slug.join("/") : "introduction";

  const currentPage = docsPages[pageId];

  if (!currentPage) {
    notFound();
  }

  return (
    <MainLayout>
      <DocsLayout
        sidebar={<Sidebar />}
        toc={<TableOfContents />}
        content={
          <div className="max-w-[68ch] [hyphens:auto] [overflow-wrap:anywhere]">
            {currentPage.parentSection && (
              <div className="mb-8 border-b border-[var(--card-hair)] pb-6">
                <h2 className="t-h2">{currentPage.parentSection}</h2>
              </div>
            )}

            {currentPage.content}

            <PageNav prev={currentPage.prev} next={currentPage.next} />
          </div>
        }
      />
    </MainLayout>
  );
}
