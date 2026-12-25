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
  /** Headline and last line of prose above the block; they often name its file. */
  heading: string;
  intro: string;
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
  let heading = '';
  let intro = '';
  const close = (block: NonNullable<typeof open>, closed: boolean) =>
    fences.push({ lang: block.lang, text: block.lines.join('\n'), closed, heading, intro });

  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (!open) {
      if (match) open = { marker: match[1], lang: match[2].trim().split(/\s+/)[0], lines: [] };
      else if (/^#{1,6}\s/.test(line)) [heading, intro] = [line, ''];
      else if (line.trim()) intro = line;
    } else if (match && match[1].startsWith(open.marker) && !match[2].trim()) {
      close(open, true);
      open = null;
      intro = '';
    } else {
      open.lines.push(line);
    }
  }
  if (open) close(open, false);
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

export interface Companions {
  /** Files, or a `folder/` or `<name>` pattern when the payload names nothing more exact. */
  paths: string[];
  /** How many files that is, or null when the payload does not settle it. */
  count: number | null;
}

/** What the payload tells the agent to open or run next to it. None of it is
 *  part of the copy, so the page has to say so. */
export function companionFiles({ text, skillName }: Payload): Companions {
  const folder = String.raw`(?:references?|scripts|agents|templates|assets|examples)`;
  const ownFolder = `(?:<[\\w-]*skill[\\w-]*>${skillName ? `|\\./${skillName.replaceAll('.', '\\.')}` : ''})`;
  const patterns = [
    // Linked, in backticks, or run by an interpreter.
    new RegExp(String.raw`(?:\]\(|\x60|\b(?:bash|sh|node|python3?)\s+)(?:\.\.?\/)*(${folder}\/[\w./<>-]*\.\w+)`, 'g'),
    /\]\((?:\.\/)?([\w][\w./-]*\.(?:md|py|sh|js|mjs|ts|json|ya?ml))(?:#[^)]*)?\)/g,
    // Reached through the skill's own folder: <skill-dir>/scripts/run.sh, ./my-skill/install.sh.
    new RegExp(String.raw`(?<![\w/])${ownFolder}\/((?:[\w-]+\/)*[\w-]+\.\w+)`, 'g'),
    // A linked folder. In backticks it may as well be one in the reader's project.
    new RegExp(String.raw`\]\((?:\.\.?\/)*(${folder}\/(?:[\w.-]+\/)*)\)`, 'g'),
  ];
  const found = new Set(patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[1])));
  // `python -m scripts.x` runs a package, so the whole folder has to be there.
  for (const [, name] of text.matchAll(new RegExp(String.raw`\bpython3?\s+-m\s+(${folder})\.\w`, 'g'))) found.add(`${name}/`);
  found.delete('SKILL.md');

  const exact = [...found].filter((path) => !/<|\/$/.test(path));
  // A folder or pattern adds nothing once a file inside it is named.
  const loose = [...found].filter((path) => !exact.includes(path) && !exact.some((file) => file.startsWith(path.replace(/<.*$/, ''))));
  // An installer copies files that the payload does not list either.
  const settled = !loose.length && !exact.some((path) => /^install\.\w+$/.test(path));
  return { paths: [...exact, ...loose], count: settled ? exact.length : null };
}

export const SKILL_HOMES = [
  { agent: 'Claude Code', dir: '~/.claude/skills' },
  { agent: 'Codex', dir: '~/.codex/skills' },
] as const;

