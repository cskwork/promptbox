import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  codePlace,
  companionFiles,
  folderFrom,
  nextStep,
  parseFences,
  parseInstall,
  rawPath,
  saveCommand,
  selectPayload,
} from '../src/lib/payload.ts';

const SKILL = '---\nname: demo\ndescription: Does one thing.\n---\n\n# Demo\n\n```bash\necho hi\n```';
const skillBody = `\n## 한 줄\n\n설명\n\n\`\`\`bash\nnpm i\n\`\`\`\n\n\`\`\`\`markdown\n${SKILL}\n\`\`\`\`\n`;

test('a skill payload is the SKILL.md alone, without notes, fences or earlier snippets', () => {
  assert.deepEqual(selectPayload({ category: 'skills', slug: 'demo-entry', body: skillBody }), {
    filename: 'SKILL.md',
    lang: 'markdown',
    text: `${SKILL}\n`,
    skillName: 'demo',
  });
});

test('a skill with only frontmatter, or with no skill fence, has no payload', () => {
  const excerpt = '```yaml\n---\nname: jk\ndescription: CLI\n---\n```';
  assert.equal(selectPayload({ category: 'skills', slug: 'jk', body: excerpt }), null);
  assert.equal(selectPayload({ category: 'skills', slug: 'x', body: '```bash\nls\n```' }), null);
});

test('a skill name that is not a plain folder name falls back to the slug', () => {
  const body = '```markdown\n---\nname: "a; rm -rf ~"\ndescription: x\n---\nbody\n```';
  assert.equal(selectPayload({ category: 'skills', slug: 'safe', body })?.skillName, 'safe');
});

test('configs take their file name from target_file and ignore shell snippets', () => {
  const body = '```bash\ncurl something-very-long-that-is-not-the-config\n```\n```markdown\n# Rules\n```';
  const payload = selectPayload({ category: 'configs', slug: 'c', body, targetFile: '~/.agents/AGENTS.md → ~/.claude/CLAUDE.md' });
  assert.equal(payload?.filename, 'AGENTS.md');
  assert.equal(payload?.text, '# Rules\n');
  assert.equal(selectPayload({ category: 'configs', slug: 'c', body }), null);
});

test('prompts hand over their largest block; other categories have no single file', () => {
  const body = '```text\nshort\n```\n```text\nthe real prompt\n```';
  assert.equal(selectPayload({ category: 'prompts', slug: 'p', body })?.text, 'the real prompt\n');
  assert.equal(selectPayload({ category: 'tools', slug: 't', body }), null);
});

test('fences follow CommonMark closing rules and accept CRLF', () => {
  assert.equal(parseFences('````md\r\n```js\r\na\r\n```\r\n````\r\n')[0].text, '```js\na\n```');
  assert.equal(parseFences('~~~\n```\n~~~')[0].text, '```');
  assert.equal(parseFences('```md\ntext.```')[0].closed, false);
});

test('companion files are listed once, without web links', () => {
  const text = '[a](references/a.md) `references/a.md` [t](tests.md#x) `scripts/run.sh` [w](https://x.dev/readme.md)';
  assert.deepEqual(companionFiles({ filename: 'SKILL.md', lang: 'markdown', text }), { paths: ['references/a.md', 'scripts/run.sh', 'tests.md'], count: 3 });
});

test('only values that run as typed count as install commands', () => {
  const kinds = {
    command: [
      'brew install asc',
      'git clone u && ln -s "$(pwd)/x" ~/y',
      'curl -fsSL https://x.sh | bash',
      'git clone https://x.dev/y && cd y && ./install.sh',
    ],
    template: [
      'git clone https://x.dev/kit ~/kit && cd <project> && ~/kit/init.sh',
      'git clone https://x.dev/y && cd y && ./install.sh /path/to/your/project',
      'npx skills@latest add ./prompter',
      'npx @x/cli export-svg input.hwp --out output/',
    ],
    directions: [
      'https://aside.com/download 에서 다운로드',
      '/plugin install x@y',
      'npx skills add a/b (Claude Code) — 본문 참조',
      'git clone https://x.dev/y and link skills/z into your agent',
    ],
  };
  for (const [kind, values] of Object.entries(kinds)) {
    for (const value of values) assert.deepEqual(parseInstall(value), { kind, text: value });
  }
});

test('a trailing comment becomes a note, because zsh would run it as arguments', () => {
  assert.deepEqual(parseInstall('curl -fsSL https://x.sh | bash   # 또는 brew install x'), {
    kind: 'command',
    text: 'curl -fsSL https://x.sh | bash',
    note: '또는 brew install x',
  });
  assert.equal(parseInstall('git clone https://x.dev/y#main').text, 'git clone https://x.dev/y#main');
});

test('the save command creates the skill folder before writing into it', () => {
  assert.equal(
    saveCommand('https://x.dev/raw/skills/demo/SKILL.md', '~/.claude/skills', 'demo'),
    'mkdir -p ~/.claude/skills/demo && curl -fsSL https://x.dev/raw/skills/demo/SKILL.md -o ~/.claude/skills/demo/SKILL.md',
  );
  assert.equal(rawPath('skills', 's', { filename: 'SKILL.md', lang: 'markdown', text: '' }), 'raw/skills/s/SKILL.md');
});

