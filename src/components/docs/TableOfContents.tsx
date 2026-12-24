"use client";

import * as React from "react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface Heading {
  id: string;
  text: string;
  level: number;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "") // Remove special chars
    .replace(/\s+/g, "-") // Replace spaces with hyphens
    .replace(/-+/g, "-"); // Replace multiple hyphens with single hyphen
}

export function TableOfContents() {
  const [activeId, setActiveId] = useState("");
  const [headings, setHeadings] = useState<Heading[]>([]);

  useEffect(() => {
    const docsContent = document.querySelector("#docs-content");
    const headingElements = docsContent?.querySelectorAll("h3, h4") || [];

    const headingsList = Array.from(headingElements).map((el) => {
      const text = el.textContent || "";
      let id = el.id;

      // Auto-generate ID if heading doesn't have one
      if (!id) {
        id = slugify(text);
        el.id = id;
      }

      return {
        id,
        text,
        level: parseInt(el.tagName.substring(1)),
      };
    });

    setHeadings(headingsList);

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      { rootMargin: "-100px 0px -80% 0px" }
    );

    headingElements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const scrollToHeading = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <aside className="hidden xl:block w-[240px] sticky top-0 h-screen overflow-y-auto shrink-0">
      <div className="sticky top-6 p-6">
        <h4 className="t-label mb-4">On This Page</h4>
        <nav className="flex flex-col">
          {headings.map((heading) => (
            <button
              key={heading.id}
              onClick={() => scrollToHeading(heading.id)}
              className={cn(
                "t-small block w-full border-l-2 py-1 text-left transition-colors [transition-duration:var(--dur-1)]",
                heading.level === 3 ? "pl-3" : "pl-6", // Indent h4 more than h3
                activeId === heading.id
                  ? "border-[var(--accent-text)] text-[var(--accent-text)]"
                  : "border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]"
              )}
            >
              {heading.text}
            </button>
          ))}
        </nav>
      </div>
    </aside>
  );
}
