/** Guards the real catalogue: a broken fence silently corrupts what readers copy. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EMPTY_FILTER, search } from '../src/lib/catalog-query.ts';
import { SUGGESTED_SEARCHES } from '../src/lib/search-terms.ts';
import { companionFiles, parseFences, parseInstall, selectPayload } from '../src/lib/payload.ts';

const root = new URL('../src/content/', import.meta.url);
const entries = readdirSync(root, { withFileTypes: true })
  .filter((dir) => dir.isDirectory() && dir.name !== 'translations')
  .flatMap(({ name: category }) =>
    readdirSync(new URL(`${category}/`, root))
      .filter((file) => file.endsWith('.md'))
      .map((file) => {
        const source = readFileSync(new URL(`${category}/${file}`, root), 'utf8');
        const [, fields, body] = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)!;
        return { path: `${category}/${file}`, category, slug: file.slice(0, -3), fields, body };
      }),
  );

test('every fenced block is closed', () => {
  const broken = entries.filter(({ body }) => parseFences(body).some((fence) => !fence.closed));
  assert.deepEqual(broken.map((entry) => entry.path), []);
});

test('no payload is cut short by a code block inside it', () => {
  const cut = entries.filter((entry) => {
    const payload = selectPayload({ ...entry, targetFile: entry.fields.match(/^target_file:\s*(.*)$/m)?.[1] });
    // An inner block left open means its closing fence ended the outer one.
    return payload && parseFences(payload.text).some((fence) => !fence.closed);
  });
  assert.deepEqual(cut.map((entry) => entry.path), []);
});

test('every install value offered for copying is one valid shell command without leftovers', () => {
  const commands = entries.flatMap(({ path, fields }) => {
    const raw = fields.match(/^install:\s*(.+)$/m)?.[1].trim();
    if (!raw) return [];
    const value = raw.startsWith('"') ? JSON.parse(raw) : raw.replace(/^'(.*)'$/, '$1');
    const install = parseInstall(value);
    return install.kind === 'command' ? [{ path, text: install.text }] : [];
  });
  assert.ok(commands.length > 50);
  const broken = commands.filter(
    ({ text }) => /\s#|<|\/path\/|\.\.\.|\byour\b/i.test(text) || spawnSync('sh', ['-n', '-c', text]).status !== 0,
  );
  assert.deepEqual(broken, []);
});

const field = (fields: string, name: string) =>
  fields.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))?.[1].trim().replace(/^(["'])(.*)\1$/, '$2') ?? '';
const records = entries
  .filter(({ fields }) => field(fields, 'hidden') !== 'true')
  .map(({ path, category, slug, fields }) => ({
    id: path,
    category,
    title: [field(fields, 'title'), field(fields, 'title_en'), slug].join(' '),
    tags: field(fields, 'tags').slice(1, -1).split(/,\s*/),
    text: ['summary', 'summary_en', 'trigger', 'use_case'].map((name) => field(fields, name)).join(' '),
  }));
const find = (query: string) => search(records, { ...EMPTY_FILTER, query }).map((record) => record.id);

test('everyday Korean searches reach the entry made for that task', () => {
  assert.equal(find('코드 리뷰')[0], 'skills/code-review.md');
  assert.deepEqual(new Set(find('코드 리뷰')), new Set(find('code review')));
  for (const [query, wanted] of [
    ['글쓰기', 'prompts/blog-writing.md'],
    ['글쓰기', 'skills/humanizer.md'],
    ['마케팅', 'prompts/promo-copy.md'],
    ['블로그', 'prompts/blog-writing.md'],
    ['이메일', 'prompts/work-email.md'],
    ['회의록', 'prompts/transcription-cleanup.md'],
    ['테스트', 'skills/tdd.md'],
    ['디버깅', 'skills/diagnosing-bugs.md'],
  ]) {
    assert.ok(find(query).includes(wanted), `${query} -> ${wanted}`);
  }
  assert.match(find('글쓰기')[0], /^prompts\//);
});

test('the skills shown as "copy SKILL.md and save it" need no other file', () => {
  const taught = ['src/components/Hero.astro', 'README.md'].flatMap((path) =>
    [...readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').matchAll(/~\/\.claude\/skills\/([\w-]+)\//g)].map((match) => match[1]),
  );
  assert.ok(taught.length > 0);
  for (const slug of new Set(taught)) {
    const entry = entries.find((candidate) => candidate.path === `skills/${slug}.md`)!;
    assert.deepEqual(companionFiles(selectPayload(entry)!).paths, [], slug);
  }
});

test('skills that point to other files are recognised, and only by files of their own', () => {
  const companions = (slug: string) => companionFiles(selectPayload(entries.find((entry) => entry.path === `skills/${slug}.md`)!)!);
  assert.deepEqual(companions('create-verification-skill'), { paths: ['references/feature-map-example/'], count: null });
  assert.deepEqual(companions('skill-creator'), { paths: ['eval-viewer/generate_review.py', 'scripts/'], count: null });
  assert.deepEqual(companions('ssh-llm-connect'), { paths: ['install.sh'], count: null });
  assert.deepEqual(companions('claude-code-announcements'), { paths: ['templates/<preset>.json'], count: null });
  assert.equal(companions('tdd').count, 5);
  // teach writes ./assets/ and setup-matt-pocock-skills writes docs/agents/ in the reader's project.
  assert.deepEqual(companions('teach').paths, ['MISSION-FORMAT.md', 'RESOURCES-FORMAT.md', 'LEARNING-RECORD-FORMAT.md']);
  assert.equal(companions('setup-matt-pocock-skills').count, 5);
  // Their text names files too, but only the reader's.
  for (const slug of ['code-review', 'handoff', 'clone-personalize', 'reddit-skill']) assert.deepEqual(companions(slug).paths, [], slug);
});

test('mail searches reach the Gmail tool as well as the prompt', () => {
  for (const query of ['mail', 'email', '메일', '이메일']) assert.ok(find(query).includes('tools/gws.md'), query);
});

test('every search the empty page suggests has results', () => {
  for (const { en, ko } of SUGGESTED_SEARCHES) {
    assert.ok(find(en).length > 0, en);
    assert.ok(find(ko).length > 0, ko);
  }
});
