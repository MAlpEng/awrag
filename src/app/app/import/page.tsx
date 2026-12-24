"use client";

import * as React from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookOpen, FileArchive, ArrowRight } from "lucide-react";

export default function ImportPage() {
  return (
    <PageShell
      title="Import literature"
      description="Choose your import method to get started with your research library"
    >
      {/* Import Options - Hero & Secondary Layout */}
      <div className="flex flex-col items-center space-y-8">
        {/* Zotero Hero Card */}
        <div className="relative w-full max-w-2xl">
          <Badge variant="ragbox" className="absolute -top-2 right-4 z-10 t-small">
            Recommended
          </Badge>
          <Card className="border-2 border-[var(--accent-line)] transition-[border-color,background-color,box-shadow] [transition-duration:var(--dur-2)] [box-shadow:var(--inner),var(--shadow-l)] hover:bg-[var(--card-hover)]">
            <CardHeader className="pb-6">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-surface bg-[var(--tile-hi)] text-[var(--ink-2)]">
                <BookOpen className="h-7 w-7" strokeWidth={1.8} />
              </div>
              <CardTitle className="t-h4 font-semibold">Import from Zotero</CardTitle>
              <CardDescription className="mt-2 t-small">
                The easiest way to import your research library. Connect your Zotero account and sync all your papers instantly with one click.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <Link href="/app/import/zotero">
                <Button className="group w-full" size="lg">
                  Import from Zotero
                  <ArrowRight className="ml-2 h-4 w-4 opacity-80 transition-opacity group-hover:opacity-100" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Literature/File Secondary Card */}
        <div className="w-full max-w-2xl">
          <Card className="border border-[var(--card-edge)] transition-[border-color,background-color] [transition-duration:var(--dur-2)] hover:border-[var(--edge-2)] hover:bg-[var(--card-hover)]">
            <CardHeader className="pb-4">
              <div className="mb-3 flex items-start gap-3">
                <div className="mt-1 flex h-10 w-10 items-center justify-center rounded-control bg-[var(--tile)] text-[var(--ink-2)]">
                  <FileArchive className="h-5 w-5" strokeWidth={1.8} />
                </div>
                <div className="flex-1">
                  <CardTitle className="t-body font-medium">Import from Mendeley, Citavi, EndNote, etc</CardTitle>
                  <CardDescription className="mt-1.5 t-small">
                    Upload a ZIP file exported from your reference management software
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              <Link href="/app/import/literature">
                <Button variant="outline" className="w-full group" size="default">
                  Import from File
                  <ArrowRight className="ml-2 h-4 w-4 opacity-80 transition-opacity group-hover:opacity-100" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Help Text */}
      <div className="text-center t-small text-[var(--ink-3)]">
        <p>
          Need help? Check our{" "}
          <a href="#" className="text-[var(--accent-text)] underline-offset-2 hover:underline">
            documentation
          </a>{" "}
          or{" "}
          <a href="#" className="text-[var(--accent-text)] underline-offset-2 hover:underline">
            contact support
          </a>
        </p>
      </div>
    </PageShell>
  );
}