test('after copying, the reader is told where that file goes', () => {
  const skill = selectPayload({ category: 'skills', slug: 'demo', body: skillBody })!;
  assert.match(nextStep(skill).ko, /^~\/\.claude\/skills\/demo\/SKILL\.md /);
  const prompt = selectPayload({ category: 'prompts', slug: 'p', body: '```text\nhi\n```' })!;
  assert.match(nextStep(prompt).ko, /채팅창/);
  assert.match(nextStep(prompt, { pasteInto: 'coding-agent' }).ko, /코딩 에이전트/);
});

test('a skill that needs other files is not described as ready to save', () => {
  const payload = { filename: 'SKILL.md', lang: 'markdown', skillName: 'demo', text: '[t](tests.md) [m](../../references/m.md)\n' };
  for (const [folder, wanted] of [['install', /설치 명령/], ['source', /원본 저장소/], [null, /들어 있지 않습니다/]] as const) {
    const { en, ko } = nextStep(payload, { folder });
    assert.match(ko, /다른 파일 2개도 필요합니다/);
    assert.match(ko, wanted);
    assert.match(en, /also needs 2 other files/);
    assert.doesNotMatch(en + ko, /Save it|저장하세요/);
  }
});

test('only commands that fetch the whole folder are offered for missing files', () => {
  const from = (install: string, source: string | null = 'https://x.dev') => folderFrom(parseInstall(install), source);
  assert.equal(from('npx skills add https://github.com/a/b --skill tdd'), 'install');
  assert.equal(from('git clone https://github.com/a/b ~/.claude/skills/b'), 'install');
  assert.equal(from('npx shadcn@latest add @canvas-ui/liquid-react'), 'source');
  assert.equal(from('npx skills@latest add ./prompter'), 'source');
  assert.equal(from('폴더를 복사', null), null);
});

const companions = (text: string) => companionFiles({ filename: 'SKILL.md', lang: 'markdown', skillName: 'my-skill', text });

test('files run by an interpreter or linked from a parent folder count as companions', () => {
  const text = 'bash scripts/gen.sh x\n[a](../../references/a.md) `templates/<preset>.json` docs/agents/x.md';
  assert.deepEqual(companions(text), { paths: ['scripts/gen.sh', 'references/a.md', 'templates/<preset>.json'], count: null });
  assert.deepEqual(companions('copy from `templates/<preset>.json`'), { paths: ['templates/<preset>.json'], count: null });
});

test('a linked folder, a module or a script in the skill folder is a companion too', () => {
  assert.deepEqual(companions('see [`references/map/`](references/map/)'), { paths: ['references/map/'], count: null });
  assert.deepEqual(companions('python -m scripts.report out'), { paths: ['scripts/'], count: null });
  assert.deepEqual(companions('python <skill-path>/viewer/page.py'), { paths: ['viewer/page.py'], count: 1 });
  assert.deepEqual(companions('./my-skill/install.sh ~/app'), { paths: ['install.sh'], count: null });
  // A named file settles its folder.
  assert.deepEqual(companions('`scripts/a.py` python3 -m scripts.a'), { paths: ['scripts/a.py'], count: 1 });
  // The reader's own files, the skill itself and Python's modules are not missing.
  for (const own of ['`./assets/`', '`docs/agents/x.md`', './other/install.sh', '<skill-path>/SKILL.md', '<skill-name>-workspace/a.json', 'python3 -m venv .venv', '[t](link)']) {
    assert.deepEqual(companions(own), { paths: [], count: 0 }, own);
  }
});

test('the copy message gives no file count when the skill does not settle it', () => {
  const { en, ko } = nextStep({ filename: 'SKILL.md', lang: 'markdown', skillName: 'demo', text: '[m](references/map/)' }, { folder: 'source' });
  assert.equal(ko, '이 스킬에는 다른 파일도 필요합니다. 원본 저장소에서 폴더 전체를 받으세요.');
  assert.match(en, /^This skill also needs other files\. /);
});

test('a code block names its place only when the entry supports it', () => {
  const place = (body: string) => codePlace(parseFences(body)[0])?.en ?? null;
  const mcp = '```json\n{ "mcpServers": {} }\n```';
  assert.equal(place(mcp), 'Add to .mcp.json or ~/.claude.json (Claude Code)');
  assert.equal(place(`## Claude Desktop (\`claude_desktop_config.json\`)\n\n${mcp}`), 'Add to claude_desktop_config.json');
  assert.equal(place(`## Old (\`a.json\`)\n\n## New\n\n${mcp}`), 'Add to .mcp.json or ~/.claude.json (Claude Code)');
  assert.equal(place('```bash\n# install\nbrew install x\n```'), 'Run in a terminal');
  assert.equal(place('```bash\n# in Claude\n/plugin install x\n```'), 'Type in your coding agent');
  assert.equal(place('4. **`.husky/pre-commit` 작성** — 셔뱅 불필요\n```sh\nnpx lint-staged\n```'), 'Save in .husky/pre-commit');
  assert.equal(place('```bash\n# shared\nBASE_URL="x"\n```'), null);
  assert.equal(place('```json\n{ "plugin": [] }\n```'), null);
});
