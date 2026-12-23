/** Serves every payload as a plain file so `curl -o` and the card copy buttons
 *  receive exactly what the entry page shows. */
import type { APIRoute } from 'astro';
import { allItems } from '~/lib/catalog';
import { rawPath } from '~/lib/payload';

export async function getStaticPaths() {
  return (await allItems()).flatMap(({ category, slug, payload }) =>
    payload
      ? [{ params: { path: rawPath(category, slug, payload).replace(/^raw\//, '') }, props: { text: payload.text } }]
      : [],
  );
}

export const GET: APIRoute = ({ props }) =>
  new Response(props.text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
