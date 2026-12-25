/** Every copy control on the site. A button names its source in one of three ways:
 *  commandfor (an element on the page), data-copy-text, or data-copy-url. */

type Outcome = 'copied' | 'clipboard-failed' | 'load-failed';

const MESSAGES: Record<Outcome | 'clipboard-failed-on-card', { en: string; ko: string }> = {
  copied: { en: 'Copied', ko: '복사했습니다' },
  'clipboard-failed': {
    en: 'Copy blocked by the browser. Select the text and copy it.',
    ko: '브라우저가 복사를 막았습니다. 직접 선택해 복사하세요.',
  },
  // A card shows no text to select; the entry page does.
  'clipboard-failed-on-card': {
    en: 'Copy blocked by the browser. Open the item to select the text.',
    ko: '브라우저가 복사를 막았습니다. 항목을 열어 직접 선택해 복사하세요.',
  },
  'load-failed': {
    en: 'File did not load. Check your connection and try again.',
    ko: '파일을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.',
  },
};

const timers = new WeakMap<HTMLButtonElement, number>();
const files = new Map<string, string>();
let lastAnnouncement = '';

function elementText(target: HTMLElement): string {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return target.value;
  // textContent keeps the exact bytes and still works while the element is hidden.
  if (target.hidden || target.matches('pre, code')) {
    // The highlighter drops a file's last newline; the file itself ends in one.
    return (target.textContent ?? '') + ('finalNewline' in target.dataset ? '\n' : '');
  }
  return target.innerText || target.textContent || '';
}

async function loadFile(url: string): Promise<string> {
  const cached = files.get(url);
  if (cached !== undefined) return cached;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const text = await response.text();
  files.set(url, text);
  return text;
}

function report(button: HTMLButtonElement, outcome: Outcome) {
  const ok = outcome === 'copied';
  const tip = button.parentElement?.querySelector<HTMLElement>('.pc-copy-tip') ?? null;
  const korean = document.documentElement.lang === 'ko';

  window.clearTimeout(timers.get(button));
  button.removeAttribute('data-copied');
  button.removeAttribute('data-failed');

  const onCard = outcome === 'clipboard-failed' && button.closest('.catalog-card');
  let message = MESSAGES[onCard ? 'clipboard-failed-on-card' : outcome][korean ? 'ko' : 'en'];
  const next = korean ? button.dataset.nextKo : button.dataset.nextEn;
  if (ok && next) message = `${message}. ${next}`;
  // VoiceOver skips identical consecutive announcements from the same live region.
  if (message === lastAnnouncement) message += '\u00A0';
  lastAnnouncement = message;

  if (tip) tip.textContent = '';
  button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
  requestAnimationFrame(() => {
    if (tip) tip.textContent = message;
  });
  timers.set(
    button,
    window.setTimeout(() => {
      button.removeAttribute('data-copied');
      button.removeAttribute('data-failed');
      if (tip) tip.textContent = '';
    }, ok && !next ? 2000 : 6000),
  );
}

async function copyText(text: string): Promise<Outcome> {
  if (!text.trim()) return 'clipboard-failed';
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'clipboard-failed';
  }
}

async function copyFile(url: string): Promise<Outcome> {
  const cached = files.get(url);
  if (cached !== undefined) return copyText(cached);

  let loaded = true;
  const text = loadFile(url).catch((error) => {
    loaded = false;
    throw error;
  });
  try {
    if (typeof ClipboardItem === 'undefined') {
      await navigator.clipboard.writeText(await text);
    } else {
      // Safari only allows the write inside the click, so hand it the pending file.
      const blob = text.then((value) => new Blob([value], { type: 'text/plain' }));
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
    }
    return 'copied';
  } catch {
    await text.catch(() => undefined);
    return loaded ? 'clipboard-failed' : 'load-failed';
  }
}

async function copyFrom(button: HTMLButtonElement, target?: HTMLElement | null) {
  if (button.getAttribute('aria-busy') === 'true') return;
  button.setAttribute('aria-busy', 'true');
  const { copyUrl, copyText: literal } = button.dataset;
  const outcome = copyUrl
    ? await copyFile(copyUrl)
    : await copyText(literal ?? (target ? elementText(target) : ''));
  button.removeAttribute('aria-busy');
  report(button, outcome);
}

export function initCopy() {
  // Native invoker commands do not bubble, so listen during capture.
  document.addEventListener(
    'command',
    (event) => {
      const { command, source } = event as Event & { command?: string; source?: Element | null };
      if (command !== '--copy' || !(source instanceof HTMLButtonElement)) return;
      if (event.target instanceof HTMLElement) void copyFrom(source, event.target);
    },
    true,
  );

  const hasInvokerCommands = 'CommandEvent' in window;
  document.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest<HTMLButtonElement>('button.pc-copy');
    if (!button) return;
    const targetId = button.getAttribute('commandfor');
    if (!targetId) void copyFrom(button);
    else if (!hasInvokerCommands) void copyFrom(button, document.getElementById(targetId));
  });
}
