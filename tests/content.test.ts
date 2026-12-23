/** Guards the real catalogue: a broken fence silently corrupts what readers copy. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseFences, parseInstall, selectPayload } from '../src/lib/payload.ts';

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
