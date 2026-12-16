import type { APIRoute } from 'astro';

// The one page to list. A sitemap needs absolute addresses, so a build without the site's address lists none.
export const GET: APIRoute = ({ site }) => {
  const home = site && new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/'), site).href;
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${home ? `
  <url><loc>${home}</loc></url>` : ''}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
};
