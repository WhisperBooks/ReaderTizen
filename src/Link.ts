// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// The link as a reader speaks it (Epubunum's notes/Link-protocol.md): a
// BookManager is asked GET /info, paired by the 6-digit code it shows
// (section 6a: a web app cannot listen, so the reader asks), and then
// section 12: the server proves the pairing before anything is sent to
// it, every call is signed with a session, the token is never sent. No
// UDP, no Bonjour in a web page. (ReaderWebOS's Link.ts.)
//
// LINK 3 (Epubunum's notes/Link-libraries.md): a server is one
// thing, the LIBRARIES in it another. A proved server is asked for its
// libraries, and every list, book and slice names the library it is of.
// The proofs' texts "link2 server" and "link2 call" stay; a /slice's is
// "link3 slice" and names the library. A server below link 3 is sent
// nothing: it needs updating.

import {Answer, bytesText, http, jsonOf} from './Http';
import {tidy} from './Log';
import {hmacHex} from './Sha256';
import {isId, randomHex} from './Store';
import {READER_NAME} from './Tv';

/** BookManager's first HTTP port (LINK_HTTP_PORT); it takes the first free of ten. */
export const LINK_HTTP_PORT = 47821;
/** The link a server must speak (Link-libraries 6: one below it is shown as "needs updating"). */
export const NEED_LINK = 3;

/** What a BookManager's /info said, checked. */
export interface Info {
  /** The link's version it speaks (1 when it does not say). */
  link: number;
  /** Its id, lower case. */
  id: string;
  /** Its name, one line. */
  name: string;
  /** Its nickname, one line ('' = none). */
  nick: string;
  /** Its program's version ('' = not said). */
  version: string;
  /** Another whenever its /libraries would answer otherwise, and after a restart; only ever compared ('' = not said). */
  changes: string;
  /** Whether it holds a pairing with the id asked for. */
  paired: boolean;
  /** Its proof of that pairing ('' = none). */
  proof: string;
  /** The session it gave ('' = none). */
  session: string;
}

/** A BookManager to call: where, who, and the pairing. */
export interface Target {
  /** Its address. */
  host: string;
  /** Its port. */
  port: number;
  /** Its id. */
  id: string;
  /** The pairing's token ('' = not paired). */
  token: string;
  /** The session it gave at its last proof ('' = none). */
  session: string;
}

/** A library as /libraries lists it (Link-libraries 7). */
export interface ListedLibrary {
  /** Its id (a UUID, kept in its own root: it goes where the card or the folder goes). */
  id: string;
  /** Its name, one line ('' = its owner gave none). */
  name: string;
  /** Another whenever its /books would differ - compared only within one server. */
  revision: string;
  /** False = the server is still reading it: /books would answer 503. */
  ready: boolean;
}

/** A book as /books lists it. */
export interface Listed {
  /** Its path in its library - sent back as it came. */
  path: string;
  /** Its file name. */
  name: string;
  /** Its size. */
  size: number;
  /** When it was last changed, as the server writes it. */
  modified: string;
}

/**
 * A value made safe for a query (as the other readers' encode: letters,
 * digits and -._~ kept).
 * @param text the value.
 * @returns it URL-encoded.
 */
