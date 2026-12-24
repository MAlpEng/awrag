import { MetadataRoute } from 'next'
import { execSync } from 'child_process'
import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'

/**
 * Returns the ISO commit date of the most recent git commit touching `relPath`.
 * Falls back to `new Date()` in environments without full git history (shallow
 * clones, some CI setups, container builds that strip .git). Per AGENTS.md the
 * deploy workflow sets `fetch-depth: 0` so this resolves real per-route mtimes.
 *
 * Why git mtime over file mtime: `next build`, `git checkout`, and SCP uploads
 * all reset filesystem mtime to "now", which would advertise every route as
 * freshly changed on every deploy and dilute the <lastmod> recrawl signal AI
 * crawlers (PerplexityBot/GPTBot/ClaudeBot) rely on.
 */
function gitMtime(relPath: string): Date {
  try {
    const iso = execSync(`git log -1 --format=%cI -- ${relPath}`, {
      cwd: process.cwd(),
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
    return iso ? new Date(iso) : new Date()
  } catch {
    return new Date()
  }
}

export default function sitemap(): MetadataRoute.Sitemap {
  const blogDir = path.join(process.cwd(), 'content', 'blog')

  const blogUrls: MetadataRoute.Sitemap = []

  if (fs.existsSync(blogDir)) {
    const files = fs.readdirSync(blogDir).filter(f => f.endsWith('.mdx'))

    for (const filename of files) {
      const raw = fs.readFileSync(path.join(blogDir, filename), 'utf-8')
      const { data } = matter(raw)

      blogUrls.push({
        url: `https://awrag.io/blog/${path.basename(filename, '.mdx')}`,
        lastModified: new Date(data.date || Date.now()),
        changeFrequency: 'weekly',
        priority: 0.8,
      })
    }
  }

  // Marketing/legal/how-to-use HTML routes.
  // `lastModified` uses git mtime per route — AI crawlers use <lastmod> as the
  // primary recrawl trigger; stamping every route as "changed today" on every
  // build dilutes the signal and crawlers stop trusting it. Git mtime reflects
  // the actual last content edit.
  // Excludes /login, /signup, /app/*, /oauth/* (auth-walled or noindex — not indexer-relevant).
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: 'https://awrag.io/blog', lastModified: gitMtime('src/app/blog/page.tsx'), changeFrequency: 'weekly', priority: 0.9 },
    {
      url: 'https://awrag.io/connect-ai',
      lastModified: gitMtime('src/app/connect-ai/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: 'https://awrag.io/technology',
      lastModified: gitMtime('src/app/technology/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: 'https://awrag.io/self-host',
      lastModified: gitMtime('src/app/self-host/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.9,
    },
    {
      url: 'https://awrag.io/benchmark',
      lastModified: gitMtime('src/app/benchmark/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: 'https://awrag.io/how-to-use',
      lastModified: gitMtime('src/app/how-to-use/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: 'https://awrag.io/how-to-use/browser-extension',
      lastModified: gitMtime('src/app/how-to-use/browser-extension/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: 'https://awrag.io/how-to-use/app-search',
      lastModified: gitMtime('src/app/how-to-use/app-search/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: 'https://awrag.io/how-to-use/zip-import',
      lastModified: gitMtime('src/app/how-to-use/zip-import/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: 'https://awrag.io/how-to-use/zotero-import',
      lastModified: gitMtime('src/app/how-to-use/zotero-import/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: 'https://awrag.io/connect',
      lastModified: gitMtime('src/app/connect/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: 'https://awrag.io/founder',
      lastModified: gitMtime('src/app/founder/page.tsx'),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: 'https://awrag.io/security',
      lastModified: gitMtime('src/app/security/page.tsx'),
      changeFrequency: 'yearly',
      priority: 0.4,
    },
    {
      url: 'https://awrag.io/terms-of-service',
      lastModified: gitMtime('src/app/terms-of-service/page.tsx'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: 'https://awrag.io/privacy-policy',
      lastModified: gitMtime('src/app/privacy-policy/page.tsx'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: 'https://awrag.io/cookie-policy',
      lastModified: gitMtime('src/app/cookie-policy/page.tsx'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]

  return [
    {
      url: 'https://awrag.io/',
      lastModified: gitMtime('src/app/page.tsx'),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    ...staticRoutes,
    ...blogUrls,
  ]
}
