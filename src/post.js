import { fromText, isPacked, pack, packBytes, toText, unpack, unpackBytes } from './share.js';

/*
 * Sends paper planes off and receives them. A link has the version, the id of the drawing in
 * the store (see `api/planes.js`), and the key that opens it: `plane=2.<id>.<key>`.
 */
const PREFIX = 'plane=2.';
const STORE = `${import.meta.env.BASE_URL}api/planes`;
/** Browsers refuse links that are much longer than this. */
const MAX_LINK = 60_000;
const PATIENCE = 20_000;

const ENCRYPTION = { name: 'AES-GCM', length: 128 };
/** Every key is used for a single drawing, so this doesn't have to differ. */
const CIPHER = { name: 'AES-GCM', iv: new Uint8Array(12) };

/** Thrown when a drawing may be fine, but can't be fetched right now. */
export class Unreachable extends Error {}

async function store(bytes) {
  const key = await crypto.subtle.generateKey(ENCRYPTION, true, ['encrypt']);
  const body = await crypto.subtle.encrypt(CIPHER, key, bytes);
  const response = await fetch(STORE, { method: 'POST', body, signal: AbortSignal.timeout(PATIENCE) });
  if (!response.ok) throw new Error(`The store answered ${response.status}`);
  const { id } = await response.json();
  return `${PREFIX}${id}.${toText(new Uint8Array(await crypto.subtle.exportKey('raw', key)))}`;
}

/** Fetches a drawing from the store. Returns null if it isn't there. */
async function fetchDrawing(id) {
  try {
    const response = await fetch(`${STORE}?id=${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(PATIENCE) });
    if (response.ok) return await response.arrayBuffer();
    if (response.status === 400 || response.status === 404) return null;
    throw new Error(`The store answered ${response.status}`);
  } catch (error) {
    throw new Unreachable('The drawing could not be fetched', { cause: error });
  }
}

/**
 * Makes a link of a layer. Returns the part after the `#`, and whether the drawing was `stored`.
 * If the store can't be reached, the whole drawing goes into the link instead.
 */
export async function sendPlane(layer) {
  const bytes = await packBytes(layer);
  try {
    // Whoever gets the link must be able to open it.
    await unpackBytes(bytes);
  } catch (error) {
    throw new Error('This drawing has too much detail to be sent. Export it as an image instead.', { cause: error });
  }

  try {
    return { link: await store(bytes), stored: true };
  } catch (error) {
    console.error(error);
    const link = await pack(layer);
    if (link.length > MAX_LINK) throw new Error("The plane couldn't take off. Check your connection and try again.");
    return { link, stored: false };
  }
}

export const isPlane = (hash) => hash.startsWith(`#${PREFIX}`) || isPacked(hash);

/** Opens what `sendPlane` made, now or in the past. Throws if anything about it is wrong. */
export async function openPlane(hash) {
  if (isPacked(hash)) return unpack(hash);
  const [id, secret = ''] = hash.slice(1 + PREFIX.length).split('.');
  const key = await crypto.subtle.importKey('raw', fromText(secret), ENCRYPTION, false, ['decrypt']);
  const drawing = await fetchDrawing(id);
  if (!drawing) throw new Error('Not found');
  return unpackBytes(new Uint8Array(await crypto.subtle.decrypt(CIPHER, key, drawing)));
}
