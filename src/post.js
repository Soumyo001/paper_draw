import { fromText, isPacked, pack, packBytes, toText, unpack, unpackBytes } from './share.js';

/*
 * Sends paper planes off and receives them. A link has the version, the id of the drawing in
 * the store (see `api/planes.js`), and the key that opens it: `plane=2.<id>.<key>`.
 *
 * Replies are version 3. Their id and key follow from the key of the plane they answer, so that
 * its sender can find them. The store never gets a key, so it can't tell which plane a reply answers.
 *
 * Letters are version 4: `plane=4.<id>.<when it opens>.<wax>-<stamp>.<key>`. Until then the store keeps
 * the drawing to itself, so neither the key nor another clock helps to see it earlier.
 */
const PREFIX = 'plane=2.';
const REPLY_PREFIX = 'plane=3.';
const LETTER_PREFIX = 'plane=4.';
const LETTER = /^#plane=4\.([\w-]{12})\.([0-9a-z]{1,7})\.([a-z]+)-([^.]+)\.([\w-]{22})$/;
const STORE = `${import.meta.env.BASE_URL}api/planes`;
/** How many replies a plane can get. */
const MAX_REPLIES = 20;
/** Browsers refuse links that are much longer than this. */
const MAX_LINK = 60_000;
const PATIENCE = 20_000;
/** The store takes a bit more than this; see `api/planes.js`. */
const MAX_BYTES = 990_000;

const IV_LENGTH = 12;
/** Version 2 always starts with zeros, as every key is used for a single drawing. */
const cipher = (iv = new Uint8Array(IV_LENGTH)) => ({ name: 'AES-GCM', iv });
const importKey = (key, use) => crypto.subtle.importKey('raw', fromText(key), 'AES-GCM', false, [use]);
const randomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));

/** Thrown when a drawing may be fine, but can't be fetched right now. */
export class Unreachable extends Error {}
/** Thrown when it isn't time yet to open a letter. */
export class Sealed extends Error {}

const addressOf = (query) => `${STORE}?${new URLSearchParams(query)}`;

/**
 * Puts a drawing into the store, at an `id`, or as a letter that `opens` at some time. Returns its id,
 * or null if the one that was asked for is taken.
 */
async function store(body, { id, opens } = {}) {
  const url = id ? addressOf({ id }) : opens ? addressOf({ opens }) : STORE;
  const response = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(PATIENCE) });
  if (id && response.status === 409) return null;
  if (!response.ok) throw new Error(`The store answered ${response.status}`);
  return (await response.json()).id;
}

/** Stores a drawing with a key of its own. */
async function storeWithKey(bytes, place) {
  const key = toText(randomBytes(16));
  const id = await store(await crypto.subtle.encrypt(cipher(), await importKey(key, 'encrypt'), bytes), place);
  return { id, key };
}

async function storePlane(bytes) {
  const { id, key } = await storeWithKey(bytes);
  return { link: `${PREFIX}${id}.${key}`, key };
}

/** Where a reply to a plane is, counted from 1, and the key that opens it. */
async function addressOfReply(planeKey, number) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`reply ${number} ${planeKey}`)));
  return { id: toText(hash.subarray(0, 9)), key: toText(hash.subarray(9, 25)) };
}

async function storeReply(bytes, planeKey) {
  for (let number = 1; number <= MAX_REPLIES; number++) {
    const { id, key } = await addressOfReply(planeKey, number);
    // Others may be sending a reply with the same key right now, so this must differ.
    const iv = randomBytes(IV_LENGTH);
    const encrypted = await crypto.subtle.encrypt(cipher(iv), await importKey(key, 'encrypt'), bytes);
    if (await store(new Blob([iv, encrypted]), { id })) return { link: `${REPLY_PREFIX}${id}.${key}`, key };
  }
  throw new Error('This plane has too many replies');
}

/** Fetches a drawing from the store. Returns null if it isn't there. */
async function fetchDrawing(query) {
  try {
    const response = await fetch(addressOf(query), { signal: AbortSignal.timeout(PATIENCE) });
    if (response.ok) return await response.arrayBuffer();
    if (response.status === 400 || response.status === 404) return null;
    if (query.opens && response.status === 403) throw new Sealed("It isn't time yet");
    throw new Error(`The store answered ${response.status}`);
  } catch (error) {
    if (error instanceof Sealed) throw error;
    throw new Unreachable('The drawing could not be fetched', { cause: error });
  }
}

