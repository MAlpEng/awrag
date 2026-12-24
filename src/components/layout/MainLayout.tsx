"use client";

import * as React from "react";
import { Header } from "./Header";
import { Footer } from "@/components/legal/Footer";
import { cn } from "@/lib/utils";

interface MainLayoutProps {
  children: React.ReactNode;
  className?: string;
}

export function MainLayout({ children, className }: MainLayoutProps) {

  return (
    <div className="min-h-screen flex flex-col text-[var(--ink)]">
      <Header />

      {/* Main Content - Centered Layout */}
      <main className={cn(
        "pt-16 flex-1",
        className
      )}>
        <div className="container mx-auto p-6">
          {children}
        </div>
      </main>

      <Footer />
    </div>
  );
}