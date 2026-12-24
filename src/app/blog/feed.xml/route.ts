import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';

export const dynamic = 'force-static';
export const revalidate = 3600;

export async function GET() {
  const blogDir = path.join(process.cwd(), 'content', 'blog');
  const files = fs.readdirSync(blogDir).filter(f => f.endsWith('.mdx'));

  interface PostData {
    slug: string;
    title: string;
    description: string;
    date: string;
    tags?: string[];
  }

  const posts: PostData[] = files
    .map(filename => {
      const raw = fs.readFileSync(path.join(blogDir, filename), 'utf-8');
      const { data } = matter(raw);
      return {
        slug: filename.replace('.mdx', ''),
        title: data.title || '',
        description: data.description || '',
        date: data.date || new Date().toISOString(),
        tags: data.tags || [],
      };
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const rssItems = posts.map(p => `
    <item>
      <title><![CDATA[${p.title}]]></title>
      <link>https://awrag.io/blog/${p.slug}</link>
      <guid isPermaLink="true">https://awrag.io/blog/${p.slug}</guid>
      <description><![CDATA[${p.description}]]></description>
      <pubDate>${new Date(p.date).toUTCString()}</pubDate>
      ${Array.isArray(p.tags) ? p.tags.map(t => `<category>${t}</category>`).join('\n      ') : ''}
    </item>`).join('');

  const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>awRAG.io Blog</title>
    <link>https://awrag.io/blog</link>
    <description>Guides on secure document storage for AI, RAG systems, and EU-sovereign knowledge management.</description>
    <language>en</language>
    <atom:link href="https://awrag.io/blog/feed.xml" rel="self" type="application/rss+xml"/>
${rssItems}
  </channel>
</rss>`;

  return new NextResponse(rss, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
