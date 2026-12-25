import { defineCollection, z } from "astro:content";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const baseFields = {
  title: z.string(),
  title_en: z.string().optional(),
  summary: z.string(),
  summary_en: z.string(),
  tags: z.array(z.string()).default([]),
  source: z.string().url().optional(),
  author: z.string().optional(),
  license: z.string().optional(),
  order: z.number().default(100),
  hidden: z.boolean().default(false),
  // Raw URL of the upstream file this entry's fenced payload copies verbatim.
  // `npm run check:mirrors` fails when the copy drifts from it.
  mirror_of: z.string().url().optional(),
};

const prompts = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    use_case: z.string().optional(),
    use_case_en: z.string().optional(),
    // Most prompts work in any AI chat; a setup prompt needs an agent that can run commands.
    paste_into: z.enum(["chat", "coding-agent"]).default("chat"),
  }),
});

const skills = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    trigger: z.string().optional(),
    install: z.string().optional(),
  }),
});

const configs = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    target_file: z.string().optional(),
    tools: z.array(z.string()).default([]),
  }),
});

const mcps = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    server_name: z.string().optional(),
    transport: z.enum(["stdio", "sse", "http"]).optional(),
  }),
});

const plugins = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    harnesses: z.array(z.string()).default([]),
    install: z.string().optional(),
  }),
});

const hooks = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    event: z.string().optional(),
    matcher: z.string().optional(),
    scope: z.enum(["project", "global", "both"]).optional(),
    deps: z.array(z.string()).default([]),
    install: z.string().optional(),
  }),
});

const harnesses = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    base_agent: z.string().optional(),
    base_agent_en: z.string().optional(),
    languages: z.array(z.string()).default([]),
    platforms: z.array(z.string()).default([]),
    install: z.string().optional(),
  }),
});

const tools = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    languages: z.array(z.string()).default([]),
    platforms: z.array(z.string()).default([]),
    install: z.string().optional(),
  }),
});

const apps = defineCollection({
  type: "content",
  schema: z.object({
    ...baseFields,
    languages: z.array(z.string()).default([]),
    platforms: z.array(z.string()).default([]),
    install: z.string().optional(),
  }),
});

// Optional full-body translations. These support language parity without
// turning translations into navigable top-level categories.
const translations = defineCollection({
  type: "content",
  schema: z.object({
    language: z.enum(["en"]),
    target: z.string(),
  }),
});

export const collections = {
  prompts,
  skills,
  configs,
  mcps,
  plugins,
  hooks,
  harnesses,
  tools,
  apps,
  translations,
};

/**
 * Canonical display order (home + sidebar both follow this).
 * Keep in sync with COLLECTIONS arrays in pages/layouts.
 */
export const CATEGORY_ORDER = [
  "prompts",
  "skills",
  "plugins",
  "harnesses",
  "hooks",
  "configs",
  "mcps",
  "tools",
  "apps",
] as const;

export type CategoryKey = (typeof CATEGORY_ORDER)[number];

interface CategoryMeta {
  /** Korean label (primary) */
  label: string;
  /** English label (caption) */
  label_en: string;
  /** One-line, beginner-friendly Korean explainer — "what is this category" */
  blurb: string;
  /** English mirror of blurb */
  blurb_en: string;
  /** icon key resolved by CategoryIcon.astro */
  icon: string;
  /** hue key resolved to a `.cat-*` class (see global.css) for wayfinding tint */
  hue: CategoryKey;
}

