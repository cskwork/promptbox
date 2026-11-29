export function initCatalogSearch() {
  const sidebarInput = document.querySelector<HTMLInputElement>('#pc-search');
  const catalogInput = document.querySelector<HTMLInputElement>('#pc-catalog-search');
  const inputs = [sidebarInput, catalogInput].filter((input): input is HTMLInputElement => Boolean(input));
  const navBody = document.getElementById('pc-nav-body');
  const navToggle = document.getElementById('pc-nav-toggle');
  const navGroups = [...document.querySelectorAll<HTMLDetailsElement>('[data-pc-group]')];
  const items = [...document.querySelectorAll<HTMLAnchorElement>('[data-pc-item]')].map((link) => ({
    link,
    row: link.parentElement!,
    keywords: link.dataset.pcKeywords || '',
    href: link.getAttribute('href')!,
  }));
  const cards = [...document.querySelectorAll<HTMLElement>('[data-catalog-item]')];
  const catalogGroups = [...document.querySelectorAll<HTMLElement>('[data-catalog-group]')].map((group) => ({
    group,
    cards: cards.filter((card) => card.closest('[data-catalog-group]') === group),
  }));
  const navRows = navGroups.map((group) => ({ group, rows: [...group.querySelectorAll('li')] }));
  const savedOpen = new Set<HTMLDetailsElement>();
  let query = '';
  let announceTimer: number | undefined;

  function setNavOpen(open: boolean) {
    navBody?.classList.toggle('is-open', open);
    navToggle?.setAttribute('aria-expanded', String(open));
    navToggle?.querySelector('.pc-nav-chev')?.classList.toggle('rotate-180', open);
  }
  navToggle?.addEventListener('click', () => setNavOpen(navToggle.getAttribute('aria-expanded') !== 'true'));

  function updateStatusText(matchCount: number, activeQuery: string) {
    const korean = document.documentElement.lang === 'ko';
    const count = document.getElementById('pc-catalog-count');
    if (count) {
      count.textContent = activeQuery
        ? korean
          ? `${matchCount}개 검색 결과`
          : `${matchCount} ${matchCount === 1 ? 'result' : 'results'}`
        : korean
          ? `${items.length}개 항목`
          : `${items.length} items`;
    }
    const navCount = document.getElementById('pc-search-count');
    if (navCount) {
      navCount.classList.toggle('hidden', !activeQuery);
      navCount.textContent = activeQuery
        ? korean
          ? `${matchCount}개 검색 결과`
          : `${matchCount} ${matchCount === 1 ? 'result' : 'results'}`
        : '';
    }
  }

  function filter(value: string, immediateAnnounce = false) {
    const nextQuery = value.trim().toLowerCase();
    if (!query && nextQuery) {
      savedOpen.clear();
      navGroups.filter((group) => group.open).forEach((group) => savedOpen.add(group));
    }
    const wasSearching = Boolean(query);
    query = nextQuery;
    inputs.forEach((input) => {
      if (input.value !== value) input.value = value;
    });
    const matches = new Set<string>();
    items.forEach((item) => {
      const match = !query || item.keywords.includes(query);
      item.row.hidden = !match;
      if (match) matches.add(item.href);
    });
    navRows.forEach(({ group, rows }) => {
      group.hidden = !rows.some((row) => !row.hidden);
      if (query) group.open = !group.hidden;
      else if (wasSearching) group.open = savedOpen.has(group);
    });
    cards.forEach((card) => {
      card.hidden = !matches.has(card.dataset.catalogItem!);
    });
    catalogGroups.forEach(({ group, cards: groupCards }) => {
      group.hidden = !groupCards.some((card) => !card.hidden);
    });
    document.getElementById('pc-noresults')?.classList.toggle('hidden', matches.size > 0 || !query);
    document.getElementById('pc-catalog-empty')?.classList.toggle('hidden', matches.size > 0 || !query);

    window.clearTimeout(announceTimer);
    if (immediateAnnounce || !query) {
      updateStatusText(matches.size, query);
    } else {
      announceTimer = window.setTimeout(() => updateStatusText(matches.size, query), 200);
    }
    return matches.size;
  }

  function focusFirstResult(input: HTMLInputElement) {
    const firstCardLink = cards
      .find((card) => !card.hidden)
      ?.querySelector<HTMLAnchorElement>('a.card-link');
    const firstNavLink = items.find((item) => !item.row.hidden)?.link;
    if (input === catalogInput && firstCardLink) {
      firstCardLink.focus();
    } else if (firstNavLink) {
      setNavOpen(true);
      firstNavLink.focus();
    } else {
      document.getElementById('pc-clear-search')?.focus();
    }
  }

  function syncLanguage() {
    inputs.forEach((input) => {
      input.placeholder =
        (document.documentElement.lang === 'ko' ? input.dataset.placeholderKo : input.dataset.placeholderEn) || '';
    });
    filter(catalogInput?.value || sidebarInput?.value || '', true);
  }

  inputs.forEach((input) => {
    const form = input.closest<HTMLFormElement>('form.pc-search-form');

    form?.addEventListener('submit', (event) => {
      event.preventDefault();
      if (input === sidebarInput && input.value.trim()) setNavOpen(true);
      const count = filter(input.value, true);
      if (query && count > 0) {
        focusFirstResult(input);
      } else if (query && count === 0) {
        document.getElementById('pc-clear-search')?.focus();
      }
    });

    input.addEventListener('input', () => {
      if (input === sidebarInput && input.value) setNavOpen(true);
      filter(input.value);
    });

    input.addEventListener('keydown', (event) => {
      // IME-safe handling (Korean/Japanese/Chinese composition confirmation + Safari WebKit keyCode 229 fallback).
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        filter('', true);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (form) form.requestSubmit();
        else {
          const count = filter(input.value, true);
          if (query && count > 0) focusFirstResult(input);
        }
      }
    });
  });

  document.getElementById('pc-clear-search')?.addEventListener('click', () => {
    filter('', true);
    (catalogInput || sidebarInput)?.focus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
    event.preventDefault();
    (catalogInput || sidebarInput)?.focus();
  });

  // Category links must recover their target after a search hides that section.
  document.addEventListener('click', (event) => {
    const link = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]');
    if (!link || !catalogInput) return;
    const destination = new URL(link.href);
    if (destination.pathname !== location.pathname) return;
    if (destination.hash === '#catalog' || catalogGroups.some(({ group }) => `#${group.id}` === destination.hash)) {
      filter('', true);
    }
  });

  document.addEventListener('pc-language-change', syncLanguage);
  syncLanguage();
  navBody?.closest('.site-sidebar')?.classList.add('is-enhanced');
}
