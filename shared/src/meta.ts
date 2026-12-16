/**
 * Public identity of PrintLayout Studio.
 * Keep `APP_VERSION` in sync with the version fields in package.json.
 */
export const APP_NAME = 'PrintLayout Studio';
export const APP_VERSION = '1.0.0';
export const APP_TAGLINE = 'Local PDF N-up and booklet imposition for everyday printing';
export const APP_DESCRIPTION =
  'PrintLayout Studio is a free-to-use, open-source (MIT-licensed), locally hosted web application for arranging ' +
  'PDF pages on a physical printing sheet. Upload a PDF, choose the paper size, place multiple pages per sheet ' +
  'with N-up printing, or reorder the whole document with a true booklet imposition algorithm so folded sheets ' +
  'read in the correct sequence. Every layout is previewed sheet by sheet, front and back — including a 3D fold ' +
  'and page-flip preview — before an export that keeps the original vector content. Files never leave the machine.';

export const LICENSE_NAME = 'MIT License';
export const LICENSE_HEADER = 'MIT (open source)';
export const COPYRIGHT_HOLDER = 'Syed Hamza';
export const COPYRIGHT_YEAR = '2026';

export const AUTHOR_NAME = 'Syed Hamza';
export const AUTHOR_GITHUB = 'Syed-Hamza13';
export const AUTHOR_GITHUB_URL = 'https://github.com/Syed-Hamza13';
export const CONTACT_EMAIL = 'syed13hamza@gmail.com';
export const CONTACT_EMAIL_SUBJECT = 'PrintLayout Studio';
export const CONTACT_MAILTO = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(
  `${APP_NAME} ${APP_VERSION}`,
)}`;

export const IDEA_CREDITS_NAME = 'Tariq Khan';
export const IDEA_CREDITS_EMAIL = 'tariq_romy@yahoo.com';
export const IDEA_CREDITS_MAILTO = `mailto:${IDEA_CREDITS_EMAIL}?subject=${encodeURIComponent(APP_NAME)}`;

export const REPO_URL = 'https://github.com/Syed-Hamza13/PrintLayout-Studio';
export const REPO_SSH_URL = 'git@github.com:Syed-Hamza13/PrintLayout-Studio.git';
export const ISSUES_URL = `${REPO_URL}/issues`;
export const NEW_ISSUE_URL = `${ISSUES_URL}/new`;
export const RELEASES_URL = `${REPO_URL}/releases`;
export const SOURCE_BROWSER_URL = `${REPO_URL}/tree/main`;

export interface ProjectLink {
  label: string;
  href: string;
  external: boolean;
}

export const PROJECT_LINKS: ProjectLink[] = [
  { label: 'GitHub repository', href: REPO_URL, external: true },
  { label: 'Report an issue', href: ISSUES_URL, external: true },
  { label: 'Release notes', href: RELEASES_URL, external: true },
  { label: 'Source code', href: SOURCE_BROWSER_URL, external: true },
];
