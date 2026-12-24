"use client";

import * as React from "react";
import { useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface SidebarItem {
  id: string;
  label: string;
  href: string;
  children?: SidebarItem[];
}

const SIDEBAR_SECTIONS: SidebarItem[] = [
  { id: "introduction", label: "Introduction", href: "/docs" },
  {
    id: "authentication",
    label: "Authentication Methods",
    href: "/docs/authentication",
    children: [
      { id: "api-key", label: "API Keys (Developer)", href: "/docs/api-key" },
      { id: "oauth", label: "OAuth 2.0 (Application)", href: "/docs/oauth" },
    ],
  },
  {
    id: "api",
    label: "API Reference",
    href: "/docs/api",
    children: [
      { id: "search", label: "Search Documents", href: "/docs/search" },
      { id: "list-projects", label: "List Projects", href: "/docs/list-projects" },
      { id: "upload", label: "Upload Document", href: "/docs/upload" },
      { id: "health", label: "Health Check", href: "/docs/health" },
    ],
  },
  {
    id: "integrations",
    label: "Integration Methods",
    href: "/docs/integrations",
    children: [
      { id: "direct-api", label: "Direct API Integration", href: "/docs/direct-api" },
      { id: "automation", label: "Automation Platforms", href: "/docs/automation" },
      { id: "chrome-extension", label: "Chrome Extension (Universal)", href: "/docs/chrome-extension" },
      {
        id: "mcp-protocol",
        label: "MCP Protocol",
        href: "/docs/mcp-protocol",
        children: [
          { id: "mcp-overview", label: "What is MCP?", href: "/docs/mcp-overview" },
          { id: "mcp-server-setup", label: "awRAG MCP Server", href: "/docs/mcp-server-setup" },
          { id: "mcp-commands", label: "MCP Commands", href: "/docs/mcp-commands" },
          { id: "mcp-technical", label: "Technical Implementation", href: "/docs/mcp-technical" },
        ]
      },
      {
        id: "ai-platforms",
        label: "AI Platform Integrations",
        href: "/docs/ai-platforms",
        children: [
          { id: "claude-ai", label: "Claude.ai", href: "/docs/claude-ai" },
          { id: "chatgpt", label: "ChatGPT", href: "/docs/chatgpt" },
          { id: "gemini", label: "Gemini", href: "/docs/gemini" },
          { id: "perplexity", label: "Perplexity", href: "/docs/perplexity" },
          { id: "laiers", label: "Laiers.ai (Native)", href: "/docs/laiers" },
        ]
      },
    ],
  },
  { id: "errors", label: "Error Handling", href: "/docs/errors" },
  { id: "security", label: "Security & Best Practices", href: "/docs/security" },
  { id: "faq", label: "FAQ", href: "/docs/faq" },
];

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({ isOpen = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState("");
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    authentication: true,
    api: true,
    integrations: true,
    'mcp-protocol': true,
    'ai-platforms': true,
  });

  const toggleSection = (sectionId: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const filteredSections = searchQuery
    ? SIDEBAR_SECTIONS.filter((section) =>
        section.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
        section.children?.some((child) =>
          child.label.toLowerCase().includes(searchQuery.toLowerCase())
        )
      )
    : SIDEBAR_SECTIONS;

  return (
    <aside
      className={cn(
        "overflow-y-auto border-r border-[var(--card-hair)] bg-[var(--panel-solid)] [backdrop-filter:var(--blur-s)]",
        "xl:w-[260px] xl:sticky xl:top-0 xl:h-screen xl:shrink-0",
        "fixed inset-y-0 left-0 z-40 w-[280px] transition-transform [transition-duration:var(--dur-3)]",
        isOpen ? "translate-x-0" : "-translate-x-full xl:translate-x-0"
      )}
    >
      <div className="p-4">
        <div className="mb-6 flex items-center justify-between xl:block">
          <h2 className="t-small font-semibold text-[var(--ink)] xl:hidden">Documentation</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="xl:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-3)]" />
          <Input
            type="search"
            placeholder="Search docs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <nav className="flex flex-col gap-1">
          {filteredSections.map((section) => (
            <SidebarSection
              key={section.id}
              section={section}
              activeHref={pathname}
              isOpen={openSections[section.id]}
              onToggle={() => toggleSection(section.id)}
              openSections={openSections}
              toggleSection={toggleSection}
            />
          ))}
        </nav>
      </div>
    </aside>
  );
}

interface SidebarSectionProps {
  section: SidebarItem;
  activeHref: string;
  isOpen?: boolean;
  onToggle: () => void;
  openSections: Record<string, boolean>;
  toggleSection: (sectionId: string) => void;
}

function SidebarSection({
  section,
  activeHref,
  isOpen,
  onToggle,
  openSections,
  toggleSection,
}: SidebarSectionProps) {
  const isActive = activeHref === section.href;
  const hasChildren = section.children && section.children.length > 0;

  const SectionContent = hasChildren ? (
    <div
      className={cn(
        "t-body-s flex min-h-11 w-full items-center justify-between rounded-control pl-3 transition-colors [transition-duration:var(--dur-1)]",
        isActive
          ? "bg-[var(--tile-hi)] font-semibold text-[var(--accent-text)] [box-shadow:inset_2px_0_0_var(--accent-text)]"
          : "text-[var(--ink-2)] hover:bg-[var(--row)] hover:text-[var(--ink)]"
      )}
    >
      <Link
        href={section.href}
        className="flex-1 py-2.5"
      >
        {section.label}
      </Link>
      <button
        onClick={onToggle}
        className="rounded-tick p-1.5 hover:bg-[var(--tile)]"
        aria-label={isOpen ? "Collapse section" : "Expand section"}
      >
        <ChevronDown
          className={cn(
            "h-4 w-4 transition-transform [transition-duration:var(--dur-1)]",
            isOpen && "rotate-180"
          )}
        />
      </button>
    </div>
  ) : (
    <Link
      href={section.href}
      className={cn(
        "t-body-s flex min-h-11 w-full items-center justify-between rounded-control px-3 transition-colors [transition-duration:var(--dur-1)]",
        isActive
          ? "bg-[var(--tile-hi)] font-semibold text-[var(--accent-text)] [box-shadow:inset_2px_0_0_var(--accent-text)]"
          : "text-[var(--ink-2)] hover:bg-[var(--row)] hover:text-[var(--ink)]"
      )}
    >
      <span>{section.label}</span>
    </Link>
  );

  return (
    <div>
      {SectionContent}

      {hasChildren && isOpen && (
        <div className="ml-4 mt-1 space-y-1">
          {section.children!.map((child) => {
            const hasGrandChildren = child.children && child.children.length > 0;
            const isChildOpen = openSections[child.id];

            return (
              <div key={child.id}>
                {hasGrandChildren ? (
                  <div
                    className={cn(
                      "t-small flex min-h-10 w-full items-center justify-between rounded-tick pl-3 transition-colors [transition-duration:var(--dur-1)]",
                      activeHref === child.href
                        ? "bg-[var(--tile-hi)] font-semibold text-[var(--accent-text)] [box-shadow:inset_2px_0_0_var(--accent-text)]"
                        : "text-[var(--ink-2)] hover:bg-[var(--row)] hover:text-[var(--ink)]"
                    )}
                  >
                    <Link
                      href={child.href}
                      className="flex-1 py-2"
                    >
                      {child.label}
                    </Link>
                    <button
                      onClick={() => toggleSection(child.id)}
                      className="rounded-tick p-1.5 hover:bg-[var(--tile)]"
                      aria-label={isChildOpen ? "Collapse section" : "Expand section"}
                    >
                      <ChevronDown
                        className={cn(
                          "h-3 w-3 transition-transform [transition-duration:var(--dur-1)]",
                          isChildOpen && "rotate-180"
                        )}
                      />
                    </button>
                  </div>
                ) : (
                  <Link
                    href={child.href}
                    className={cn(
                      "t-small flex min-h-10 w-full items-center rounded-tick px-3 transition-colors [transition-duration:var(--dur-1)]",
                      activeHref === child.href
                        ? "bg-[var(--tile-hi)] font-semibold text-[var(--accent-text)] [box-shadow:inset_2px_0_0_var(--accent-text)]"
                        : "text-[var(--ink-2)] hover:bg-[var(--row)] hover:text-[var(--ink)]"
                    )}
                  >
                    {child.label}
                  </Link>
                )}

                {hasGrandChildren && isChildOpen && (
                  <div className="ml-4 mt-1 flex flex-col gap-1">
                    {child.children!.map((grandChild) => (
                      <Link
                        key={grandChild.id}
                        href={grandChild.href}
                        className={cn(
                          "t-small flex min-h-9 w-full items-center rounded-tick px-3 transition-colors [transition-duration:var(--dur-1)]",
                          activeHref === grandChild.href
                            ? "bg-[var(--tile-hi)] font-semibold text-[var(--accent-text)] [box-shadow:inset_2px_0_0_var(--accent-text)]"
                            : "text-[var(--ink-2)] hover:bg-[var(--row)] hover:text-[var(--ink)]"
                        )}
                      >
                        {grandChild.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
