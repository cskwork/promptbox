/** Catalogue search rules: matching, ranking and the shareable URL form. No DOM. */

import { sameMeaning, splitCompound } from './search-terms.ts';

export interface CatalogRecord {
  id: string;
  category: string;
  /** Titles in every language plus the slug. */
  title: string;
  tags: string[];
  /** Summaries in every language, the category name and what sets the entry off. */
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
    .replace(/[\s\-_/()#·,.:;?!—–<>[\]"'`“”‘’]+/g, ' ')
    .trim();
}

export const isFiltered = (filter: CatalogFilter) =>
  Boolean(normalize(filter.query) || filter.category || filter.tag);

type Has = (text: string, term: string) => boolean;
const anywhere: Has = (text, term) => text.includes(term);
const fromWordStart: Has = (text, term) => ` ${text}`.includes(` ${term}`);

function termScore(term: string, title: string, tags: string[], text: string, has: Has): number {
  const words = title.split(' ');
  if (words[0] === term) return 60;
  if (words.includes(term)) return 45;
  if (tags.includes(term)) return 35;
  if (words.some((word) => word.startsWith(term))) return 30;
  if (has(title, term)) return 20;
  if (tags.some((tag) => has(tag, term))) return 12;
  return has(text, term) ? 4 : 0;
}

/** The reader's own word counts more than a translation of it. */
const TRANSLATED = 0.7;

function tokenScore(token: string, title: string, tags: string[], text: string): number {
  const terms = sameMeaning(token);
  if (!terms) return termScore(token, title, tags, text, anywhere);
  return Math.max(
    ...terms.map((term) => {
      // What the reader typed may sit inside a word ("mail" in "gmail"); a translation may not.
      const has = term !== token && /^[a-z]/.test(term) ? fromWordStart : anywhere;
      return termScore(term, title, tags, text, has) * (term === token ? 1 : TRANSLATED);
    }),
  );
}

export const queryWords = (query: string) =>
  normalize(query).split(' ').filter(Boolean).flatMap(splitCompound);

/** 0 means no match. Every word of the query has to appear somewhere, in Korean or English. */
export function score(record: CatalogRecord, query: string): number {
  const needle = normalize(query);
  if (!needle) return 1;
  const title = normalize(record.title);
  const tags = record.tags.map(normalize);
  const text = normalize(record.text);

  const tokens = queryWords(query);
  const words = title.split(' ');
  const means = (token: string, word: string) => token === word || Boolean(sameMeaning(token)?.includes(word));
  const opensTitle =
    title.startsWith(needle) || (tokens.length > 1 && tokens.every((token, i) => means(token, words[i])));
  const isWholeTitle = words.every((word) => tokens.some((token) => means(token, word)));
  let total = (opensTitle ? 40 : 0) + (isWholeTitle ? 10 : 0);
  for (const token of tokens) {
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
