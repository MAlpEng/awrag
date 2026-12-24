"use client";

import * as React from "react";
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { MobileNavButton } from "./MobileNavButton";

interface DocsLayoutProps {
  sidebar: React.ReactNode;
  content: React.ReactNode;
  toc: React.ReactNode;
}

export function DocsLayout({ sidebar, content, toc }: DocsLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const pathname = usePathname();

  const toggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const closeSidebar = () => setIsSidebarOpen(false);

  // Close sidebar on navigation for consistent behavior across all navigation levels
  useEffect(() => {
    closeSidebar();
  }, [pathname]);

  return (
    <div className="relative flex">
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[var(--overlay)] xl:hidden"
          onClick={closeSidebar}
          aria-label="Close navigation menu"
        />
      )}

      {React.cloneElement(sidebar as React.ReactElement, {
        isOpen: isSidebarOpen,
        onClose: closeSidebar,
      })}

      <main className="min-w-0 flex-1">
        <div className={`sticky top-16 z-40 mb-2 flex justify-center px-4 pt-2 transition-opacity [transition-duration:var(--dur-2)] md:px-6 lg:px-8 xl:hidden ${isSidebarOpen ? 'pointer-events-none opacity-0' : ''}`}>
          <MobileNavButton onClick={toggleSidebar} />
        </div>
        <div id="docs-content" className="max-w-4xl px-4 py-8 md:px-6 md:py-10 lg:px-8 lg:py-12">
          {content}
        </div>
      </main>

      {toc}
    </div>
  );
}
