import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_FILTER, filterFromParams, filterToSearch, isFiltered, normalize, search } from '../src/lib/catalog-query.ts';

const record = (id: string, category: string, title: string, tags: string[], text = '') => ({ id, category, title, tags, text });
const RECORDS = [
  record('graph', 'mcps', 'code-review-graph', ['mcp'], 'maps a repository'),
  record('goal', 'skills', 'supergoal', ['workflow'], 'runs tdd and code review'),
  record('review', 'skills', 'code-review', ['quality'], '커밋을 검토한다'),
  record('tdd', 'skills', 'tdd', ['testing'], 'red green refactor'),
];
const ids = (filter: Partial<typeof EMPTY_FILTER>) => search(RECORDS, { ...EMPTY_FILTER, ...filter }).map((r) => r.id);

test('no filter keeps catalogue order', () => {
  assert.deepEqual(ids({}), ['graph', 'goal', 'review', 'tdd']);
  assert.deepEqual(ids({ query: ' -#- ' }), ['graph', 'goal', 'review', 'tdd']);
});

test('a title match outranks a mention in the summary', () => {
  assert.deepEqual(ids({ query: 'tdd' }), ['tdd', 'goal']);
});

test('words match in any order and hyphens equal spaces', () => {
  assert.deepEqual(new Set(ids({ query: 'review code' })), new Set(['graph', 'goal', 'review']));
  assert.deepEqual(ids({ query: 'CODE-REVIEW' }), ids({ query: 'code review' }));
  assert.deepEqual(ids({ query: 'tdd nothing-like-this' }), []);
});

test('Hangul typed as separate letters still matches', () => {
  assert.deepEqual(ids({ query: '검토한다'.normalize('NFD') }), ['review']);
  assert.equal(normalize('검토'.normalize('NFD')), '검토');
});

test('category, tag and query combine', () => {
  assert.deepEqual(ids({ query: 'code', category: 'skills' }), ['review', 'goal']);
  assert.deepEqual(ids({ tag: 'testing' }), ['tdd']);
  assert.deepEqual(ids({ tag: 'testing', category: 'mcps' }), []);
});

test('filters survive a round trip through the URL', () => {
  const filter = { query: 'C++ & 한글', category: 'skills', tag: 'claude-code' };
  assert.deepEqual(filterFromParams(new URLSearchParams(filterToSearch(filter)), ['skills'], ['claude-code']), filter);
  assert.equal(filterToSearch(EMPTY_FILTER), '');
  assert.equal(isFiltered(EMPTY_FILTER), false);
});

test('an unknown category or tag in a link is ignored', () => {
  assert.deepEqual(filterFromParams(new URLSearchParams('category=nope&tag=nope&q=x'), ['skills'], ['testing']), {
    query: 'x',
    category: '',
    tag: '',
  });
});

test('Korean and English words for the same thing find the same entries', () => {
  assert.deepEqual(ids({ query: '코드 리뷰' })[0], 'review');
  assert.deepEqual(new Set(ids({ query: '코드 리뷰' })), new Set(ids({ query: 'code review' })));
  assert.deepEqual(ids({ query: '코드리뷰' }), ids({ query: '코드 리뷰' }));
  assert.deepEqual(ids({ query: '테스트하기' }), ['tdd']);
});

test('a translated word does not match the middle of an unrelated word', () => {
  const others = [record('news', 'tools', 'latest', [], 'the greatest contest')];
  assert.deepEqual(search(others, { ...EMPTY_FILTER, query: '테스트' }), []);
});

test('the word the reader typed also matches inside a longer word', () => {
  const others = [record('gws', 'tools', 'gws', [], 'Gmail and Drive'), record('auto', 'plugins', 'autoresearch', [])];
  const typed = (query: string) => search(others, { ...EMPTY_FILTER, query }).map((r) => r.id);
  assert.deepEqual(typed('mail'), ['gws']);
  assert.deepEqual(typed('search'), ['auto']);
  assert.deepEqual(typed('메일'), ['gws']);
});
