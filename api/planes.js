import { randomBytes } from 'node:crypto';
import { get, put } from '@vercel/blob';

/*
 * Keeps the drawings of paper planes, so that their links can be short. They arrive encrypted,
 * and the key is only in the link, behind the `#`: nobody can look at them here.
 *
 * `POST /api/planes` stores a drawing and answers with its `id`, `GET /api/planes?id=…` returns it.
 * Replies choose their id themselves, `POST /api/planes?id=…`, so that who expects them can find them.
 *
 * Letters stay closed until a day that their sender chose: `POST /api/planes?opens=…`, in seconds since 1970.
 * `GET /api/planes?id=…&opens=…` refuses to return one before, whatever the clock of a visitor says. The
 * time is a part of where a letter is kept, so asking with another one finds nothing.
 */

/** Far more than any drawing that the app can still open. */
const MAX_BYTES = 1_000_000;
const ID = /^[\w-]{12}$/;
const TIME = /^[1-9]\d{0,10}$/;
/** How far ahead a letter can be dated, in seconds: ten years, and a day for clocks that aren't right. */
const MAX_WAIT = (10 * 365.25 + 1) * 86_400;

/** An `id` has no slashes, so nobody can get at a letter as if it were a plane. */
const pathOf = (id, opens) => (opens === null ? `planes/${id}` : `letters/${opens}/${id}`);
/** Not from a cache, as a reply that wasn't there a moment ago may be there now. */
const find = (path) => get(path, { access: 'private', useCache: false });
const now = () => Date.now() / 1000;
const refuse = (status, reason) => new Response(reason, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request) {
  const { searchParams } = new URL(request.url);
  const wanted = searchParams.get('id');
  const opens = searchParams.get('opens');
  // Other websites have no business here. Browsers don't let them fake this header.
  if (request.headers.get('sec-fetch-site') !== 'same-origin') return refuse(403, 'Only the app may do this');
  if (Number(request.headers.get('content-length')) > MAX_BYTES) return refuse(413, 'Too large');
  if (wanted !== null && !ID.test(wanted)) return refuse(400, 'Not an id');
  if (opens !== null && (wanted !== null || !TIME.test(opens) || Number(opens) > now() + MAX_WAIT)) return refuse(400, 'Not a time');
  const drawing = await request.arrayBuffer();
  if (drawing.byteLength === 0) return refuse(400, 'Empty');
  if (drawing.byteLength > MAX_BYTES) return refuse(413, 'Too large');

  // Too many to guess, and there is no list of them.
  const id = wanted ?? randomBytes(9).toString('base64url');
  const path = pathOf(id, opens);
  try {
    await put(path, drawing, { access: 'private', contentType: 'application/octet-stream', allowOverwrite: false });
  } catch (error) {
    if (wanted && (await find(path))) return refuse(409, 'Taken');
    throw error;
  }
  return Response.json({ id }, { status: 201 });
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id') ?? '';
  const opens = searchParams.get('opens');
  if (!ID.test(id)) return refuse(400, 'Not an id');
  if (opens !== null && !TIME.test(opens)) return refuse(400, 'Not a time');
  if (opens > now()) return refuse(403, 'Still sealed');
  const drawing = await find(pathOf(id, opens));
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