export const CATEGORY_META: Record<CategoryKey, CategoryMeta> = {
  prompts: {
    label: "프롬프트",
    label_en: "Prompts",
    blurb: "AI 채팅창에 붙여 넣으면 바로 쓸 수 있는 글입니다. 따로 설치하지 않습니다.",
    blurb_en:
      "Text you paste into an AI chat. There is nothing to install.",
    icon: "prompt",
    hue: "prompts",
  },
  skills: {
    label: "스킬",
    label_en: "Skills",
    blurb: "코딩 에이전트에게 작업 방법을 알려 주는 파일(SKILL.md)입니다. 컴퓨터의 스킬 폴더에 저장해 씁니다.",
    blurb_en:
      "Files (SKILL.md) that teach a coding agent one task. You save them in the agent’s skills folder.",
    icon: "skill",
    hue: "skills",
  },
  plugins: {
    label: "플러그인",
    label_en: "Plugins",
    blurb: "여러 스킬과 명령을 묶은 꾸러미입니다. 코딩 에이전트에 한 번에 설치합니다.",
    blurb_en:
      "Bundles of skills and commands. You install them into a coding agent in one go.",
    icon: "plugin",
    hue: "plugins",
  },
  harnesses: {
    label: "하네스",
    label_en: "Harnesses",
    blurb: "코딩 에이전트 프로그램, 또는 에이전트의 작업 순서를 잡아 주는 도구입니다. 터미널에서 설치합니다.",
    blurb_en:
      "The coding agent itself, or a tool that sets the order it works in. You install it from a terminal.",
    icon: "harness",
    hue: "harnesses",
  },
  hooks: {
    label: "훅",
    label_en: "Hooks",
    blurb: "코딩 에이전트가 명령을 실행하기 직전이나 직후에 자동으로 도는 스크립트입니다. 위험한 git 명령을 막을 때 씁니다.",
    blurb_en:
      "Scripts that run just before or after an agent’s command, for example to stop a dangerous git command.",
    icon: "hook",
    hue: "hooks",
  },
  configs: {
    label: "설정 파일",
    label_en: "Configs",
    blurb: "코딩 에이전트가 시작할 때 읽는 작업 규칙 파일(CLAUDE.md, AGENTS.md)입니다. 정해진 위치에 저장합니다.",
    blurb_en:
      "Rule files an agent reads at startup (CLAUDE.md, AGENTS.md). You save them in a fixed location.",
    icon: "config",
    hue: "configs",
  },
  mcps: {
    label: "MCP",
    label_en: "MCP",
    blurb: "코딩 에이전트를 외부 도구나 데이터에 연결하는 MCP 서버입니다. 에이전트의 설정 파일에 추가합니다.",
    blurb_en:
      "MCP servers that connect an agent to outside tools and data. You add them to the agent’s config file.",
    icon: "mcp",
    hue: "mcps",
  },
  tools: {
    label: "도구",
    label_en: "Tools",
    blurb: "컴퓨터에 설치해 코딩 에이전트와 함께 쓰는 명령줄 도구와 앱입니다.",
    blurb_en:
      "Command-line tools and apps you install and use alongside a coding agent.",
    icon: "tool",
    hue: "tools",
  },
  apps: {
    label: "오픈소스 앱",
    label_en: "Apps",
    blurb: "직접 설치하거나 서버에 올려 쓰는 오픈소스 앱입니다. 위키, 프로젝트 관리, 회의록, 디자인 도구 등이 있습니다.",
    blurb_en:
      "Open-source apps you install or host yourself: wikis, project management, meeting notes, design editors.",
    icon: "app",
    hue: "apps",
  },
};

// Module-load cross-category slug uniqueness check (spec R1–R4).
// SYNCHRONOUS on purpose: a synchronous throw aborts module evaluation, which
// deterministically fails `astro build`/`astro dev`. (An async IIFE would only
// crash via Node's unhandled-rejection default — a race, not a contract.)
// Resolves content root from this module's location (cwd-independent;
// fileURLToPath handles spaces/non-ASCII where URL.pathname would not).
// Skip translations/ (spec R3). No recursion or frontmatter read (names-only).
// Upgrade path: add recursive walk + relative-path keys if nested entries appear.
{
  const contentRoot = resolve(fileURLToPath(new URL(".", import.meta.url)));
  const slugDups = new Map<string, Array<{ category: string; path: string }>>();

  // Walk top-level directories, skip translations/
  const entries = readdirSync(contentRoot, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === "translations") continue;

    const categoryPath = resolve(contentRoot, entry.name);
    const categoryEntries = readdirSync(categoryPath, {
      withFileTypes: true,
    });

    // Collect .md and .mdx files (spec R4)
    for (const file of categoryEntries) {
      if (!file.isFile()) continue;
      if (!file.name.endsWith(".md") && !file.name.endsWith(".mdx")) continue;

      // Key = lowercased basename minus extension (spec Data shapes §5)
      const key = file.name.replace(/\.(md|mdx)$/, "").toLowerCase();
      const filePath = `src/content/${entry.name}/${file.name}`;

      const sources = slugDups.get(key) ?? [];
      sources.push({ category: entry.name, path: filePath });
      slugDups.set(key, sources);
    }
  }

  // Check for duplicates (spec R1 error contract)
  for (const [slug, sources] of slugDups) {
    if (sources.length >= 2) {
      const categoryList = sources
        .map((s) => `${s.category} (${s.path})`)
        .join(", ");
      throw new Error(
        `Duplicate slug "${slug}" across categories: ${categoryList}. ` +
          "Slugs are unique across categories — move rather than copy (promptbox AGENTS.md).",
      );
    }
  }
}
