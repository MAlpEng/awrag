const createMDX = require('@next/mdx');
const remarkGfm = require('remark-gfm');
const rehypeHighlight = require('rehype-highlight');

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Self-Host (compose.selfhost.yaml): der Docker-Container startet `node server.js`
  // aus .next/standalone. Fuer den regulaeren Betrieb (PM2 `next start`) aendert
  // das nichts, es entsteht nur zusaetzlich .next/standalone.
  output: 'standalone',
  pageExtensions: ['js', 'jsx', 'md', 'mdx', 'ts', 'tsx'],
  typescript: {
    ignoreBuildErrors: true,
  },
  serverExternalPackages: ['pdf-parse'],
  experimental: {
    serverActions: {
      allowedOrigins: ["localhost:3000", "awrag.io", "*.awrag.io"]
    },
  },
  images: {
    domains: ['localhost', 'awrag.io'],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },
  env: {
    CUSTOM_KEY: process.env.CUSTOM_KEY,
  },
  compiler: {
    removeConsole: false, // Temporarily disabled for debugging Task #323
  },
}

const withMDX = createMDX({
  extension: /\.mdx?$/,
  options: {
    remarkPlugins: [remarkGfm],
    rehypePlugins: [rehypeHighlight],
  },
});

module.exports = withMDX(nextConfig);