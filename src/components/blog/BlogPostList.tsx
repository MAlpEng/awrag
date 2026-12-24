'use client';

import { useState, useMemo } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface PostData {
  slug: string;
  title: string;
  description: string;
  dateFormatted: string;
  tags: string[];
  readingTime: number;
}

interface BlogPostListProps {
  posts: PostData[];
}

/*
 * Vertrag 2.5: Filter-Chips sind Badge-Flaeche (--tile + --edge); der aktive Chip
 * traegt Kontur + Soft-Fill (--accent-line/--accent-soft), keine Vollflaeche.
 * Karten-Hover nur ueber --card-hover + --shadow-l, kein Transform.
 */
const CHIP =
  't-caption inline-flex min-h-8 items-center rounded-pill border px-3 font-semibold transition-colors [transition-duration:var(--dur-1)]';
const CHIP_IDLE =
  'border-[var(--edge)] bg-[var(--tile)] text-[var(--ink-2)] hover:text-[var(--ink)]';
const CHIP_ACTIVE =
  'border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent-text)]';

export function BlogPostList({ posts }: BlogPostListProps) {
  const allTags = useMemo(() => {
    const tagSet = new Set<string>();
    for (const post of posts) {
      for (const tag of post.tags) {
        tagSet.add(tag);
      }
    }
    return Array.from(tagSet).sort();
  }, [posts]);

  const [activeTag, setActiveTag] = useState('All');

  const filteredPosts = useMemo(() => {
    if (activeTag === 'All') return posts;
    return posts.filter((p) => p.tags.includes(activeTag));
  }, [posts, activeTag]);

  return (
    <>
      <div className="mb-8 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTag('All')}
          aria-pressed={activeTag === 'All'}
          className={`${CHIP} ${activeTag === 'All' ? CHIP_ACTIVE : CHIP_IDLE}`}
        >
          All
        </button>
        {allTags.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => setActiveTag(tag)}
            aria-pressed={activeTag === tag}
            className={`${CHIP} ${activeTag === tag ? CHIP_ACTIVE : CHIP_IDLE}`}
          >
            {tag}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-4">
        {filteredPosts.map((post) => (
          <Link
            key={post.slug}
            href={`/blog/${post.slug}`}
            className="group block rounded-surface"
          >
            <Card className="h-full p-6 transition-[background-color,box-shadow] [transition-duration:var(--dur-2)] hover:bg-[var(--card-hover)] hover:[box-shadow:var(--inner),var(--shadow-l)]">
              <h2 className="t-h3">{post.title}</h2>

              <p className="t-body mt-2 mb-4 line-clamp-2">{post.description}</p>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="t-caption">
                  {post.dateFormatted} · {post.readingTime} min read
                </span>
                <div className="flex flex-wrap justify-end gap-1.5">
                  {post.tags.map((tag) => (
                    <Badge key={tag} variant="secondary">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
