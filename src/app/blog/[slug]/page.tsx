import { notFound } from "next/navigation";
import Link from "next/link";
import { compile, run } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";
import { getBlogPostBySlug, getAllBlogSlugs, formatDate } from "@/lib/blog";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { TableOfContents } from "@/components/blog/TableOfContents";
import { extractHeadings } from "@/components/blog/headingUtils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { ShareButton } from "@/components/blog/ShareButton";
import type { Metadata } from "next";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";

interface BlogPostPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateStaticParams() {
  const slugs = getAllBlogSlugs();
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);

  if (!post) {
    return {
      title: 'Not Found | awRAG.io',
    };
  }

  return {
    title: `${post.title} | awRAG.io Blog`,
    description: post.description,
    alternates: { canonical: `https://awrag.io/blog/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.description,
      url: `https://awrag.io/blog/${post.slug}`,
      type: 'article',
      publishedTime: post.date,
      tags: post.tags,
      siteName: 'awRAG.io',
    },
    twitter: {
      card: 'summary_large_image',
      title: post.title,
      description: post.description,
    },
    robots: { index: true, follow: true },
  };
}

function extractFAQs(markdown: string): { question: string; answer: string }[] {
  const faqMatch = markdown.match(/^## Frequently Asked Questions$/m);
  if (!faqMatch) return [];

  const faqSection = markdown.substring(faqMatch.index! + faqMatch[0].length);
  const faqs: { question: string; answer: string }[] = [];
  const blocks = faqSection.split(/^### /m).slice(1);

  for (const block of blocks) {
    const lines = block.trim().split('\n');
    const question = lines[0].trim();
    const answer = lines.slice(1).join(' ').trim().replace(/\s+/g, ' ');
    if (question && answer) faqs.push({ question, answer });
  }
  return faqs;
}

/*
 * Vertrag 2.3: Artikel-Typografie aus der Skala (h2 .t-h2, h3 .t-h3, Body 16/26),
 * Code in var(--font-mono) 13/20 auf --tile mit Kante --edge und Radius --r-s.
 */
const mdxComponents = {
  h2: (props: React.HTMLAttributes<HTMLHeadingElement>) => {
    const text = typeof props.children === 'string' ? props.children : '';
    const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    return (
      <h2 id={id} className="t-h2 mb-3 mt-10" {...props} />
    );
  },
  h3: (props: React.HTMLAttributes<HTMLHeadingElement>) => {
    const text = typeof props.children === 'string' ? props.children : '';
    const id = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    return (
      <h3 id={id} className="t-h3 mb-2 mt-8" {...props} />
    );
  },
  p: (props: React.HTMLAttributes<HTMLParagraphElement>) => (
    <p className="t-body mb-4" {...props} />
  ),
  ul: (props: React.HTMLAttributes<HTMLUListElement>) => (
    <ul className="t-body mb-4 list-disc pl-6" {...props} />
  ),
  ol: (props: React.HTMLAttributes<HTMLOListElement>) => (
    <ol className="t-body mb-4 list-decimal pl-6" {...props} />
  ),
  li: (props: React.HTMLAttributes<HTMLLIElement>) => (
    <li className="mb-2" {...props} />
  ),
  a: (props: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a
      className="text-[var(--accent-text)] underline underline-offset-[3px] hover:no-underline"
      {...props}
    />
  ),
  code: (props: React.HTMLAttributes<HTMLElement>) => (
    <code
      className="t-mono rounded-tick border border-[var(--edge)] bg-[var(--tile)] px-[0.4em] py-[0.1em]"
      {...props}
    />
  ),
  pre: (props: React.HTMLAttributes<HTMLPreElement>) => (
    <pre
      className="t-mono mb-6 mt-6 overflow-x-auto rounded-control border border-[var(--edge)] bg-[var(--tile)] p-4"
      {...props}
    />
  ),
  blockquote: (props: React.HTMLAttributes<HTMLQuoteElement>) => (
    <blockquote
      className="t-body my-6 border-l-2 border-[var(--accent-line)] py-1 pl-5 italic"
      {...props}
    />
  ),
  strong: (props: React.HTMLAttributes<HTMLElement>) => (
    <strong className="font-semibold text-[var(--ink)]" {...props} />
  ),
};

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = getBlogPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const compiled = await compile(post.content, {
    outputFormat: "function-body",
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypeHighlight],
  });

  const { default: MDXContent } = await run(compiled, {
    ...runtime,
    baseUrl: import.meta.url,
  });

  const headings = extractHeadings(post.content);
  const faqs = extractFAQs(post.content);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Header />

      <main className="mx-auto flex-1 px-6 py-20 max-w-[1080px]">
        <Link
          href="/blog"
          className="t-small mb-8 inline-flex items-center gap-1 text-[var(--ink-2)] transition-colors [transition-duration:var(--dur-1)] hover:text-[var(--ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Blog
        </Link>

        <article>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: JSON.stringify({
                '@context': 'https://schema.org',
                '@type': 'Article',
                headline: post.title,
                description: post.description,
                datePublished: post.date,
                dateModified: post.date,
                author: {
                  '@type': 'Organization',
                  name: 'awRAG Team',
                  url: 'https://awrag.io',
                },
                publisher: {
                  '@type': 'Organization',
                  name: 'awRAG.io',
                  url: 'https://awrag.io',
                },
                mainEntityOfPage: {
                  '@type': 'WebPage',
                  '@id': `https://awrag.io/blog/${post.slug}`,
                },
                keywords: post.tags.join(', '),
              }),
            }}
          />
          {faqs.length > 0 && (
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{
                __html: JSON.stringify({
                  '@context': 'https://schema.org',
                  '@type': 'FAQPage',
                  mainEntity: faqs.map((faq) => ({
                    '@type': 'Question',
                    name: faq.question,
                    acceptedAnswer: { '@type': 'Answer', text: faq.answer },
                  })),
                }),
              }}
            />
          )}

          <header className="mb-12">
            <h1 className="t-h1 mb-3">
              {post.title}
            </h1>

            <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
              <div className="t-caption flex items-center gap-2">
                <span className="font-medium text-[var(--ink-2)]">{post.author}</span>
                <span>&middot;</span>
                <span>{formatDate(post.date)}</span>
                <span>&middot;</span>
                <span>{post.readingTime} min read</span>
              </div>
              <ShareButton
                title={post.title}
                url={`https://awrag.io/blog/${post.slug}`}
              />
            </div>

            {post.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {post.tags.map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </div>
            )}

            <div className="mt-8 border-t border-[var(--card-hair)]" />
          </header>

          <TableOfContents headings={headings} variant="mobile" />

          <div className="flex gap-12">
            <div className="max-w-[68ch] flex-1">
              <MDXContent components={mdxComponents} />
            </div>

            <TableOfContents headings={headings} variant="desktop" />
          </div>

          <div className="mt-12 border-t border-[var(--card-hair)]" />
          <div className="mt-8">
            <Button asChild variant="secondary">
              <Link href="/blog">Back to Blog</Link>
            </Button>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
