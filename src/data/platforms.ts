import { releaseFile } from './site';

// The systems Wownote is offered for, with their release files. The first is the button's; a second shows under it as
// "Or the <label><after>". The names carry no version: see `releaseFile`. `warn` is what the system does before the
// first start of an unsigned app, and how to get past it.
export type OS = 'windows' | 'mac' | 'linux';
export const PLATFORMS: { id: OS; name: string; warn?: string; files: { label: string; href: string; after?: string }[] }[] = [
  {
    id: 'windows',
    name: 'Windows',
    warn: 'Windows may say it protected your PC. Choose More info, then Run anyway.',
    files: [{ label: 'installer (.exe)', href: releaseFile('Wownote-Setup-x64.exe') }],
  },
  {
    id: 'mac',
    name: 'macOS',
    warn: 'The first time, macOS won’t open it. Open System\u00a0Settings\u00a0→ Privacy\u00a0&\u00a0Security and click Open\u00a0Anyway.',
    files: [
      { label: 'for Apple silicon (.dmg)', href: releaseFile('Wownote-arm64.dmg') },
      { label: '.dmg for Intel-based Macs', href: releaseFile('Wownote-x64.dmg'), after: '.' },
    ],
  },
  {
    id: 'linux',
    name: 'Linux',
    files: [
      { label: 'AppImage', href: releaseFile('Wownote-x86_64.AppImage') },
      { label: '.deb package', href: releaseFile('Wownote-amd64.deb'), after: ' for Debian and Ubuntu.' },
    ],
  },
];
