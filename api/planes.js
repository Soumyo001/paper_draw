import { randomBytes } from 'node:crypto';
import { get, put } from '@vercel/blob';

/*
 * Keeps the drawings of paper planes, so that their links can be short. They arrive encrypted,
 * and the key is only in the link, behind the `#`: nobody can look at them here.
 *
 * `POST /api/planes` stores a drawing and answers with its `id`, `GET /api/planes?id=…` returns it.
 * Replies choose their id themselves, `POST /api/planes?id=…`, so that who expects them can find them.
 */

/** Far more than any drawing that the app can still open. */
const MAX_BYTES = 1_000_000;
const ID = /^[\w-]{12}$/;

const pathOf = (id) => `planes/${id}`;
/** Not from a cache, as a reply that wasn't there a moment ago may be there now. */
const find = (id) => get(pathOf(id), { access: 'private', useCache: false });
const refuse = (status, reason) => new Response(reason, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request) {
  const wanted = new URL(request.url).searchParams.get('id');
  // Other websites have no business here. Browsers don't let them fake this header.
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return refuse(403, 'Only the app may do this');
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return refuse(413, 'Too large');
  if (wanted !== null && !ID.test(wanted)) return refuse(400, 'Not an id');
  const drawing = await request.arrayBuffer();
  if (drawing.byteLength === 0) return refuse(400, 'Empty');
  if (drawing.byteLength > MAX_BYTES) return refuse(413, 'Too large');

  // Too many to guess, and there is no list of them.
  const id = wanted ?? randomBytes(9).toString('base64url');
  try {
    await put(pathOf(id), drawing, { access: 'private', contentType: 'application/octet-stream', allowOverwrite: false });
  } catch (error) {
    if (wanted && (await find(id))) return refuse(409, 'Taken');
    throw error;
  }
  return Response.json({ id }, { status: 201 });
}

export async function GET(request) {
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!ID.test(id)) return refuse(400, 'Not an id');
  const drawing = await find(id);
  if (!drawing) return refuse(404, 'Not found');
  return new Response(drawing.stream, {
    headers: {
      // A drawing never changes, so Vercel's network and the browser can keep it.
      'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      // Anyone could store anything. It must never be shown as a page of this site.
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment',
      'x-content-type-options': 'nosniff',
    },
  });
}
