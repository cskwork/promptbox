/** Prepares an entry's code blocks. The page shows the payload in its own file
 *  panel, so the notes link to it instead of repeating it; every other block
 *  that has a known place gets a line saying where it goes. */
import { codePlace, parseFences, selectPayload } from './payload.ts';

interface MdNode { type: string; value?: string; children?: MdNode[] }

export function remarkFilePanel() {
  return (tree: MdNode, file: any) => {
    const [, category, slug] = String(file.path ?? '').match(/src[\\/]content[\\/]([^\\/]+)[\\/]([^\\/]+)\.mdx?$/) ?? [];
    if (!category) return;
    const body = String(file.value).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
    const payload = selectPayload({ category, slug, body, targetFile: file.data.astro?.frontmatter?.target_file });
    const fences = parseFences(body);
    let linked = false;
    tree.children = (tree.children ?? []).flatMap((node) => {
      if (node.type !== 'code') return [node];
      if (!linked && payload && `${node.value}\n` === payload.text) {
        linked = true;
        return [{ type: 'html', value: `<p class="file-ref"><a href="#file">이 페이지의 ${payload.filename} 파일 보기</a></p>` }];
      }
      const at = fences.findIndex((fence) => fence.text === node.value);
      const place = at === -1 ? null : codePlace(fences.splice(at, 1)[0]);
      return place ? [{ type: 'html', value: `<p class="code-place">${place.ko.replaceAll('<', '&lt;')}</p>` }, node] : [node];
    });
  };
}
