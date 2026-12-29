// Links to the club, viewer and country pages (one page per name, across all editions).
// "Manchester City", "manchester city " and "Manchester  City" share one page; "@Kev" and "kev" too.

export function slugOf(name) {
  const raw = String(name || '').trim().toLowerCase().replace(/^@+/, '');
  if (!raw) return '';
  const s = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  // names in other scripts keep their own letters
  return s || encodeURIComponent(raw.replace(/\s+/g, '-'));
}

const make = (prefix) => (name) => {
  const s = slugOf(name);
  return s ? `${prefix}/${s}` : null;
};
export const clubHref = make('/clubs');
export const viewerHref = make('/viewers');
export const countryHref = make('/countries');
