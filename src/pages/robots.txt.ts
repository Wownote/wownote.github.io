import type { APIRoute } from 'astro';

// Crawlers read robots.txt only at the root of a host, so on a project site under /<repo>/ this file does nothing.
export const GET: APIRoute = ({ site }) => {
  const sitemap = site && new URL(`${import.meta.env.BASE_URL.replace(/\/?$/, '/')}sitemap.xml`, site).href;
  return new Response(`User-agent: *\nAllow: /\n${sitemap ? `\nSitemap: ${sitemap}\n` : ''}`, {
    headers: { 'Content-Type': 'text/plain' },
  });
};
