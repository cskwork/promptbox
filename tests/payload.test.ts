import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  companionFiles,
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
  assert.deepEqual(companionFiles({ filename: 'SKILL.md', lang: 'markdown', text }), ['references/a.md', 'scripts/run.sh', 'tests.md']);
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
