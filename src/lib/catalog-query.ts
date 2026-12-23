/** Catalogue search rules: matching, ranking and the shareable URL form. No DOM. */

export interface CatalogRecord {
  id: string;
  category: string;
  /** Titles in every language plus the slug. */
  title: string;
  tags: string[];
  /** Summaries in every language. */
  text: string;
}

export interface CatalogFilter {
  query: string;
  category: string;
  tag: string;
}

export const EMPTY_FILTER: CatalogFilter = { query: '', category: '', tag: '' };

/** NFC joins Hangul typed or pasted as separate letters (macOS file names do
 *  this); separators collapse so "code review" also finds "code-review". */
export function normalize(value: string): string {
  return value
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\-_/()#·,.:"'`]+/g, ' ')
    .trim();
}

export const isFiltered = (filter: CatalogFilter) =>
  Boolean(normalize(filter.query) || filter.category || filter.tag);

function tokenScore(token: string, title: string, tags: string[], text: string): number {
  const words = title.split(' ');
  if (words[0] === token) return 60;
  if (words.includes(token)) return 45;
  if (tags.includes(token)) return 35;
  if (words.some((word) => word.startsWith(token))) return 30;
  if (title.includes(token)) return 20;
  if (tags.some((tag) => tag.includes(token))) return 12;
  return text.includes(token) ? 4 : 0;
}

/** 0 means no match. Every word of the query has to appear somewhere. */
export function score(record: CatalogRecord, query: string): number {
  const needle = normalize(query);
  if (!needle) return 1;
  const title = normalize(record.title);
  const tags = record.tags.map(normalize);
  const text = normalize(record.text);

  let total = title.startsWith(needle) ? 40 : 0;
  for (const token of needle.split(' ')) {
    const points = tokenScore(token, title, tags, text);
    if (!points) return 0;
    total += points;
  }
  return total;
}

/** Best match first; ties keep catalogue order. */
export function search(records: CatalogRecord[], filter: CatalogFilter): CatalogRecord[] {
  return records
    .filter((r) => (!filter.category || r.category === filter.category) && (!filter.tag || r.tags.includes(filter.tag)))
    .map((record) => ({ record, points: score(record, filter.query) }))
    .filter(({ points }) => points > 0)
    .sort((a, b) => b.points - a.points)
    .map(({ record }) => record);
}

/** Unknown categories and tags are dropped so an old or mistyped link still shows the catalogue. */
export function filterFromParams(
  params: URLSearchParams,
  categories: readonly string[],
  tags: readonly string[],
): CatalogFilter {
  const category = params.get('category') ?? '';
  const tag = params.get('tag') ?? '';
  return {
    query: (params.get('q') ?? '').slice(0, 200),
    category: categories.includes(category) ? category : '',
    tag: tags.includes(tag) ? tag : '',
  };
}

export function filterToSearch({ query, category, tag }: CatalogFilter): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (category) params.set('category', category);
  if (tag) params.set('tag', tag);
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}
