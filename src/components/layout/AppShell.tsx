"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Menu } from "lucide-react";
import { AppSidebar } from "./AppSidebar";
import { StatsBar } from "./StatsBar";
import { ThemeToggle } from "./ThemeToggle";

export const NAV_WIDTH = "w-64";

interface AppShellProps {
  children: React.ReactNode;
}

function BrandMark() {
  return (
    <Link
      href="/app/library"
      className="flex items-center gap-2 px-4 h-14 shrink-0 border-b border-[var(--edge)]"
      aria-label="awRAG.io | back to library"
    >
      <Image
        src="/media/RAGBox_Logo_v3.svg"
        alt=""
        width={30}
        height={30}
        priority
      />
      <span className="font-brand t-body-s font-bold tracking-[0.14em] text-[var(--ink)]">
        awRAG.io
      </span>
      <span className="ml-auto t-label font-bold uppercase tracking-[0.09em] text-[var(--ink-3)]">
        app
      </span>
    </Link>
  );
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <div className="min-h-screen text-[var(--ink)]">
      <a
        href="#app-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:border focus:border-[var(--edge-2)] focus:bg-[var(--drawer-solid)] focus:px-3 focus:py-2 focus:t-body-s focus:text-[var(--ink)] focus:[box-shadow:var(--shadow-s)]"
      >
        Skip to content
      </a>

      {/* Static sidebar — desktop only: Chrome, also Milchglas */}
      <aside
        className={cn(
          "hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 md:border-r md:border-[var(--edge)] md:bg-[var(--glass-2)] md:[backdrop-filter:var(--blur-l)]",
          NAV_WIDTH
        )}
      >
        <BrandMark />
        <div className="flex-1 overflow-y-auto">
          <AppSidebar />
        </div>
      </aside>

      {/* Mobile drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <button
            aria-label="Open navigation"
            className="md:hidden fixed top-3 left-3 z-40 inline-flex h-10 w-10 items-center justify-center rounded-control border border-[var(--edge)] bg-[var(--glass-2)] text-[var(--ink-2)] [backdrop-filter:var(--blur-s)] transition-colors hover:bg-[var(--glass-3)] hover:text-[var(--ink)]"
          >
            <Menu className="h-5 w-5" />
          </button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 p-0 bg-[var(--drawer-solid)]">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-full flex-col">
            <BrandMark />
            <div className="flex-1 overflow-y-auto">
              <AppSidebar />
            </div>
            {/* Theme-Umschalter auch hier: auf Mobil liegt die Topbar hinter
                dem Hamburger-Offset, der Fuss ist immer erreichbar. */}
            <div className="flex items-center justify-end border-t border-[var(--edge)] px-3 py-2">
              <ThemeToggle />
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Main column */}
      <div className={cn("md:pl-64 min-h-screen flex flex-col")}>
        {/* Slim topbar — Höhe aus --head-h (56 / 64), Chrome = Milchglas */}
        <header className="sticky top-0 z-30 flex h-[var(--head-h)] items-center gap-4 border-b border-[var(--edge)] bg-[var(--chrome)] px-4 pl-14 [backdrop-filter:var(--blur-l)] md:pl-[var(--gutter-app)]">
          <StatsBar />
          <div className="ml-auto shrink-0">
            <ThemeToggle />
          </div>
        </header>
        <main
          id="app-main"
          className="mx-auto w-full max-w-[var(--w-app)] flex-1 px-[var(--gutter-app)] pb-10 pt-6 md:pt-8"
          tabIndex={-1}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