/** Packs a layer, if whoever gets it will be able to open it. */
async function packForStore(layer) {
  const bytes = await packBytes(layer);
  try {
    if (bytes.length > MAX_BYTES) throw new Error('Too large');
    await unpackBytes(bytes);
  } catch (error) {
    throw new Error('This drawing has too much detail to be sent. Export it as an image instead.', { cause: error });
  }
  return bytes;
}

/**
 * Makes a link of a layer. Returns the part after the `#`, and the `key` it is stored with. If
 * the store can't be reached, the whole drawing goes into the link instead, and there is no key.
 * With the key of a plane that it answers, its sender will find it.
 */
export async function sendPlane(layer, replyTo) {
  const bytes = await packForStore(layer);
  try {
    return replyTo ? await storeReply(bytes, replyTo) : await storePlane(bytes);
  } catch (error) {
    console.error(error);
    const link = await pack(layer);
    if (link.length > MAX_LINK) throw new Error("The plane couldn't take off. Check your connection and try again.");
    return { link, key: null };
  }
}

/**
 * Makes a link of a layer that stays closed until `opens`, in seconds since 1970. `wax` and `stamp` are how
 * its seal looks, for who gets it. This needs the store, as a link with the drawing in it can't be closed.
 */
export async function sendLetter(layer, { opens, wax, stamp }) {
  const bytes = await packForStore(layer);
  try {
    const { id, key } = await storeWithKey(bytes, { opens });
    return { link: `${LETTER_PREFIX}${id}.${opens.toString(36)}.${wax}-${encodeURIComponent(stamp)}.${key}`, key };
  } catch (error) {
    throw new Error("The letter couldn't be sent. Check your connection and try again.", { cause: error });
  }
}

export const isLetter = (hash) => hash.startsWith(`#${LETTER_PREFIX}`);

/** What a letter's link says about it, while it's closed. Returns null if the link is broken. */
export function readLetter(hash) {
  const [, id, opens, wax, stamp, key] = hash.match(LETTER) ?? [];
  try {
    return id ? { hash, id, opens: parseInt(opens, 36), wax, stamp: decodeURIComponent(stamp), key } : null;
  } catch {
    return null;
  }
}

/** Opens a letter. Throws `Sealed` if the store says that it's too early. */
export async function openLetter({ id, opens, key }) {
  const drawing = await fetchDrawing({ id, opens });
  if (!drawing) throw new Error('Not found');
  return decrypt(drawing, key, false);
}

const isStored = (hash) => [PREFIX, REPLY_PREFIX].some((prefix) => hash.startsWith(`#${prefix}`));
export const isPlane = (hash) => isStored(hash) || isPacked(hash) || isLetter(hash);

async function decrypt(drawing, key, isReply) {
  const [iv, encrypted] = isReply ? [drawing.slice(0, IV_LENGTH), drawing.slice(IV_LENGTH)] : [undefined, drawing];
  const bytes = await crypto.subtle.decrypt(cipher(iv), await importKey(key, 'decrypt'), encrypted);
  return { ...(await unpackBytes(new Uint8Array(bytes))), key };
}

/**
 * Opens what `sendPlane` made, now or in the past. Throws if anything about it is wrong. The
 * `key` it returns is what replies need; planes without the store have none.
 */
export async function openPlane(hash) {
  if (!isStored(hash)) return { ...(await unpack(hash)), key: null };
  const [id, key = ''] = hash.slice(1 + PREFIX.length).split('.');
  const drawing = await fetchDrawing({ id });
  if (!drawing) throw new Error('Not found');
  return decrypt(drawing, key, hash.startsWith(`#${REPLY_PREFIX}`));
}

/**
 * Looks for a reply to a plane, counted from 1. Returns null if there is none yet, and an empty
 * object if someone stored nonsense there.
 */
export async function findReply(planeKey, number) {
  if (number > MAX_REPLIES) return null;
  const { id, key } = await addressOfReply(planeKey, number);
  const drawing = await fetchDrawing({ id });
  if (!drawing) return null;
  return decrypt(drawing, key, true).catch(() => ({}));
}
