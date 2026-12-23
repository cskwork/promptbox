/** The entry page shows the payload in its own file panel. Rendering it again
 *  inside the notes doubled every page, so the notes link to the panel instead. */
import { selectPayload } from './payload.ts';

interface MdNode { type: string; value?: string; children?: MdNode[] }

export function remarkFilePanel() {
  return (tree: MdNode, file: any) => {
    const [, category, slug] = String(file.path ?? '').match(/src[\\/]content[\\/]([^\\/]+)[\\/]([^\\/]+)\.mdx?$/) ?? [];
    if (!category) return;
    const payload = selectPayload({
      category,
      slug,
      body: String(file.value).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ''),
      targetFile: file.data.astro?.frontmatter?.target_file,
    });
    if (!payload) return;
    const index = (tree.children ?? []).findIndex((n) => n.type === 'code' && `${n.value}\n` === payload.text);
    if (index === -1) return;
    tree.children![index] = {
      type: 'html',
      value: `<p class="file-ref"><a href="#file">이 페이지의 ${payload.filename} 파일 보기</a></p>`,
    };
  };
}
