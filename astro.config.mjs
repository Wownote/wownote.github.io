import { defineConfig } from 'astro/config';

// The deploy workflow passes the GitHub Pages address: SITE_URL is its origin, BASE_PATH the folder it is served
// from ("/<repo>" on a project site, empty on a custom domain). Unset, the site builds for the root of any host.
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  base: process.env.BASE_PATH || '/',
  devToolbar: { enabled: false },
});
