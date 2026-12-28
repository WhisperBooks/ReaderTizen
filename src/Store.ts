// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// What the reader keeps between starts, in the page's localStorage (Samsung's
// pages: an app's own, gone when it is removed): this
// reader's id, the BookManagers it knows - where each was last reached and
// its pairing's token - and the computer the log was last sent to.
//
// The token is the one secret here: never logged, never shown.

import {log} from './Log';

/** A BookManager as it is kept. */
export interface KeptServer {
  /** Its id - what a pairing is kept under (never its name). */
  id: string;
  /** Its name ("BookManager on <computer>"). */
  name: string;
  /** Its nickname ('' = none). */
  nick: string;
  /** Where it was last reached ('' = not known). */
  host: string;
  /** Its port there. */
  port: number;
  /** Other addresses it has answered at. */
  others: string[];
  /** The pairing's token ('' = not paired). */
  token: string;
}

/** Everything kept. */
export interface Kept {
  /** This reader's id (a UUID, made once). */
  id: string;
  /** The BookManagers known. */
  servers: KeptServer[];
  /** The computer the log was last sent to ('' = none). */
  logHost: string;
}

/** The name it is all kept under. */
const KEY = 'reader';

/** What is kept, as last read or written. */
let kept: Kept | null = null;
/** Whether the storage's refusal to keep was said. */
let refused = false;

/**
 * Whether a text is an IPv4 address a BookManager can have (four numbers
 * 0 - 255, the first 1 - 223): what is kept or typed is checked before it
 * is ever asked.
 * @param text the text.
 * @returns the answer.
 */
export function isAddress(text: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  return !!m && Number(m[1]) >= 1 && Number(m[1]) <= 223 && Number(m[2]) <= 255 && Number(m[3]) <= 255 &&
    Number(m[4]) <= 255;
}

/**
 * Whether a text is an id as the link has them (a UUID, with or without
 * its four '-').
 * @param text the text.
 * @returns the answer.
 */
export function isId(text: string): boolean {
  return /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(text);
}

/**
 * A value of the page's storage.
 * @param name its name.
 * @returns the value, '' when there is none or storage does not work.
 */
function read(name: string): string {
  try {
    return window.localStorage.getItem(name) || '';
  } catch (e) {
    return '';
  }
}

/**
 * Hex digits from the system's random source.
 * @param count how many digits.
 * @returns the digits.
 */
export function randomHex(count: number): string {
  const bytes = new Uint8Array(Math.ceil(count / 2));
  window.crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  }
  return out.substring(0, count);
}

/**
 * A new id: a random UUID (version 4), lower case.
 * @returns the id.
 */
function newId(): string {
  const h = randomHex(32);
  return h.substring(0, 8) + '-' + h.substring(8, 12) + '-4' + h.substring(13, 16) + '-' +
    '89ab'.charAt(parseInt(h.charAt(16), 16) & 3) + h.substring(17, 20) + '-' + h.substring(20, 32);
}

/**
 * One kept BookManager out of what the storage held - only what is sound
 * is taken: an id, an address that is one, a token that looks like one.
 * @param o what was stored.
 * @returns the server, or null.
 */
function serverOf(o: unknown): KeptServer | null {
  if (!o || typeof o !== 'object') {
    return null;
  }
  const s = o as Record<string, unknown>;
  const id = typeof s.id === 'string' ? s.id.toLowerCase() : '';
  if (!isId(id)) {
    return null;
  }
  const host = typeof s.host === 'string' && isAddress(s.host) ? s.host : '';
  const port = typeof s.port === 'number' && s.port >= 1 && s.port <= 65535 ? Math.floor(s.port) : 0;
  const others: string[] = [];
  if (s.others instanceof Array) {
    for (const other of s.others) {
      if (typeof other === 'string' && isAddress(other) && others.length < 8) {
        others.push(other);
      }
    }
  }
  const token = typeof s.token === 'string' && /^[0-9a-f]{16,64}$/.test(s.token) ? s.token : '';
  return {
    id: id,
    name: typeof s.name === 'string' ? s.name.substring(0, 80) : '',
    nick: typeof s.nick === 'string' ? s.nick.substring(0, 80) : '',
    host: host && port ? host : '',
    port: host && port ? port : 0,
    others: others,
    token: token
  };
}

/**
 * What is kept (read once, then from memory).
 * @returns what is kept.
 */
export function load(): Kept {
  if (kept) {
    return kept;
  }
  const fresh: Kept = {id: '', servers: [], logHost: ''};
  let stored: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = JSON.parse(read(KEY) || 'null');
    stored = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch (e) {
    stored = null;
  }
  if (stored) {
    fresh.id = typeof stored.id === 'string' && isId(stored.id) ? stored.id.toLowerCase() : '';
    if (stored.servers instanceof Array) {
      for (const o of stored.servers) {
        const server = serverOf(o);
        if (server && fresh.servers.length < 32 && !fresh.servers.some((s) => s.id === server.id)) {
          fresh.servers.push(server);
        }
      }
    }
    fresh.logHost = typeof stored.logHost === 'string' ? stored.logHost.substring(0, 21) : '';
  }
  if (!fresh.id) {
    fresh.id = newId();
    log('kept: a new id for this reader, ' + fresh.id);
  }
  kept = fresh;
  save();
  return kept;
}

/**
 * Writes what is kept. A storage that refuses is said once in the log:
 * the reader goes on, and forgets at its next start.
 */
export function save(): void {
  if (!kept) {
    return;
  }
  try {
    window.localStorage.setItem(KEY, JSON.stringify(kept));
  } catch (e) {
    if (!refused) {
      refused = true;
      log('kept: THE STORAGE REFUSED - nothing is kept past this run (' + e + ')');
    }
  }
}