export function saveCommand(rawUrl: string, home: string, skillName: string): string {
  return `mkdir -p ${home}/${skillName} && curl -fsSL ${rawUrl} -o ${skillPath(home, skillName)}`;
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

export interface Bilingual { en: string; ko: string }

export const skillPath = (home: string, skillName: string) => `${home}/${skillName}/SKILL.md`;

/** How a reader gets the files a copy leaves out, or null when the entry does not say. */
export type FolderFrom = 'install' | 'source' | null;

export function folderFrom(install: Install | null, source: string | null): FolderFrom {
  // Only these fetch every file; `npx shadcn add`, for one, installs something else.
  if (install?.kind === 'command' && /^(?:git clone|npx skills(?:@\S+)? add)\s/.test(install.text)) return 'install';
  return source ? 'source' : null;
}

/** What to do with the clipboard after copying the file. */
export function nextStep(
  payload: Payload,
  { pasteInto, folder = null }: { pasteInto?: 'chat' | 'coding-agent'; folder?: FolderFrom } = {},
): Bilingual {
  if (payload.skillName) {
    const { paths, count } = companionFiles(payload);
    if (paths.length) {
      // Saving SKILL.md alone would install a skill that points at files it does not have.
      const how = {
        install: { en: 'Get the whole folder with the install command on the item’s page.', ko: '상세 화면의 설치 명령으로 폴더 전체를 받으세요.' },
        source: { en: 'Get the whole folder from the original source.', ko: '원본 저장소에서 폴더 전체를 받으세요.' },
        none: { en: 'This item does not include them.', ko: '이 항목에는 들어 있지 않습니다.' },
      }[folder ?? 'none'];
      return {
        en: `This skill also needs ${count ? `${count} ` : ''}other ${count === 1 ? 'file' : 'files'}. ${how.en}`,
        ko: `이 스킬에는 다른 파일${count ? ` ${count}개` : ''}도 필요합니다. ${how.ko}`,
      };
    }
    const path = skillPath(SKILL_HOMES[0].dir, payload.skillName);
    return { en: `Save it as ${path}.`, ko: `${path} 파일로 저장하세요.` };
  }
  if (payload.lang === 'text') {
    return pasteInto === 'coding-agent'
      ? { en: 'Paste it into your coding agent.', ko: '코딩 에이전트에 붙여 넣으세요.' }
      : { en: 'Paste it into an AI chat.', ko: 'AI 채팅창에 붙여 넣으세요.' };
  }
  return { en: `Save it as ${payload.filename}.`, ko: `${payload.filename} 파일로 저장하세요.` };
}

/** Where a code block goes, or null when nothing in the entry says so. */
export function codePlace({ lang, text, heading, intro }: Pick<Fence, 'lang' | 'text' | 'heading' | 'intro'>): Bilingual | null {
  if (lang === 'json') {
    const fallback = /"mcpServers"\s*:/.test(text)
      ? ['.mcp.json', '~/.claude.json']
      : /^\s*"hooks"\s*:/m.test(text)
        ? ['.claude/settings.json', '~/.claude/settings.json']
        : null;
    if (!fallback) return null;
    const named = [intro, heading]
      .map((line) => [...line.matchAll(/`([^`\s]+\.json)`/g)].map((match) => match[1]))
      .find((names) => names.length > 0);
    // Without a name in the notes, these are the files Claude Code reads.
    const agent = named ? '' : ' (Claude Code)';
    const files = named ?? fallback;
    return { en: `Add to ${files.join(' or ')}${agent}`, ko: `설정 파일에 추가: ${files.join(' 또는 ')}${agent}` };
  }
  if (!['bash', 'sh', 'powershell'].includes(lang)) return null;
  // "`.husky/pre-commit` 작성" above a block: the lines belong in that file.
  const written = intro.match(/`([^`\s]*[./][^`\s]*)`\**\s*작성/)?.[1];
  if (written) return { en: `Save in ${written}`, ko: `파일에 저장: ${written}` };
  const first = text.split('\n').find((line) => line.trim() && !line.trim().startsWith('#'))?.trim() ?? '';
  // Variable files and excerpts of a script are not commands to run.
  if (!first || (lang !== 'powershell' && /^[A-Z_]+=/.test(first))) return null;
  if (/^\/[a-z]/.test(first)) return { en: 'Type in your coding agent', ko: '코딩 에이전트에 입력' };
  if (lang === 'powershell') return { en: 'Run in PowerShell', ko: 'PowerShell에서 실행' };
  return { en: 'Run in a terminal', ko: '터미널에서 실행' };
}
