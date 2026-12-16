// The app's repository: its releases, issues and security policy. The site is published from its own repository.
export const REPO_URL = 'https://github.com/Wownote/wownote';
export const DISCUSSIONS_URL = `${REPO_URL}/discussions`;
export const SITE_REPO_URL = 'https://github.com/Wownote/wownote.github.io';

// A file of the latest release. GitHub finds it by name alone, so the release files keep the same names from version
// to version. Without a name, the releases page.
export const releaseFile = (name: string | null) =>
  name ? `${REPO_URL}/releases/latest/download/${name}` : `${REPO_URL}/releases`;

// Spread on links to other sites, which open in a new tab. Download links don't: GitHub answers them with the file,
// so the download starts and the page stays.
export const EXT = { target: '_blank', rel: 'noopener' } as const;

// A page of the app's repository on GitHub, such as `/releases/latest` or `/security/policy`.
export const repoLink = (path: string) => `${REPO_URL}${path}`;
