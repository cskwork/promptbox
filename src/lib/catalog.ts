/** Build-time catalogue access. The only module that reads content collections
 *  for listings, so every surface agrees on order, visibility and links. */
import { getCollection } from 'astro:content';
import { CATEGORY_META, CATEGORY_ORDER, type CategoryKey } from '~/content/config';
import { folderFrom, nextStep, parseInstall, rawPath, selectPayload, type Bilingual, type FolderFrom, type Install, type Payload } from './payload';

export interface CatalogItem {
  category: CategoryKey;
  slug: string;
  href: string;
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  tags: string[];
  /** Everything besides title and tags that a search may match. */
  searchText: string;
  source: string | null;
  hidden: boolean;
  payload: Payload | null;
  /** What to do with the payload once it is copied. */
  next: Bilingual | null;
  /** Where the files a copy leaves out come from. */
  folder: FolderFrom;
  /** Site-relative URL of the plain payload file. */
  payloadHref: string | null;
  install: Install | null;
  // Collections differ per category; category-specific fields are read off the entry.
  entry: any;
}

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

function httpUrl(value?: string): string | null {
  return value && /^https?:\/\//.test(value) ? new URL(value).href : null;
}

function toItem(category: CategoryKey, entry: any): CatalogItem {
  const { data, slug, body } = entry;
  const payload = selectPayload({ category, slug, body, targetFile: data.target_file });
  const install = data.install ? parseInstall(data.install) : null;
  const source = httpUrl(data.source);
  const folder = folderFrom(install, source);
  return {
    category,
    slug,
    href: `${base}/${category}/${slug}/`,
    title: data.title,
    titleEn: data.title_en ?? data.title,
    summary: data.summary,
    summaryEn: data.summary_en,
    tags: data.tags,
    searchText: [data.summary, data.summary_en, data.trigger, data.use_case, CATEGORY_META[category].label, CATEGORY_META[category].label_en]
      .filter(Boolean)
      .join(' '),
    source,
    hidden: data.hidden,
    payload,
    next: payload && nextStep(payload, { pasteInto: data.paste_into, folder }),
    folder,
    payloadHref: payload && `${base}/${rawPath(category, slug, payload)}`,
    install,
    entry,
  };
}

let everything: Promise<CatalogItem[]> | undefined;

/** Hidden entries keep their page and file, so they are included here. */
export function allItems(): Promise<CatalogItem[]> {
  // The dev server must see edits; a build reads each collection once.
  if (import.meta.env.DEV) everything = undefined;
  everything ??= Promise.all(
    CATEGORY_ORDER.map(async (category) =>
      (await getCollection(category)).map((entry: any) => toItem(category, entry)),
    ),
  ).then((lists) =>
    lists.flatMap((items) => items.sort((a, b) => a.title.localeCompare(b.title, 'ko'))),
  );
  return everything;
}

export async function listedItems(): Promise<CatalogItem[]> {
  return (await allItems()).filter((item) => !item.hidden);
}
