/** Connects the catalogue rules to the page: the sidebar list (every page) and
 *  the filter bar with its cards (home only). */
import {
  EMPTY_FILTER,
  filterFromParams,
  filterToSearch,
  isFiltered,
  normalize,
  queryWords,
  search,
  type CatalogFilter,
  type CatalogRecord,
} from '../lib/catalog-query';
import { SUGGESTED_SEARCHES } from '../lib/search-terms';

const isKorean = () => document.documentElement.lang === 'ko';
const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
const setCount = (root: Element, count: number) => {
  const target = root.querySelector('[data-count]');
  if (target) target.textContent = String(count);
};
// Confirming a Hangul syllable fires Enter too; Safari reports it as keyCode 229.
const isComposing = (event: KeyboardEvent) => event.isComposing || event.keyCode === 229;

function readRecords() {
  return [...document.querySelectorAll<HTMLAnchorElement>('[data-pc-item]')].map((link) => ({
    link,
    row: link.parentElement!,
    record: {
      id: link.getAttribute('href')!,
      category: link.dataset.pcCategory!,
      title: link.dataset.pcTitle!,
      tags: link.dataset.pcTags!.split(' '),
      text: link.dataset.pcText!,
    } satisfies CatalogRecord,
  }));
}

function initNavToggle() {
  const body = byId('pc-nav-body');
  const toggle = byId('pc-nav-toggle');
  const setOpen = (open: boolean) => {
    body?.classList.toggle('is-open', open);
    toggle?.setAttribute('aria-expanded', String(open));
    toggle?.querySelector('.pc-nav-chev')?.classList.toggle('rotate-180', open);
  };
  toggle?.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  body?.closest('.site-sidebar')?.classList.add('is-enhanced');
  return setOpen;
}

function initSidebar(items: ReturnType<typeof readRecords>) {
  const groups = [...document.querySelectorAll<HTMLDetailsElement>('[data-pc-group]')].map((group) => ({
    group,
    rows: [...group.querySelectorAll('li')],
  }));
  const openBefore = new Set<HTMLDetailsElement>();
  let searching = false;

  return (query: string): number => {
    const active = Boolean(normalize(query));
    const matches = new Set(search(items.map((i) => i.record), { ...EMPTY_FILTER, query }).map((r) => r.id));
    if (active && !searching) {
      openBefore.clear();
      groups.forEach(({ group }) => group.open && openBefore.add(group));
    }
    items.forEach(({ row, record }) => (row.hidden = !matches.has(record.id)));
    groups.forEach(({ group, rows }) => {
      const shown = rows.filter((row) => !row.hidden).length;
      group.hidden = !shown;
      setCount(group, shown);
      if (active) group.open = !group.hidden;
      else if (searching) group.open = openBefore.has(group);
    });
    searching = active;
    byId('pc-noresults')?.classList.toggle('hidden', matches.size > 0);
    return matches.size;
  };
}

/** Entry pages: the search box only narrows the sidebar list. */
function initSidebarSearch(
  input: HTMLInputElement,
  items: ReturnType<typeof readRecords>,
  filterSidebar: (query: string) => number,
  setNavOpen: (open: boolean) => void,
) {
  const count = byId('pc-search-count');
  const apply = () => {
    const query = input.value;
    const matches = filterSidebar(query);
    const active = Boolean(normalize(query));
    if (active) setNavOpen(true);
    if (!count) return;
    count.classList.toggle('hidden', !active);
    count.textContent = !active
      ? ''
      : isKorean()
        ? `${matches}개 검색 결과`
        : `${matches} ${matches === 1 ? 'result' : 'results'}`;
  };
  input.addEventListener('input', apply);
  input.addEventListener('keydown', (event) => {
    if (isComposing(event) || event.key !== 'Escape') return;
    event.preventDefault();
    input.value = '';
    apply();
  });
  input.form?.addEventListener('submit', (event) => {
    event.preventDefault();
    apply();
    if (normalize(input.value)) items.find(({ row }) => !row.hidden)?.link.focus();
  });
  document.addEventListener('pc-language-change', apply);
  if (input.value) apply();
}

