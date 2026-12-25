/** Words that mean the same thing to a reader, so Korean and English queries find
 *  the same entries. A translation into Latin letters matches from the start of a
 *  word: "테스트" finds "testing" but not "latest". */
const GROUPS: readonly (readonly string[])[] = [
  ['코드', 'code'],
  ['리뷰', '검토', 'review'],
  ['테스트', '테스팅', 'test', 'testing', 'tests'],
  ['디버깅', '디버그', '버그', 'debug', 'debugging', 'bug'],
  ['글쓰기', '글버릇', '문장', '문체', 'writing', 'prose'],
  ['블로그', 'blog'],
  ['마케팅', '홍보', '광고', 'marketing', 'advertise', 'promotional'],
  ['인스타그램', '인스타', 'instagram'],
  ['메일', '이메일', 'email', 'mail', 'gmail'],
  ['디자인', 'design'],
  ['보안', 'security'],
  ['배포', 'deploy'],
  ['문서', 'document', 'docs'],
  ['녹취', '녹취록', '받아쓰기', '전사', 'transcription', 'transcript', 'transcribe'],
  ['회의', '회의록', 'meeting'],
  ['이미지', '그림', 'image'],
  ['영상', '동영상', '비디오', 'video'],
  ['브라우저', 'browser'],
  ['데이터베이스', '디비', 'database', 'db', 'sql'],
  ['검색', 'search'],
  ['계획', '기획', 'plan', 'planning'],
  ['리팩터링', '리팩토링', 'refactor', 'refactoring'],
  ['아키텍처', 'architecture'],
  ['에이전트', 'agent'],
  ['프롬프트', 'prompt'],
  ['스킬', 'skill'],
  ['플러그인', 'plugin'],
  ['훅', 'hook'],
  ['설정', 'config', 'settings'],
  ['도구', '툴', 'tool'],
  ['학습', '공부', 'learn', 'learning', 'teach', 'teaching'],
  ['다이어그램', 'diagram'],
  ['발표', '슬라이드', '프레젠테이션', 'pptx', 'ppt', 'slide', 'presentation'],
  ['엑셀', 'xlsx', 'excel', 'spreadsheet'],
  ['보고서', '리포트', 'report'],
  ['채용', 'hiring'],
  ['음성', 'voice', 'speech'],
  ['메모리', '기억', 'memory'],
  ['성능', 'performance'],
  ['접근성', 'accessibility'],
  ['토큰', 'token'],
  ['터미널', 'terminal'],
  ['계정', 'account'],
  ['커밋', 'commit'],
  ['이슈', 'issue'],
  ['티켓', 'ticket'],
  ['랜딩', 'landing'],
  ['위키', 'wiki'],
];

const GROUP_OF = new Map(GROUPS.flatMap((group) => group.map((term) => [term, group] as const)));
const ENDING = /(?:하기|하는|해줘|용|을|를)$/;

/** Every spelling that counts as this query word; null when it is an ordinary word. */
export function sameMeaning(token: string): readonly string[] | null {
  return GROUP_OF.get(token) ?? GROUP_OF.get(token.replace(ENDING, '')) ?? null;
}

/** "코드리뷰" is typed as one word as often as two. */
export function splitCompound(token: string): string[] {
  if (sameMeaning(token)) return [token];
  for (let i = 1; i < token.length; i++) {
    const [head, tail] = [token.slice(0, i), token.slice(i)];
    if (GROUP_OF.has(head) && sameMeaning(tail) && /[가-힣]/.test(token)) return [head, tail];
  }
  return [token];
}

/** Offered when a single word finds nothing. tests/content.test.ts checks that each one has results. */
export const SUGGESTED_SEARCHES = [
  { en: 'writing', ko: '글쓰기' },
  { en: 'meeting', ko: '회의록' },
  { en: 'design', ko: '디자인' },
  { en: 'code review', ko: '코드 리뷰' },
  { en: 'test', ko: '테스트' },
] as const;
