/**
 * Payload rules: which part of a catalogue entry is the file a reader takes away.
 *
 * An entry's Markdown body mixes curator notes with fenced code. For a skill,
 * a config or a prompt, exactly one of those fences is the deliverable; saving
 * the whole body instead yields a SKILL.md no agent can load. Pure functions
 * only: the site, the raw endpoint and scripts/check-mirrors.mjs all share them.
 */

export interface Fence {
  lang: string;
  /** Fence content without the final newline (matches mdast `code.value`). */
  text: string;
  closed: boolean;
}

export interface Payload {
  filename: string;
  lang: string;
  /** Exact file content, ending in one newline. */
  text: string;
  /** Skill directory name; only skills are installed into a folder of their own. */
  skillName?: string;
}

export interface PayloadInput {
  category: string;
  slug: string;
  body: string;
  targetFile?: string;
}

/** Top-level fenced blocks, using CommonMark's rule that a fence closes on the
 *  same character repeated at least as many times. */
export function parseFences(markdown: string): Fence[] {
  const fences: Fence[] = [];
  let open: { marker: string; lang: string; lines: string[] } | null = null;

  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (!open) {
      if (match) open = { marker: match[1], lang: match[2].trim().split(/\s+/)[0], lines: [] };
    } else if (match && match[1].startsWith(open.marker) && !match[2].trim()) {
      fences.push({ lang: open.lang, text: open.lines.join('\n'), closed: true });
      open = null;
    } else {
      open.lines.push(line);
    }
  }
  if (open) fences.push({ lang: open.lang, text: open.lines.join('\n'), closed: false });
  return fences;
}

function frontmatter(text: string): { fields: string; body: string } | null {
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n([\s\S]*))?$/);
  return match ? { fields: match[1], body: match[2] ?? '' } : null;
}

function skillPayload(fences: Fence[], slug: string): Payload | null {
  for (const fence of fences) {
    const parsed = frontmatter(fence.text);
    // Frontmatter with nothing after it is an excerpt, not a usable SKILL.md.
    if (!parsed?.body.trim() || !/^description:/m.test(parsed.fields)) continue;
    const name = parsed.fields.match(/^name:\s*["']?([^"'\n]+?)["']?\s*$/m)?.[1];
    if (!name) continue;
    return {
      filename: 'SKILL.md',
      lang: 'markdown',
      text: `${fence.text}\n`,
      // The name lands in a shell command, so accept only a plain folder name.
      skillName: /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) ? name : slug,
    };
  }
  return null;
}

const largest = (fences: Fence[]) =>
  fences.reduce<Fence | null>((best, f) => (!best || f.text.length > best.text.length ? f : best), null);

export function selectPayload({ category, slug, body, targetFile }: PayloadInput): Payload | null {
  const fences = parseFences(body);
  if (category === 'skills') return skillPayload(fences, slug);

  if (category === 'configs') {
    const fence = largest(fences.filter((f) => f.lang === 'markdown'));
    const filename = targetFile?.match(/[\w.-]+\.md\b/)?.[0];
    return fence && filename ? { filename, lang: 'markdown', text: `${fence.text}\n` } : null;
  }

  if (category === 'prompts') {
    const fence = largest(fences);
    return fence ? { filename: `${slug}.txt`, lang: 'text', text: `${fence.text}\n` } : null;
  }
  return null;
}

/** Site-relative path of the plain file, e.g. `raw/skills/tdd/SKILL.md`. */
export const rawPath = (category: string, slug: string, payload: Payload) =>
  `raw/${category}/${slug}/${payload.filename}`;

/** Relative files the payload tells the agent to open. They are not part of the
 *  copy, so the page has to say so. */
export function companionFiles(payload: Payload): string[] {
  const found = new Set<string>();
  const inFolder = /(?:\]\(|`)(?:\.\/)?((?:references?|scripts|agents|templates|assets|examples)\/[\w./-]*\.\w+)/g;
  const linked = /\]\((?:\.\/)?([\w][\w./-]*\.(?:md|py|sh|js|mjs|ts|json|ya?ml))(?:#[^)]*)?\)/g;
  for (const pattern of [inFolder, linked]) {
    for (const match of payload.text.matchAll(pattern)) found.add(match[1]);
  }
  return [...found];
}

export const SKILL_HOMES = [
  { agent: 'Claude Code', dir: '~/.claude/skills' },
  { agent: 'Codex', dir: '~/.codex/skills' },
] as const;

export function saveCommand(rawUrl: string, home: string, skillName: string): string {
  const dir = `${home}/${skillName}`;
  return `mkdir -p ${dir} && curl -fsSL ${rawUrl} -o ${dir}/SKILL.md`;
}

export interface Install {
  /** `command` runs as typed, `template` needs the reader's own path filled in
   *  first, `directions` is prose. Only a command may sit behind a copy button. */
  kind: 'command' | 'template' | 'directions';
  text: string;
  /** The author's trailing comment, kept apart because zsh, the macOS default,
   *  passes a pasted `# comment` to the command as arguments. */
  note?: string;
}

// <project>, /path/to/your/project and input.hwp stand for something only the reader has.
const PLACEHOLDER = /<\w[^<>]*>|\/path\/to\/|\binput\.\w+/;

export function parseInstall(install: string): Install {
  const [, text, note] = install.trim().match(/^(.*?)(?:\s+#\s*(.*))?$/s)!;
  const isShell =
    /^(npm|npx|bunx|brew|curl|git|pip|pipx|uv|docker|claude)\s/.test(text) &&
    // Non-ASCII text, "(for agent X)" or "… and link it" mark directions, not a command.
    !/[^\x20-\x7e]|\s\(|\sand\s/.test(text);
  if (!isShell) return { kind: 'directions', text: install };
  // ./x exists only when the command itself first enters the folder that holds it.
  const needsLocalFile = /\s\.\//.test(text) && !/\bcd\s/.test(text);
  return {
    kind: needsLocalFile || PLACEHOLDER.test(text) ? 'template' : 'command',
    text,
    ...(note && { note }),
  };
}