/** Home: search, category and tag narrow the cards, and the URL records them. */
function initCatalog(
  input: HTMLInputElement,
  records: CatalogRecord[],
  filterSidebar: (query: string) => number,
) {
  const cards = new Map(
    [...document.querySelectorAll<HTMLElement>('[data-catalog-item]')].map((card) => [card.dataset.catalogItem!, card]),
  );
  const groups = [...document.querySelectorAll<HTMLElement>('[data-catalog-group]')];
  const groupList = groups[0].parentElement!;
  const chips = [...document.querySelectorAll<HTMLAnchorElement>('[data-category-filter]')];
  const tagSelect = byId<HTMLSelectElement>('pc-tag-filter')!;
  const categories = groups.map((group) => group.id);
  const tags = [...new Set(records.flatMap((record) => record.tags))];
  const clearButton = byId('pc-clear-filters');
  let filter: CatalogFilter = EMPTY_FILTER;
  let announceTimer: number | undefined;

  function announce(matches: number) {
    const count = byId('pc-catalog-count');
    if (!count) return;
    const total = records.length;
    const text = isFiltered(filter)
      ? isKorean() ? `${total}개 중 ${matches}개` : `${matches} of ${total} items`
      : isKorean() ? `${total}개 항목` : `${total} items`;
    if (count.textContent?.trim() !== text) count.textContent = text;
  }

  function showResults(results: CatalogRecord[]) {
    const shown = new Set(results.map((record) => record.id));
    cards.forEach((card, id) => (card.hidden = !shown.has(id)));
    // Moving the elements keeps reading and tab order equal to the visual order.
    const ranked = normalize(filter.query) ? results : records;
    ranked.forEach(({ id }) => {
      const card = cards.get(id)!;
      card.parentElement!.append(card);
    });
    const order = new Set([...ranked.map((record) => record.category), ...categories]);
    order.forEach((id) => {
      const group = groups.find((candidate) => candidate.id === id)!;
      const count = results.filter((record) => record.category === id).length;
      groupList.append(group);
      group.hidden = !count;
      setCount(group, count);
    });
  }

  function showControls(matches: number) {
    if (input.value !== filter.query) input.value = filter.query;
    // Chip counts answer "how many would I see there?" for the current words and tag.
    const everywhere = search(records, { ...filter, category: '' });
    chips.forEach((chip) => {
      const category = chip.dataset.categoryFilter!;
      const count = everywhere.filter((record) => !category || record.category === category).length;
      setCount(chip, count);
      chip.toggleAttribute('data-empty', !count);
      if (category === filter.category) chip.setAttribute('aria-current', 'true');
      else chip.removeAttribute('aria-current');
    });
    // Entry pages link to every tag; the menu lists only the common ones.
    if (filter.tag && ![...tagSelect.options].some((option) => option.value === filter.tag)) {
      tagSelect.add(new Option(`#${filter.tag}`, filter.tag));
    }
    tagSelect.value = filter.tag;
    if (clearButton) clearButton.hidden = !isFiltered(filter);
    byId('pc-catalog-empty')!.hidden = matches > 0;
    if (!matches) explainEmpty();
  }

  /** Say why nothing is listed and offer only searches that do have results. */
  function explainEmpty() {
    const korean = isKorean();
    const query = filter.query.trim();
    const countFor = (next: Partial<CatalogFilter>) => search(records, { ...EMPTY_FILTER, ...next }).length;
    const label = groups.find((group) => group.id === filter.category)?.dataset[korean ? 'labelKo' : 'labelEn'];
    const elsewhere = countFor({ query });
    const words = [...new Set(queryWords(query))];

    let hint = '';
    let offers: { text: string; next: CatalogFilter }[] = [];
    if (elsewhere) {
      hint = korean ? `전체에서 찾으면 ${elsewhere}개가 있습니다.` : `There ${elsewhere === 1 ? 'is 1 match' : `are ${elsewhere} matches`} in the whole catalog.`;
      offers = [{ text: korean ? `전체에서 ${elsewhere}개 보기` : `Show ${elsewhere} in all categories`, next: { ...EMPTY_FILTER, query } }];
    } else if (words.length > 1) {
      offers = words
        .map((word) => ({ word, count: countFor({ query: word }) }))
        .filter(({ count }) => count > 0)
        .map(({ word, count }) => ({ text: `${word} ${count}`, next: { ...EMPTY_FILTER, query: word } }));
      hint = offers.length ? (korean ? '한 단어씩 찾으면 이만큼 나옵니다.' : 'These words match on their own.') : '';
    }
    if (!offers.length) {
      hint = korean ? '다른 말로 바꿔 보세요. 이런 말로 찾을 수 있습니다.' : 'Try another word. These have results.';
      offers = SUGGESTED_SEARCHES.map(({ en, ko }) => ({ text: korean ? ko : en, next: { ...EMPTY_FILTER, query: korean ? ko : en } }));
    }

    const subject = query ? (korean ? `‘${query}’에 맞는 항목이` : `for “${query}”`) : (korean ? '맞는 항목이' : 'with this tag');
    byId('pc-empty-title')!.textContent = korean
      ? `${label ? `${label}에는 ` : ''}${subject} 없습니다`
      : `Nothing ${label ? `in ${label} ` : ''}${subject}`;
    byId('pc-empty-hint')!.textContent = hint;
    byId('pc-empty-actions')!.replaceChildren(
      ...offers.map(({ text, next }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn-ghost px-4 text-base';
        button.textContent = text;
        button.addEventListener('click', () => focusBest(apply(next, 'push')));
        return button;
      }),
    );
  }

  const cardLink = (id: string) => cards.get(id)?.querySelector<HTMLAnchorElement>('a.card-link');
  const focusBest = ([best]: CatalogRecord[]) => {
    if (!best) return;
    cardLink(best.id)?.focus({ preventScroll: true });
    // The link is the top of the card; its copy button at the bottom has to be in view too.
    cards.get(best.id)?.scrollIntoView({ block: 'nearest' });
  };

  function apply(next: CatalogFilter, history: 'push' | 'replace' | 'none', announceNow = true) {
    filter = next;
    const results = search(records, filter);
    showResults(results);
    showControls(results.length);
    filterSidebar(filter.query);

    if (history !== 'none') {
      const url = location.pathname + filterToSearch(filter) + (isFiltered(filter) ? '' : location.hash);
      if (url !== location.pathname + location.search + location.hash) {
        window.history[history === 'push' ? 'pushState' : 'replaceState'](null, '', url);
      }
    }
    window.clearTimeout(announceTimer);
    if (announceNow) announce(results.length);
    else announceTimer = window.setTimeout(() => announce(results.length), 200);
    return results;
  }

  input.addEventListener('input', () => apply({ ...filter, query: input.value }, 'replace', false));
  input.addEventListener('keydown', (event) => {
    if (isComposing(event) || event.key !== 'Escape') return;
    event.preventDefault();
    apply({ ...filter, query: '' }, 'replace');
  });
  input.form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const results = apply({ ...filter, query: input.value }, 'replace');
    if (!normalize(filter.query)) return;
    if (results.length) focusBest(results);
    else byId('pc-empty-actions')?.querySelector('button')?.focus();
  });
  tagSelect.addEventListener('change', () => apply({ ...filter, tag: tagSelect.value }, 'push'));
  chips.forEach((chip) =>
    chip.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const results = apply({ ...filter, category: chip.dataset.categoryFilter! }, 'push');
      // Enter on a chip (detail 0) means "take me there"; a pointer is already free to move.
      if (event.detail === 0) focusBest(results);
    }),
  );
  [clearButton, byId('pc-clear-search')].forEach((button) =>
    button?.addEventListener('click', () => {
      apply(EMPTY_FILTER, 'push');
      input.focus();
    }),
  );

  // Section links (#skills, #catalog) promise the whole section, so drop filters first.
  document.addEventListener('click', (event) => {
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // Opened with the keyboard: remember the card so Back continues from it.
    const card = link.matches('.card-link') && link.closest<HTMLElement>('[data-catalog-item]');
    if (card && event.detail === 0) window.history.replaceState({ card: card.dataset.catalogItem }, '');
    const { pathname, hash, search: params, searchParams } = new URL(link.href);
    if (pathname !== location.pathname) return;
    if (params) {
      event.preventDefault();
      const results = apply(filterFromParams(searchParams, categories, tags), 'push');
      byId(hash.slice(1))?.scrollIntoView();
      if (event.detail === 0) focusBest(results);
      return;
    }
    if (hash === '#catalog' || categories.includes(hash.slice(1))) apply(EMPTY_FILTER, 'replace');
  });

  const applyUrl = () => apply(filterFromParams(new URLSearchParams(location.search), categories, tags), 'none');
  window.addEventListener('popstate', applyUrl);
  document.addEventListener('pc-language-change', () => {
    const matches = search(records, filter).length;
    announce(matches);
    if (!matches) explainEmpty();
  });
  applyUrl();
  const [navigation] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  const opened = window.history.state?.card;
  if (opened && navigation?.type === 'back_forward') cardLink(opened)?.focus({ preventScroll: true });
}

export function initCatalogSearch() {
  const items = readRecords();
  const setNavOpen = initNavToggle();
  const filterSidebar = initSidebar(items);
  const catalogInput = byId<HTMLInputElement>('pc-catalog-search');
  const sidebarInput = byId<HTMLInputElement>('pc-search');

  if (catalogInput) initCatalog(catalogInput, items.map((item) => item.record), filterSidebar);
  if (sidebarInput) initSidebarSearch(sidebarInput, items, filterSidebar, setNavOpen);

  const inputs = [catalogInput, sidebarInput].filter((input): input is HTMLInputElement => Boolean(input));
  const syncPlaceholders = () =>
    inputs.forEach((input) => {
      input.placeholder = (isKorean() ? input.dataset.placeholderKo : input.dataset.placeholderEn) ?? '';
    });
  document.addEventListener('pc-language-change', syncPlaceholders);
  syncPlaceholders();

  document.addEventListener('keydown', (event) => {
    if (isComposing(event) || event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    if ((event.target as Element | null)?.closest('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    inputs[0]?.focus();
    // Typing starts a new search instead of adding to the last one.
    inputs[0]?.select();
  });
}
