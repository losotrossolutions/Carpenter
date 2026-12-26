/** Keeps each file name well under the 255 characters that NTFS and ext4 allow. */
const SLUG_MAX_LENGTH = 60;

/** Lowercase, without accents and with hyphens, safe for file names and headers. */
export function slug(text: string, fallback: string): string {
  const clean = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/, '');
  return clean || fallback;
}
