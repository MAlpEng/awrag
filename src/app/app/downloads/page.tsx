"use client";

import * as React from "react";
import { Download, Calendar, HardDrive, ExternalLink, AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { PageShell } from "@/components/layout/PageShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { YouTubeEmbed } from "@/components/how-it-works/YouTubeEmbed";

interface DownloadItem {
  id: string;
  name: string;
  description: string;
  version: string;
  fileSize: string;
  fileName: string;
  lastUpdated: string;
  category: "extension" | "tool" | "plugin";
  storeUrl?: never;
  warning?: string;
}

interface StoreLinkItem {
  id: string;
  name: string;
  description: string;
  version: string;
  fileSize?: never;
  fileName?: never;
  lastUpdated: string;
  category: "extension" | "tool" | "plugin";
  storeUrl: string;
  warning?: string;
}

type DownloadEntry = DownloadItem | StoreLinkItem;

const CHROME_DOWNLOADS: DownloadEntry[] = [
  {
    id: "awrag-chrome-store",
    name: "Chrome Web Store",
    description: "Install the awRAG.io extension directly from the Chrome Web Store for automatic updates.",
    version: "5.8.0",
    lastUpdated: "Dec 5, 2026",
    category: "extension",
    storeUrl: "https://chromewebstore.google.com/detail/jgeklloljcfdjacnfnegddjkdmhiogoo?utm_source=item-share-cb"
  },
  {
    id: "awrag-chrome-ext-pro",
    name: "Manual Download (ZIP)",
    description: "Connect your awRAG.io documents to any AI platform with advanced features - query source selection, manual input, and more.",
    version: "5.9.0",
    fileSize: "179 KB",
    fileName: "awrag-extension-pro-chrome-v5.9.0.zip",
    lastUpdated: "Dec 20, 2026",
    category: "extension"
  }
];

const FIREFOX_DOWNLOADS: DownloadEntry[] = [
  {
    id: "awrag-firefox-amo",
      name: "Firefox Add-ons (AMO)",
      description: "Install the awRAG.io extension directly from the Mozilla Add-ons marketplace for automatic updates.",
      version: "5.7.0",
      lastUpdated: "Jul 15, 2026",
      category: "extension",
      storeUrl: "https://addons.mozilla.org/en-US/firefox/addon/awrag-io/",
      warning:
        "You may experience technical issues with this version of the extension for Mozilla Firefox.",
  },
  {
    id: "awrag-firefox-ext-pro",
    name: "Manual Download (ZIP)",
      description: "Manually install the awRAG.io extension in Firefox as a temporary add-on.",
    version: "5.9.0",
    fileSize: "179 KB",
    fileName: "awrag-extension-pro-firefox-v5.9.0.zip",
    lastUpdated: "Dec 20, 2026",
    category: "extension"
  }
];

export default function DownloadsPage() {
  const handleDownload = async (fileName: string) => {
    try {
      const response = await fetch('/api/extension/download', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ fileName }),
      });

      if (!response.ok) {
        throw new Error('Download failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Download failed:', error);
      alert('Download failed. Please try again.');
    }
  };

  const renderCard = (item: DownloadEntry) => {
    const isStoreLink = "storeUrl" in item && typeof item.storeUrl === "string";
    const storeUrl = isStoreLink ? item.storeUrl as string : "";
    const storeLabel = storeUrl.indexOf("addons.mozilla.org") !== -1
      ? "Open Firefox Add-ons"
      : "Open Chrome Web Store";
    return (
      <Card
        key={item.id}
        className="flex flex-col p-6 transition-[background-color,border-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]"
      >
        <div className="mb-4 flex items-start justify-between">
          <span className="inline-flex rounded-control bg-[var(--tile)] p-3 text-[var(--ink-2)]">
            {isStoreLink ? (
              <ExternalLink className="h-6 w-6" strokeWidth={1.8} />
            ) : (
              <Download className="h-6 w-6" strokeWidth={1.8} />
            )}
          </span>
          <Badge variant="secondary" className="h-6 rounded-pill px-2.5 capitalize">
            {item.category}
          </Badge>
        </div>

        <h3 className="mb-2 font-display t-h4 font-semibold leading-[26px] tracking-[-.008em] text-[var(--ink)]">
          {item.name}
        </h3>

        <p className="mb-4 t-small leading-[22px] text-[var(--ink-2)]">
          {item.description}
        </p>

        {item.warning && (
          <div
            role="note"
            className="mb-4 flex items-start gap-2 rounded-control border border-[var(--card-hair)] bg-[var(--warning-soft)] px-3 py-2 t-caption leading-[20px] text-[var(--warning-text)]"
          >
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warning)]" strokeWidth={1.8} />
            <span className="font-medium">{item.warning}</span>
          </div>
        )}

        <div className="mb-6 space-y-2">
          <div className="flex items-center font-mono t-mono leading-[20px] tabular-nums text-[var(--ink-3)]">
            <HardDrive className="mr-2 h-4 w-4 shrink-0" strokeWidth={1.8} />
            <span>Version {item.version}</span>
            {!isStoreLink && (
              <>
                <span className="mx-2">{'\u2022'}</span>
                <span>{item.fileSize}</span>
              </>
            )}
          </div>
          <div className="flex items-center t-caption leading-[20px] text-[var(--ink-3)]">
            <Calendar className="mr-2 h-4 w-4 shrink-0" strokeWidth={1.8} />
            <span>Updated {item.lastUpdated}</span>
          </div>
        </div>

        <div className="mt-auto">
          {isStoreLink ? (
            <Button variant="secondary" className="w-full" asChild>
              <a href={storeUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-4 w-4" strokeWidth={1.8} />
                {storeLabel}
              </a>
            </Button>
          ) : (
            <Button onClick={() => handleDownload(item.fileName)} className="w-full">
              <Download className="h-4 w-4" strokeWidth={1.8} />
              Download ZIP
            </Button>
          )}
        </div>
      </Card>
    );
  };

  const renderComingSoon = () => (
    <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 rounded-surface border border-dashed border-[var(--edge-2)] bg-[var(--row)] p-8 text-center">
      <p className="t-body-s leading-[24px] font-medium text-[var(--ink-2)]">
        Safari is not supported yet
      </p>
      <p className="t-caption leading-[20px] text-[var(--ink-3)]">
        Use the Chrome or Firefox build in the meantime.
      </p>
    </div>
  );

  const renderAfterInstallGuide = () => (
    <div className="space-y-2 rounded-surface border border-[var(--card-hair)] bg-[var(--tile)] p-4 t-small leading-[22px] text-[var(--ink-2)]">
      <p className="font-medium text-[var(--ink)]">After installation, connect your awRAG.io account</p>
      <ol className="list-decimal list-inside space-y-1 pl-1">
        <li>
          Open the awRAG.io app at{" "}
          <a
            href="https://awrag.io/app"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--accent-text)] underline-offset-4 hover:underline"
          >
            awrag.io/app
          </a>{" "}
          and sign in (or create a free account).
        </li>
        <li>
          In the sidebar navigation, open <span className="font-medium text-[var(--ink)]">Account</span> and create a new API key.
        </li>
        <li>
          Copy the generated API key to your clipboard.
        </li>
        <li>
          Click the awRAG.io extension icon in your browser toolbar; the connection popup appears.
        </li>
        <li>
          Paste the API key into the input field and click <span className="font-medium text-[var(--ink)]">Connect</span>.
        </li>
        <li>
          Once connected, two floating buttons appear in the lower-right corner of supported AI platforms for quick access: the bottom button opens search, the upper button toggles the side panel. The keyboard shortcut <code className="rounded-tick bg-[var(--row)] px-1.5 py-0.5 font-mono t-caption">Ctrl+Shift+L</code> (<code className="rounded-tick bg-[var(--row)] px-1.5 py-0.5 font-mono t-caption">Cmd+Shift+L</code> on Mac) also opens the side panel anywhere.
        </li>
      </ol>
      <p className="border-t border-[var(--card-hair)] pt-2 t-caption leading-[20px] text-[var(--ink-3)]">
        Prefer a walkthrough?{" "}
        <a
          href="#how-to-install"
          className="font-medium text-[var(--accent-text)] underline-offset-4 hover:underline"
        >
          Watch the install and usage video at the bottom of this page
        </a>
        .
      </p>
    </div>
  );

  return (
    <PageShell
      title="Downloads"
      description="Install the awRAG.io browser extension from the official marketplaces (free) or download the latest beta ZIP manually."
    >
        <div className="rounded-control border border-[var(--card-hair)] bg-[var(--tile)] p-3 t-caption leading-[20px] text-[var(--ink-2)]">
          Tip: Install from the official browser extension pages for automatic updates. For the latest beta build, use the manual ZIP download below and follow the After-install steps in each section, or{" "}
          <a href="#how-to-install" className="font-medium text-[var(--accent-text)] underline-offset-4 hover:underline">
            watch the install video at the bottom of this page
          </a>
          .
        </div>

      <section className="space-y-4">
        <h2 className="t-h4 font-semibold leading-[26px] tracking-[-.008em] text-[var(--ink)]">Chromium-Based Browsers (Chrome / Brave / Opera / Comet)</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CHROME_DOWNLOADS.map(renderCard)}
        </div>
        <div className="space-y-3">
          <div className="space-y-2 rounded-surface border border-[var(--card-hair)] bg-[var(--tile)] p-4 t-small leading-[22px] text-[var(--ink-2)]">
            <p className="font-medium text-[var(--ink)]">Manual installation (all Chromium-based browsers)</p>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>Download and unzip the ZIP file above.</li>
              <li>Open <code className="rounded-tick bg-[var(--row)] px-1.5 py-0.5 font-mono t-caption">chrome://extensions</code> (or <code className="rounded-tick bg-[var(--row)] px-1.5 py-0.5 font-mono t-caption">brave://extensions</code>, <code className="rounded-tick bg-[var(--row)] px-1.5 py-0.5 font-mono t-caption">opera://extensions</code>) in your browser.</li>
              <li>Enable <span className="font-medium text-[var(--ink)]">Developer mode</span> (top-right toggle).</li>
              <li>Click <span className="font-medium text-[var(--ink)]">Load unpacked</span> and select the unzipped folder.</li>
              <li>The awRAG.io extension icon appears in your toolbar; pin it for quick access.</li>
            </ol>
            <p className="border-t border-[var(--card-hair)] pt-2 t-caption leading-[20px] text-[var(--ink-3)]">
              Note: All Chromium-based browsers (Chrome, Brave, Opera, Comet) share the Chrome Web Store and use the same extension ZIP. Manually installed extensions do not auto-update. Re-download the ZIP here for future versions, or switch to the Chrome Web Store install for automatic updates.
            </p>
          </div>
          {renderAfterInstallGuide()}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="t-h4 font-semibold leading-[26px] tracking-[-.008em] text-[var(--ink)]">Firefox Browser</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FIREFOX_DOWNLOADS.map(renderCard)}
        </div>
        <div className="space-y-3">
          <div className="space-y-2 rounded-surface border border-[var(--card-hair)] bg-[var(--tile)] p-4 t-small leading-[22px] text-[var(--ink-2)]">
            <p className="font-medium text-[var(--ink)]">Manual installation (Firefox)</p>
            <ol className="list-decimal list-inside space-y-1 pl-1">
              <li>Download and unzip the ZIP file above.</li>
              <li>Open <code className="rounded-tick bg-[var(--row)] px-1.5 py-0.5 font-mono t-caption">about:debugging#/runtime/this-firefox</code> in a new Firefox tab.</li>
              <li>Click <span className="font-medium text-[var(--ink)]">Load Temporary Add-on…</span>.</li>
              <li>Select any file inside the unzipped folder (e.g. <code className="rounded-tick bg-[var(--row)] px-1.5 py-0.5 font-mono t-caption">manifest.json</code>).</li>
              <li>The awRAG.io extension loads temporarily; it remains installed until Firefox restarts.</li>
            </ol>
            <p className="border-t border-[var(--card-hair)] pt-2 t-caption leading-[20px] text-[var(--ink-3)]">
              Note: Temporary add-ons are removed when Firefox closes and do not auto-update. For a permanent install with auto-updates, use the Firefox Add-ons (AMO) install above. For signed-permanent installs, the AMO version is required; Firefox refuses to permanently install unsigned ZIPs by default.
            </p>
          </div>
          {renderAfterInstallGuide()}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="t-h4 font-semibold leading-[26px] tracking-[-.008em] text-[var(--ink)]">Safari Browser</h2>
        {renderComingSoon()}
      </section>

      <section id="how-to-install" className="space-y-4 scroll-mt-20">
        <h2 className="t-h4 font-semibold leading-[26px] tracking-[-.008em] text-[var(--ink)]">
          How to Install and Use the Browser Extension
        </h2>
        <div className="max-w-3xl">
          <YouTubeEmbed
            videoId="agsTnigowcw"
            title="awRAG.io Browser Extension - Installation and Usage Tutorial"
          />
        </div>
      </section>
    </PageShell>
  );
}
