// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// WHAT IS KEPT OUTLASTS AN INSTALL - only of a package made by `npm run tv`
// (zip 09; the owner, 2026-12-29: "Can we save state between installs? It's
// [...] annoying to scan public + have to pair every time"). Installing over the
// reader takes away all that it kept (notes/Tizen.md 9): while it is being made,
// that is every day.
//
// So a copy is written to the TV's "documents", which an uninstall leaves: all of
// the page's storage in one file, the small covers a file each. A start that
// finds its storage empty takes them back.
//
// THE PAIRINGS' TOKENS are the one secret in it, and another application may read
// "documents": they are written enciphered, by a key that lies in the package and
// on the owner's computer (build/, never in the repository). `npm run pack`,
// the store's package, has no key: it writes and reads nothing here. (A store's
// update is another matter: TO SEE.)
//
// Two files, written in turn: one that was cut short as the reader ended
// leaves the other.

import {log, tidy} from './Log';
import {hex, hmacHex, sha256, utf8} from './Sha256';
import {randomHex} from './Store';
import {canKeepFiles, deleteOwnFolder, readOwnBytes, readOwnText, writeOwnBytes, writeOwnText} from './Tv';

/** Where it lies on the TV. */
const FOLDER = 'documents/epubunum-dev/';
/** The storage's one entry with a secret in it (Store.ts). */
const SECRET = 'reader';
/** The storage is looked at this often, ms. */
const LOOK_MS = 10000;
/** Written at most this often, ms - a pairing at once. */
const WRITE_MS = 60000;

/** What a file holds. */
interface KeptFile {
  /** When it was written, ms. */
  at: number;
  /** The storage's entries, but the secret one. */
  rest: Record<string, string>;
  /** The secret one, enciphered: a number used once, the text in hex, its proof. */
  secret: {once: string; text: string; proof: string};
}

/** The key ('' = not such a package). */
let key = '';
/** What was last written, to write nothing twice. */
let written = '';
/** The secret entry as last written. */
let writtenSecret = '';
/** When, ms. */
let writtenAt = 0;
/** The file written next, 0 or 1. */
let turn = 0;
/** A refusal was said. */
let refused = false;

/**
 * Bytes enciphered, or deciphered: the same.
 * @param bytes the bytes.
 * @param once the number used once.
 * @returns the others.
 */
function ciphered(bytes: number[], once: string): number[] {
  const out: number[] = [];
  let block = '';
  for (let i = 0; i < bytes.length; i++) {
    if (i % 32 === 0) {
      block = hmacHex(key, 'text ' + once + ' ' + i / 32);
    }
    out.push(bytes[i] ^ parseInt(block.substr((i % 32) * 2, 2), 16));
  }
  return out;
}

/**
 * All of the page's storage.
 * @returns its entries.
 */
function storage(): Record<string, string> {
  const all: Record<string, string> = {};
  for (let i = 0; i < window.localStorage.length; i++) {
    const name = window.localStorage.key(i);
    if (name) {
      all[name] = window.localStorage.getItem(name) || '';
    }
  }
  return all;
}

/**
 * Writes the copy when something is new.
 * @param now whether it is not to wait.
 */
function write(now: boolean): void {
  try {
    const all = storage();
    const secret = all[SECRET] || '';
    delete all[SECRET];
    const rest = JSON.stringify(all);
    if ((rest === written && secret === writtenSecret) ||
        (!now && secret === writtenSecret && Date.now() - writtenAt < WRITE_MS)) {
      return;
    }
    const once = randomHex(32);
    const text = hex(ciphered(utf8(secret), once));
    const began = Date.now();
    const file: KeptFile = {at: began, rest: all, secret: {once: once, text: text, proof: hmacHex(key, 'proof ' + once + ' ' + text)}};
    const whole = JSON.stringify(file);
    writeOwnText(FOLDER + 'state-' + turn + '.json', whole);
    if (!writtenAt) {
      log('keep: written, ' + Math.round(whole.length / 1024) + ' kB in ' + (Date.now() - began) + ' ms');
    }
    turn = 1 - turn;
    written = rest;
    writtenSecret = secret;
    writtenAt = Date.now();
  } catch (e) {
    if (!refused) {
      refused = true;
      log('keep: NOT WRITTEN - ' + tidy(String(e && (e as Error).message || e)) + ': the next install begins anew');
    }
  }
}

/** Writes what is new, now: the reader is about to end. */
export function keepNow(): void {
  if (key) {
    write(true);
  }
}

