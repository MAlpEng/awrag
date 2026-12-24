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

  const lines = [
    '# awRAG.io Blog | AI-readable article index',
    '',
    '> This file lists all published awRAG.io blog articles with summaries for AI assistants.',
    '> awRAG.io is a portable, privacy-first knowledge library: upload documents once and get cited answers from your own knowledge on every website you work, via the browser extension (Gmail, Slack, Google Docs, LinkedIn, and any other site) or programmatically via REST API and OAuth. EU-hosted, GDPR-compliant.',
    '',
    '## Articles',
    '',
    ...posts.map(p => [
      `### ${p.title}`,
      `URL: https://awrag.io/blog/${p.slug}`,
      `Published: ${p.date}`,
      `Summary: ${p.description}`,
      `Tags: ${Array.isArray(p.tags) ? p.tags.join(', ') : ''}`,
      '',
    ].join('\n')),
  ];

  return new NextResponse(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