export function encode(text: string): string {
  return encodeURIComponent(text).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

/**
 * Why a call did not work, in words (the server's own, made one line).
 * @param answer the answer.
 * @returns the words.
 */
export function failure(answer: Answer): string {
  if (answer.status === 0) {
    return 'no answer (' + answer.why + ')';
  }
  const said = tidy(jsonOf(answer).error);
  return (said ? said + ' ' : '') + '(HTTP ' + answer.status + ')';
}

/**
 * An /info answer, checked: a BookManager with an id, or nothing.
 * @param answer the answer.
 * @returns what it said, or null when it is no BookManager's.
 */
function infoOf(answer: Answer): Info | null {
  const o = jsonOf(answer);
  const id = typeof o.id === 'string' ? o.id.toLowerCase() : '';
  // only "app":"BookManager" with an id is a library (4.3): Creator and
  // the readers answer /info on the same ports
  if (answer.status !== 200 || o.app !== 'BookManager' || !isId(id)) {
    return null;
  }
  return {
    link: typeof o.link === 'number' ? o.link : 1,
    id: id,
    name: tidy(o.name),
    nick: tidy(o.nick),
    version: tidy(o.version).substring(0, 20),
    changes: typeof o.changes === 'string' ? o.changes.substring(0, 16) : '',
    paired: o.paired === true,
    proof: typeof o.proof === 'string' ? o.proof.toLowerCase() : '',
    session: typeof o.session === 'string' && /^[0-9a-f]{16,64}$/i.test(o.session) ? o.session.toLowerCase() : ''
  };
}

/**
 * GET /info with nothing of ours in it: who is there.
 * @param host the address.
 * @param port the port.
 * @param timeoutMs gives up after this long.
 * @returns the BookManager's word, or null (nobody, or not a BookManager).
 */
export async function askInfo(host: string, port: number, timeoutMs: number): Promise<Info | null> {
  return infoOf(await http({method: 'GET', url: 'http://' + host + ':' + port + '/info', timeoutMs: timeoutMs}));
}

/** How a proof went. */
export interface Proved {
  /** '' = proved; else one of: 'no answer', 'old link', 'not paired', 'wrong', 'other'. */
  why: '' | 'no answer' | 'old link' | 'not paired' | 'wrong' | 'other';
  /** What the server said of itself (null = no answer, or not a BookManager). */
  info: Info | null;
  /** In words, for the log. */
  words: string;
}

/**
 * 12a: has the server prove it holds our pairing, BEFORE anything
 * else is sent to it. GET /info?client=ID&nonce=N; its proof must be
 * HMAC(K, "link2 server <its id> <our id> N <the address:port called>").
 * A session comes with it (12b) and is put into the target.
 * @param target the server; its session is set when proved, emptied when not.
 * @param readerId this reader's id.
 * @returns how it went.
 */
export async function prove(target: Target, readerId: string): Promise<Proved> {
  const nonce = randomHex(32);
  target.session = '';
  const answer = await http({
    method: 'GET',
    url: 'http://' + target.host + ':' + target.port + '/info?client=' + readerId + '&nonce=' + nonce,
    timeoutMs: 5000
  });
  const info = infoOf(answer);
  if (!info) {
    return {why: 'no answer', info: null, words: failure(answer)};
  }
  if (info.id !== target.id) {
    return {why: 'other', info: info, words: 'another Private Server answers there (id ' + info.id + ')'};
  }
  if (info.link < NEED_LINK) {
    return {why: 'old link', info: info, words: 'it speaks link ' + info.link + ': it needs updating'};
  }
  if (!info.paired || !info.proof) {
    return {why: 'not paired', info: info, words: 'it holds no pairing with this reader'};
  }
  const want = hmacHex(target.token, 'link2 server ' + info.id + ' ' + readerId + ' ' + nonce + ' ' + target.host + ':' +
    target.port);
  if (info.proof !== want || !info.session) {
    return {why: 'wrong', info: info, words: 'it did not prove our pairing'};
  }
  target.session = info.session;
  return {why: '', info: info, words: 'proved'};
}

/**
 * A signed call (12b): X-Link-Id, -Session, -Nonce and -Proof =
 * HMAC(K, "link2 call S nonce METHOD target"), the target signed
 * un-escaped. "session gone" proves again and makes the call once more.
 * @param target a proved server.
 * @param readerId this reader's id.
 * @param method GET or POST.
 * @param path the path ("/book").
 * @param query its query as [name, value] pairs, in order.
 * @param options whether bytes are wanted, and the time allowed.
 * @returns the answer.
 */
export async function call(target: Target, readerId: string, method: string, path: string,
  query: [string, string | number][], options: {binary?: boolean; timeoutMs?: number}): Promise<Answer> {
  let raw = path;
  let sent = path;
  query.forEach((pair, i) => {
    raw += (i ? '&' : '?') + pair[0] + '=' + pair[1];
    sent += (i ? '&' : '?') + pair[0] + '=' + encode(String(pair[1]));
  });
  for (let attempt = 0; ; attempt++) {
    const nonce = randomHex(32);
    const answer = await http({
      method: method,
      url: 'http://' + target.host + ':' + target.port + sent,
      headers: {
        'X-Link-Id': readerId,
        'X-Link-Session': target.session,
        'X-Link-Nonce': nonce,
        'X-Link-Proof': hmacHex(target.token, 'link2 call ' + target.session + ' ' + nonce + ' ' + method + ' ' + raw),
        'X-Link-Client': encode(READER_NAME)
      },
      binary: options.binary,
      timeoutMs: options.timeoutMs
    });
    if (answer.status !== 401 || attempt > 0) {
      return answer;
    }
    // (the error is JSON even when bytes were asked for)
    const said = options.binary ? bytesText(answer.bytes) : answer.text;
    if (said.indexOf('session gone') < 0 || (await prove(target, readerId)).why !== '') {
      return answer;
    }
  }
}

/**
 * What a /slice address's proof signs (Link-libraries 7).
 * @param session the session.
 * @param library the library's id.
 * @param path the book's path in it.
 * @param offset the part's first byte.
 * @param length its length.
 * @returns the text.
 */
function sliceText(session: string, library: string, path: string, offset: number, length: number): string {
  return 'link3 slice ' + session + ' ' + library + ' ' + path + ' ' + offset + ' ' + length;
}

/**
 * Link-libraries 7's test vector, checked at every start.
 * @returns '' when it is right.
 */
export function sliceTest(): string {
  return hmacHex('0123456789abcdef0123456789abcdef', sliceText('00112233445566778899aabbccddeeff',
    '3f2a90c4-5d1e-4b7a-9c36-0a1b2c3d4e5f', 'Harry Potter/Book 1.epub', 4096, 1000000)) ===
    'a3760e77e88466e8910a6354e446d290abd9d4469d661a872055e77689d45d25' ? '' : 'the link\'s /slice vector';
}

/**
 * The address a player streams part of a book from: /slice, signed IN the
 * address (12b: a player sets no headers) - id, session and proof =
 * HMAC(K, "link3 slice S library path offset length"). Good for that slice while
 * the session lasts - and a playing book keeps the session in use. IT
 * HOLDS A PROOF: never logged, never shown.
 * @param target a proved server.
 * @param readerId this reader's id.
 * @param library the library's id.
 * @param path the book's path in it.
 * @param offset the part's first byte.
 * @param length its length.
 * @param type its media type.
 * @returns the address ('' when the server has given no session).
 */
export function sliceUrl(target: Target, readerId: string, library: string, path: string, offset: number,
  length: number, type: string): string {
  if (!target.token || !target.session) {
    return '';
  }
  const proof = hmacHex(target.token, sliceText(target.session, library, path, offset, length));
  return 'http://' + target.host + ':' + target.port + '/slice?library=' + encode(library) + '&path=' + encode(path) +
    '&offset=' + offset +
    '&length=' + length + '&type=' + encode(type) + '&id=' + readerId + '&session=' + target.session + '&proof=' +
    proof;
}

/**
 * GET /libraries: the libraries in a server now - none is an empty list,
 * never a made-up one; a server that cannot say answers 503.
 * @param target a proved server.
 * @param readerId this reader's id.
 * @returns the libraries and the server's one line about having none, or null with why not and the status.
 */
export async function askLibraries(target: Target, readerId: string):
  Promise<{libraries: ListedLibrary[] | null; note: string; status: number; why: string}> {
  const answer = await call(target, readerId, 'GET', '/libraries', [], {timeoutMs: 20000});
  const o = jsonOf(answer);
  if (answer.status !== 200 || !(o.libraries instanceof Array)) {
    return {libraries: null, note: '', status: answer.status, why: failure(answer)};
  }
  const libraries: ListedLibrary[] = [];
  for (const item of o.libraries as unknown[]) {
    const l = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const id = typeof l.id === 'string' ? l.id.toLowerCase() : '';
    if (isId(id) && libraries.length < 64 && !libraries.some((k) => k.id === id)) {
      libraries.push({
        id: id, name: tidy(l.name).substring(0, 80),
        revision: typeof l.revision === 'string' ? l.revision.substring(0, 32) : '', ready: l.ready !== false
      });
    }
  }
  return {libraries: libraries, note: tidy(o.note).substring(0, 80), status: 200, why: ''};
}

/**
 * GET /books?library=L: the books of one library a reader may show
 * ("streamable": false ones are not for a reader that only streams).
 * @param target a proved server.
 * @param readerId this reader's id.
 * @param library the library's id.
 * @returns the books and the revision they are of, or null with why not and the status.
 */
export async function askBooks(target: Target, readerId: string, library: string):
  Promise<{books: Listed[] | null; revision: string; status: number; why: string}> {
  const answer = await call(target, readerId, 'GET', '/books', [['library', library]], {timeoutMs: 20000});
  const o = jsonOf(answer);
  const list = o.books;
  if (answer.status !== 200 || !(list instanceof Array)) {
    return {books: null, revision: '', status: answer.status, why: failure(answer)};
  }
  // (a card swapped between the two calls: another library's list is never taken for this one's)
  if (typeof o.library !== 'string' || o.library.toLowerCase() !== library) {
    return {books: null, revision: '', status: 409, why: 'it answered for another library'};
  }
  const books: Listed[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const b = item as Record<string, unknown>;
    if (typeof b.path !== 'string' || typeof b.name !== 'string' || typeof b.size !== 'number' ||
        !(b.size >= 0) || b.streamable === false || books.length >= 20000) {
      continue;
    }
    books.push({path: b.path, name: b.name, size: b.size, modified: typeof b.modified === 'string' ? b.modified : ''});
  }
  return {
    books: books, revision: typeof o.revision === 'string' ? o.revision.substring(0, 32) : '', status: 200, why: ''
  };
}

/**
 * POST /pair: the server shows a 6-digit code (6a). The reader's name in
 * client, its id in id - what both servers keep the pairing under.
 * @param host the server's address.
 * @param port its port.
 * @param readerId this reader's id.
 * @returns '' when it shows a code now, else why not.
 */
export async function askPair(host: string, port: number, readerId: string): Promise<string> {
  const answer = await http({
    method: 'POST',
    url: 'http://' + host + ':' + port + '/pair?client=' + encode(READER_NAME) + '&id=' + readerId
  });
  return answer.status === 200 ? '' : failure(answer);
}

/**
 * POST /pair/confirm with the code typed: the token (the one moment a
 * token crosses the network - 12b's last point).
 * @param host the server's address.
 * @param port its port.
 * @param readerId this reader's id.
 * @param code the 6 digits.
 * @returns the token, or '' with why not.
 */
export async function confirmPair(host: string, port: number, readerId: string, code: string):
  Promise<{token: string; why: string}> {
  const answer = await http({
    method: 'POST',
    url: 'http://' + host + ':' + port + '/pair/confirm?client=' + encode(READER_NAME) + '&id=' + readerId +
      '&code=' + encode(code)
  });
  const token = jsonOf(answer).token;
  if (answer.status === 200 && typeof token === 'string' && /^[0-9a-f]{16,64}$/i.test(token)) {
    return {token: token.toLowerCase(), why: ''};
  }
  return {token: '', why: failure(answer)};
}
