import { getAllBlogPosts, formatDate } from "@/lib/blog";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/legal/Footer";
import { BlogPostList } from "@/components/blog/BlogPostList";
import { JsonLd } from "@/components/seo/JsonLd";
import type { Metadata } from "next";

const SITE_URL = "https://awrag.io";
const ORG_ID = `${SITE_URL}/#organization`;

export const metadata: Metadata = {
  title: 'Blog | awRAG.io | Resist Big Tech surveillance',
  description: 'Guides on reclaiming your data privacy, resisting Big Tech surveillance, and building a future-proof knowledge library that actually belongs to you.',
  alternates: { canonical: 'https://awrag.io/blog' },
  openGraph: {
    title: 'awRAG.io Blog',
    description: 'Guides on reclaiming your data privacy, resisting Big Tech surveillance, and building a future-proof knowledge library that actually belongs to you.',
    url: 'https://awrag.io/blog',
    type: 'website',
    siteName: 'awRAG.io',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'awRAG.io Blog',
    description: 'Guides on reclaiming your data privacy, resisting Big Tech surveillance, and building a future-proof knowledge library that actually belongs to you.',
  },
  robots: { index: true, follow: true },
};

export default function BlogPage() {
  const posts = getAllBlogPosts();

  const postListData = posts.map((post) => ({
    slug: post.slug,
    title: post.title,
    description: post.description,
    dateFormatted: formatDate(post.date),
    tags: post.tags,
    readingTime: post.readingTime,
  }));

  const blogLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: "awRAG Blog",
    url: `${SITE_URL}/blog`,
    publisher: { "@id": ORG_ID },
    blogPost: posts.map((post) => `${SITE_URL}/blog/${post.slug}`),
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <JsonLd data={blogLd} />
      <Header />

      <main className="mx-auto flex-1 px-[var(--gutter)] py-20 max-w-[720px]">
        <h1 className="t-h1 mb-3">Blog</h1>
        <p className="t-body mb-8">
          Guides on reclaiming your data privacy, resisting Big Tech surveillance, and taking control of your digital life.
        </p>

        {postListData.length === 0 ? (
          <p className="t-body">No posts yet.</p>
        ) : (
          <BlogPostList posts={postListData} />
        )}
      </main>

      <Footer />
    </div>
  );
}
