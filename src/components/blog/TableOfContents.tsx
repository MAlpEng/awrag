'use client';

import { useEffect, useState, useRef } from 'react';

interface Heading {
  text: string;
  level: number;
  id: string;
}

interface TableOfContentsProps {
  headings: Heading[];
  variant?: 'desktop' | 'mobile';
}

export function TableOfContents({ headings, variant = 'desktop' }: TableOfContentsProps) {
  const [activeId, setActiveId] = useState('');
  const observerRef = useRef<IntersectionObserver | null>(null);

  useEffect(() => {
    if (variant === 'mobile') return;

    const elements = headings.map((h) => document.getElementById(h.id)).filter(Boolean) as HTMLElement[];
    if (elements.length === 0) return;

    const handleIntersect = (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          setActiveId(entry.target.id);
        }
      }
    };

    observerRef.current = new IntersectionObserver(handleIntersect, {
      rootMargin: '-80px 0px -70% 0px',
      threshold: [0, 1],
    });

    for (const el of elements) {
      observerRef.current.observe(el);
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [headings, variant]);

  if (headings.length === 0) return null;

  if (variant === 'mobile') {
    return (
      <details className="mb-8 rounded-block border border-[var(--card-edge)] bg-[var(--card)] p-4 lg:hidden">
        <summary className="t-label cursor-pointer">On this page</summary>
        <nav className="mt-3 flex flex-col gap-1">
          {headings.map((heading) => (
            <a
              key={heading.id}
              href={`#${heading.id}`}
              className={`t-small block py-1 text-[var(--ink-2)] transition-colors [transition-duration:var(--dur-1)] hover:text-[var(--ink)] ${
                heading.level === 3 ? 'pl-4' : ''
              }`}
            >
              {heading.text}
            </a>
          ))}
        </nav>
      </details>
    );
  }

  return (
    <aside className="sticky top-8 hidden w-[240px] lg:block">
      <p className="t-label mb-3">On this page</p>
      <nav className="flex flex-col border-l border-[var(--card-hair)]">
        {headings.map((heading) => (
          <a
            key={heading.id}
            href={`#${heading.id}`}
            aria-current={activeId === heading.id ? 'true' : undefined}
            className={`t-small block border-l-2 py-1 pl-3 transition-colors [transition-duration:var(--dur-1)] ${
              heading.level === 3 ? 'pl-6' : ''
            } ${
              activeId === heading.id
                ? 'border-[var(--accent-text)] text-[var(--accent-text)]'
                : 'border-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            {heading.text}
          </a>
        ))}
      </nav>
    </aside>
  );
}