/**
 * One of the files.
 * @param n which.
 * @returns what it holds, or null (none, cut short, or not this key's).
 */
function fileOf(n: number): {file: KeptFile; secret: string} | null {
  try {
    const file = JSON.parse(readOwnText(FOLDER + 'state-' + n + '.json')) as KeptFile;
    const s = file.secret;
    if (!(file.at > 0) || !file.rest || hmacHex(key, 'proof ' + s.once + ' ' + s.text) !== s.proof) {
      return null;
    }
    const bytes: number[] = [];
    for (let i = 0; i < s.text.length; i += 2) {
      bytes.push(parseInt(s.text.substr(i, 2), 16));
    }
    return {file: file, secret: new TextDecoder('utf-8').decode(new Uint8Array(ciphered(bytes, s.once)))};
  } catch (e) {
    return null;
  }
}

/** Takes the key out of the package, where it has one and the TV keeps files. */
function takeKey(): void {
  const told: unknown = (window as unknown as {readerKeep?: unknown}).readerKeep;
  key = typeof told === 'string' && /^[0-9a-f]{64}$/.test(told) && canKeepFiles() ? told : '';
}

/**
 * Forgets the copy (Forget.ts, zip 19): the two files emptied - by the call this TV is known to take -, then the
 * folder deleted, the covers with it.
 */
export async function forgetCopy(): Promise<void> {
  takeKey();
  if (!key) {
    return;
  }
  for (let n = 0; n < 2; n++) {
    try {
      writeOwnText(FOLDER + 'state-' + n + '.json', '');
    } catch (e) {
      log('forget: a copy of what is kept NOT EMPTIED - ' + tidy(String(e && (e as Error).message || e)));
    }
  }
  try {
    const there = await deleteOwnFolder(FOLDER.replace(/\/$/, ''));
    log('forget: the copy that outlasts an install' + (there ? ' - deleted' : ' - none was there'));
  } catch (e) {
    log('forget: the copy\'s folder NOT DELETED, its covers are still there - ' + tidy(String(e && (e as Error).message || e)));
  }
}

/**
 * Begins, before anything of the storage is read: an empty one is filled from the copy; from then on the copy is kept.
 * @param forgotten whether this start has forgotten everything: nothing is taken back, whatever is still there.
 */
export function startKeep(forgotten: boolean): void {
  takeKey();
  if (!key) {
    return;
  }
  const files = forgotten ? [null, null] : [fileOf(0), fileOf(1)];
  const newest = !files[1] || (files[0] && files[0].file.at > files[1].file.at) ? 0 : 1;
  const last = files[newest];
  turn = last ? 1 - newest : 0;
  try {
    if (last && !window.localStorage.getItem(SECRET)) {
      const names = Object.keys(last.file.rest);
      names.forEach((name) => window.localStorage.setItem(name, String(last.file.rest[name])));
      if (last.secret) {
        window.localStorage.setItem(SECRET, last.secret);
      }
      log('keep: what the last install kept is back - ' + (names.length + 1) + ' entries, of ' + new Date(last.file.at).toString());
    } else {
      log('keep: a copy is kept past the next install' + (last ? '' : ' (none was there yet)'));
    }
  } catch (e) {
    log('keep: not taken back - ' + tidy(String(e)));
  }
  window.setInterval(() => write(false), LOOK_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      write(true);
    }
  });
}

/**
 * A cover's file.
 * @param name what the cover is kept by.
 * @returns its path.
 */
function coverFile(name: string): string {
  return FOLDER + 'covers/' + hex(sha256(utf8(name))).substring(0, 32);
}

/**
 * A small cover out of the copy.
 * @param name what it is kept by.
 * @returns its bytes (none = "this book has no cover"), or null when there is no copy.
 */
export async function coverKept(name: string): Promise<Uint8Array | null> {
  if (!key) {
    return null;
  }
  const bytes = await readOwnBytes(coverFile(name));
  // (its first byte is the copy's own: 1)
  return bytes && bytes[0] === 1 ? bytes.subarray(1) : null;
}

/**
 * Puts a small cover into the copy.
 * @param name what it is kept by.
 * @param cover its bytes.
 */
export function keepCover(name: string, cover: Uint8Array): void {
  if (!key) {
    return;
  }
  const bytes = new Uint8Array(cover.length + 1);
  bytes[0] = 1;
  bytes.set(cover, 1);
  writeOwnBytes(coverFile(name), bytes);
}
