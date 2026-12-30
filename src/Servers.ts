// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// The BookManagers this reader knows, and what it does about them all the
// time (Epubunum's notes/Link-protocol.md 4, 12; notes/ui-design-3.md 5):
//
// - each is asked where it was last reached, every CHECK_MS: a paired one
//   to PROVE the pairing (nothing else is sent to it before) - once: from
//   then on whether it is still there, its ONE session kept (a playing
//   book's sound holds it) until it fails to answer -, one not paired
//   only whether it is still there;
// - a proved one is asked for its libraries, and their books, every BOOKS_MS;
// - "Look on this network" asks every address of the TV's network for
//   /info on the link's first port - a web page hears no announcements -
//   by itself at the start when nothing is known or a paired one does not
//   answer (it may have another address now), when the link panel is opened
//   (zip 20), and from its row;
// - a server that says it holds no pairing with us any more is believed:
//   its token is forgotten and it is "not paired" again.
//
// A BookManager is known by its ID, never its name; one row however many
// addresses it answers at.
//
// PANELS AND LIBRARIES ARE TWO THINGS (LINK 3 - Epubunum's
// notes/Link-libraries.md 8): a server is trusted and called, a LIBRARY is
// a set of books that goes where its card or folder goes. What a server
// lists is kept per SOURCE - one library in one server:
//
// - a proved server is asked for /libraries at once, whenever /info's
//   "changes" is another, and every BOOKS_MS; for /books only of a library
//   new in it or whose revision is another;
// - a server away: its libraries stay, unavailable. A server that says it
//   has not a library any more: that source goes as soon as the library
//   can be read in another server, else its books stay, unavailable;
// - 409 "library not here" on any call: that source is away at once and
//   the server asked again; 404: its list asked again; 503: later.
//
// THE PUBLIC LIBRARY (zip 38 - the owner, 20:49: "It goes directly into
// finding private servers. It should start with Public then you should be
// able to add Private ones"; Epubunum's notes/Web-libraries.md, ui-design-1
// "THE FIRST START"): free read-along books on the web, read by HTTPS byte
// ranges with nothing set up - its list `library.json`
// ({"books":[{"path","size",...}]}), a book `Range: bytes=a-b` on its path
// beside the list, its sound through the Worker's /slice (the same answers
// as BookManager's). Here
// it is one more Server - `web` set, never in the servers' list (no pairing,
// no link panel row) - so Books.ts, Covers.ts, Shelf.ts and the page read
// it as they read a BookManager's. THE LIBRARY SHOWN is Public or Private
// (kept, "readerLibrary"); none chosen yet: Private when a pairing is kept,
// else Public - a first start shows Public's books at once. Its list is
// asked only while it is the library shown (nothing goes to the web for a
// user who never chooses it), again every minute until it answers, then
// every 30 minutes; it is kept between runs ("readerPublic"), its books
// faint until it has answered this run. A pairing made shows Private.
//
// THE LIBRARY USB (zip 08 - the owner, 2026-12-29 00:16: "USB can be it's own
// Library type below public"): the books on the sticks in the TV (Stick.ts), one
// more Server too - `usb` set -, each stick a Library in it. Looked for only
// while it is the library shown. A stick gone: its books are not to be read at
// once, and gone from the list after GONE_MS (a TV coming on says "removed" and
// "mounted" in one breath).

import {Answer, answersAt, http, jsonOf} from './Http';
import {askBooks, askInfo, askLibraries, askPair, call, confirmPair, Info, LINK_HTTP_PORT, NEED_LINK, prove, sliceUrl,
  Target} from './Link';
import {NO_ADDRESS} from './Feed';
import {joinParts} from './Folders';
import {log, tidy} from './Log';
import {booksOn, readStick, shutStick} from './Stick';
import {isAddress, KeptServer, load, save} from './Store';
import {addressOf, askForSticks, onStorage, storages} from './Tv';

/** A known server is asked this often, ms. */
const CHECK_MS = 10000;
/** A proved server's libraries are asked for this often, ms (a reader asks every 20 s; sooner when "changes" is another). */
const BOOKS_MS = 20000;
/** A look begun by itself is not begun again sooner than this, ms. */
const LOOK_PAUSE_MS = 60000;
/** While a paired server is away, a look is made again this often, ms. */
const LOOK_AGAIN_MS = 300000;
/** Addresses asked at once by a look. */
const LOOK_AT_ONCE = 32;
/** A look gives an address this long, ms. */
const LOOK_WAIT_MS = 1500;

/** Where a server stands. */
export type State = 'not paired' | 'checking' | 'getting' | 'books' | 'not answering' | 'not checked' |
  'needs updating' | 'not on the network';

/** A BookManager the reader knows - or the Public library (`web` set). */
export interface Server extends Target {
  /** A web library's list's address (the Public library); none = a BookManager. */
  web?: string;
  /** It is the library USB: what is on the sticks in the TV. */
  usb?: boolean;
  /** Its name. */
  name: string;
  /** Its nickname ('' = none). */
  nick: string;
  /** Other addresses it has answered at. */
  others: string[];
  /** Where it stands. */
  state: State;
  /** The link it speaks, as it last said (below NEED_LINK: it needs updating). */
  link: number;
  /** /info's "changes" when its libraries were last asked for. */
  changes: string;
  /** Its libraries, those it has not any more but nobody else has either included (the Public library: none). */
  libraries: Library[];
  /** Its own line about having no library ("no card"; '' = none). */
  note: string;
  /** Its books as last listed: its libraries' together. */
  books: Book[];
  /** Whether every library in it has been listed since this start. */
  listed: boolean;
  /** When its libraries are asked for again (ms; 0 = at the next turn). */
  askAt: number;
  /** When it was last asked (ms; 0 = never: asked at the next turn). */
  checkedAt: number;
  /** How many askings in a row got no answer. */
  fails: number;
  /** Since when it has not answered, ms (0 = it does): the log says how long it was (zip 10). */
  silentSince: number;
  /** Whether a call to it is under way. */
  busy: boolean;
}

/** One library in one server (Link-libraries 2: a source). */
export interface Library {
  /** Its id. */
  id: string;
  /** Its name ('' = its owner gave none). */
  name: string;
  /** The revision `books` is of ('' = never listed, or to be asked for again). */
  revision: string;
  /** Whether the server had it when it last said. */
  here: boolean;
  /** Whether its books have been listed since this start. */
  listed: boolean;
  /** Its books as last listed. */
  books: Book[];
}

/** A book of a server's list. */
export interface Book {
  /** The server that lists it. */
  server: Server;
  /** The library it is in there (null = the Public library's). */
  library: Library | null;
  /** Its path in the library - sent back as it came. */
  path: string;
  /** Its file name. */
  name: string;
  /** What is shown for it until the book itself is read (Books.ts): the file's name without ".epub" and "_". */
  title: string;
  /** Its size. */
  size: number;
  /** When it was last changed. */
  modified: string;
  /** The files of an audiobook of many .mp3 files, in order (Folders.ts): the rest is its first one's (not there = one file). */
  parts?: Book[];
}

/** How a look stands. */
export interface Look {
  /** Whether one is running. */
  running: boolean;
  /** Addresses asked so far. */
  asked: number;
  /** Addresses to ask. */
  total: number;
  /** BookManagers found by this look. */
  found: number;
  /** Whether a look has ended since this start. */
  done: boolean;
  /** When the last look began (ms; 0 = never). */
  at: number;
  /** Set to end a running look. */
  stop: boolean;
}

/** The servers known. */
const servers: Server[] = [];
/** The Public library's list (Web-libraries.md; the Worker on the library's own address serves it, the books and /slice). */
const PUBLIC_LIST = 'https://public.libunum.com/library.json';
/** The Public library's /slice (the player's address for a book's sound). */
const PUBLIC_SLICE = 'https://public.libunum.com/slice';
/** The Public library's list is asked again this often while it does not answer, ms. */
const PUBLIC_RETRY_MS = 60000;
/** ... and this often once it has, ms. */
const PUBLIC_AGAIN_MS = 1800000;
/** The libraries a reader shows. */
export type LibraryId = 'private' | 'public' | 'usb';
/** Their names, as every reader's. */
export const LIBRARY_NAMES: Record<LibraryId, string> = {private: 'Private', public: 'Public', usb: 'USB'};
/** A stick taken out has its books shown, faint, this long, ms. */
const GONE_MS = 4000;
/** While USB is shown the sticks are asked for this often, ms (a TV tells of them too). */
const STICKS_MS = 5000;
/** The Public library, as a server (never in `servers`). */
const PUBLIC: Server = {
  web: PUBLIC_LIST, id: 'public', name: 'Public library', nick: '', host: '', port: 0, others: [], token: '',
  session: '', state: 'checking', link: NEED_LINK, changes: '', libraries: [], note: '', books: [], listed: false,
  askAt: 0, checkedAt: 0, fails: 0, silentSince: 0, busy: false
};
/** The library USB, as a server (never in `servers`). */
const USB: Server = {
  usb: true, id: 'usb', name: 'USB stick', nick: '', host: '', port: 0, others: [], token: '', session: '', state: 'books',
  link: NEED_LINK, changes: '', libraries: [], note: '', books: [], listed: false, askAt: 0, checkedAt: 0, fails: 0, silentSince: 0, busy: false
};
/** The library shown (null = not settled yet: startServers). */
let shown: LibraryId | null = null;
/** The look. */
const look: Look = {running: false, asked: 0, total: 0, found: 0, done: false, at: 0, stop: false};
/** This TV's address ('' = not known: no look). */
let tvAddress = '';
/** This reader's id. */
let readerId = '';
/** Who is told when anything here changes. */
const listeners: (() => void)[] = [];
/** Whether the listeners are due to be told. */
let due = false;

/**
 * Tells the listeners, once a turn however much changed.
 */
function changed(): void {
  if (!due) {
    due = true;
    setTimeout(() => {
      due = false;
      listeners.forEach((fn) => fn());
    }, 0);
  }
}

/**
 * Names somebody to tell when the servers, their books or the look change.
 * @param fn called then.
 */
export function onServersChanged(fn: () => void): void {
  listeners.push(fn);
}

/**
 * A server's name as a reader shows it: its nick, else its name without
 * "BookManager on", else its address.
 * @param server the server.
 * @returns the name.
 */
export function shownName(server: Server): string {
  return server.nick || server.name.replace(/^BookManager on /, '') || server.host || 'Private Server';
}

/**
 * A server's state as the link panel's row says it (ui-design 5).
 * @param server the server.
 * @returns the words.
 */
export function stateWords(server: Server): string {
  switch (server.state) {
    case 'not paired': return server.link < NEED_LINK ? 'needs updating' : 'not paired';
    case 'checking': return 'paired - checking';
    case 'getting': return 'paired - getting its books';
    case 'books': return !server.libraries.length ? 'paired - no library' + (server.note ? ' (' + server.note + ')' : '') :
      'paired - ' + server.books.length + (server.books.length === 1 ? ' book' : ' books');
    case 'not answering': return 'paired - not answering';
    case 'not checked': return 'paired - could not be checked';
    case 'needs updating': return 'paired - needs updating';
    default: return 'paired - not on the network';
  }
}

/**
 * Whether a source can be read now: its server answers and has it.
 * @param server the server.
 * @param library the library.
 * @returns the answer.
 */
function readable(server: Server, library: Library): boolean {
  return server.state === 'books' && library.here && library.listed;
}

/**
 * A source's name as a reader shows it (Link-libraries 8, "Words shown").
 * @param server the server.
 * @param library the library (null = the Public library's own).
 * @returns the words.
 */
export function sourceName(server: Server, library: Library | null): string {
  const name = shownName(server);
  if (!library || server.usb) {
    return name;
  }
  if (!library.here || server.state !== 'books') {
    return (library.name || 'Library') + (library.name ? ' - last in ' : ' last in ') + name;
  }
  return library.name ? library.name + ' - in ' + name :
    server.libraries.filter((l) => l.here).length > 1 ? name + ' - ' + library.id.substring(0, 4) : name;
}

/**
 * The library a book's keys name: a stick's is the same for every stick.
 * The TV names a stick anew when it is found again (removable_sda1 before
 * the night, removable_sdb1 after it - the log of 2026-12-29 23:14): under
 * that name everything kept of its books was lost to it (zip 18).
 * @param book the book.
 * @returns the library's id for a key.
 */
function keyId(book: Book): string {
  return !book.library ? book.server.id : book.server.usb ? 'stick-any' : book.library.id;
}

/**
 * What a book is kept by wherever its card is: its library and its path
 * (a Public book: "public" and its path).
 * @param book the book.
 * @returns the key.
 */
export function libraryKey(book: Book): string {
  return keyId(book) + ' ' + book.path;
}

/**
 * What one copy is kept by: its source - library, then server - and its path.
 * @param book the book.
 * @returns the key.
 */
export function sourceKey(book: Book): string {
  return (book.library ? keyId(book) + '@' : '') + book.server.id + ' ' + book.path;
}

/**
 * A server's books made from its libraries'.
 * @param server the server.
 */
function gather(server: Server): void {
  server.books = [];
  for (const library of server.libraries) {
    for (const book of library.books) {
      server.books.push(book);
    }
  }
  server.listed = server.state !== 'not paired' && server.askAt > 0 &&
    server.libraries.every((l) => !l.here || l.listed);
}

/**
 * Drops a source (whoever still holds it finds it not here).
 * @param server the server.
 * @param library the library.
 */
function drop(server: Server, library: Library): void {
  library.here = false;
  server.libraries = server.libraries.filter((l) => l !== library);
  gather(server);
}

/**
 * A library a server says it has not any more goes from it as soon as the
 * library can be read in another server; the last source of a library
 * stays, its books unavailable (Link-libraries 8). A server that is only
 * away has said nothing: its sources stay.
 */
function settleSources(): void {
  for (const server of servers) {
    for (const library of server.libraries.slice(0)) {
      if (library.here) {
        continue;
      }
      const other = servers.filter((s) => s !== server &&
        s.libraries.some((l) => l.id === library.id && readable(s, l)))[0];
      if (other) {
        log('library: ' + (library.name ? '"' + library.name + '"' : library.id.substring(0, 8)) + ' is in "' +
          shownName(other) + '" now, no longer in "' + shownName(server) + '"');
        drop(server, library);
      }
    }
  }
}

/**
 * Writes the servers to what is kept.
 */
function keep(): void {
  const kept = load();
  kept.servers = servers.slice(0, 32).map((s): KeptServer => ({
    id: s.id, name: s.name, nick: s.nick, host: s.host, port: s.port, others: s.others.slice(0, 8), token: s.token
  }));
  save();
}

/**
 * What is shown for a book before the book itself is read.
 * @param name its file name.
 * @returns the title.
 */
function titleOf(name: string): string {
  return name.replace(/\.(epub|m4b|m4a|mp3)$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim() || name;
}

/**
 * Takes a BookManager that answered /info at an address: a known one's
 * address is learnt (and it comes back by itself when it was away), a new
 * one is listed "not paired".
 * @param host where it answered.
 * @param port its port there.
 * @param info what it said.
 * @returns true when it was not known before.
 */
function found(host: string, port: number, info: Info): boolean {
  const known = servers.filter((s) => s.id === info.id)[0];
  if (!known) {
    servers.push({
      id: info.id, name: info.name, nick: info.nick, host: host, port: port, others: [], token: '', session: '',
      state: 'not paired', link: info.link, changes: '', libraries: [], note: '', books: [], listed: false, askAt: 0,
      checkedAt: Date.now(), fails: 0, silentSince: 0, busy: false
    });
    log('servers: found "' + (info.nick || info.name) + '" at ' + host + ':' + port + ' - link ' + info.link +
      (info.version ? ', version ' + info.version : '') + ', not paired');
    keep();
    changed();
    return true;
  }
  // (its name as it says it now)
  known.name = info.name;
  known.nick = info.nick;
  known.link = info.link;
  if (known.host === host && known.port === port) {
    return false;
  }
  if (!known.host || known.state === 'not answering' || known.state === 'not on the network') {
    // it was away, or its place was never known: this is where it is now
    if (known.host && known.others.indexOf(known.host) < 0) {
      known.others.unshift(known.host);
    }
    known.others = known.others.filter((o) => o !== host);
    known.host = host;
    known.port = port;
    known.fails = 0;
    known.checkedAt = 0;
    known.state = known.token ? 'checking' : 'not paired';
    log('servers: "' + shownName(known) + '" is at ' + host + ':' + port + ' now');
    setTimeout(turn, 0);
  } else if (port === known.port && known.others.indexOf(host) < 0 && known.others.length < 8) {
    known.others.push(host);
    log('servers: "' + shownName(known) + '" answers at ' + host + ' too');
  } else {
    return false;
  }
  keep();
  changed();
  return false;
}

/**
 * Asks a proved server which libraries it has, and for the books of each
 * that is new in it or whose revision is another.
 * @param server the server.
 * @returns false when it did not answer or refused us (its pairing is then proved anew); a 503 changes nothing.
 */
async function ask(server: Server): Promise<boolean> {
  const got = await askLibraries(server, readerId);
  if (!got.libraries) {
    log('servers: "' + shownName(server) + '" - its libraries: ' + got.why);
    return got.status === 503;
  }
  server.askAt = Date.now() + BOOKS_MS;
  server.note = got.note;
  const toAsk: Library[] = [];
  for (const library of server.libraries) {
    if (library.here && !got.libraries.some((l) => l.id === library.id)) {
      library.here = false;
      log('library: ' + (library.name ? '"' + library.name + '"' : library.id.substring(0, 8)) + ' is no longer in "' +
        shownName(server) + '"');
    }
  }
  for (const said of got.libraries) {
    let library = server.libraries.filter((l) => l.id === said.id)[0];
    if (!library) {
      library = {id: said.id, name: said.name, revision: '', here: true, listed: false, books: []};
      server.libraries.push(library);
    }
    library.here = true;
    library.name = said.name;
    if (!said.ready) {
      // (still being read there: asked again at the next turn, nothing taken off)
      server.askAt = Date.now() + CHECK_MS;
    } else if (!library.listed || library.revision !== said.revision) {
      toAsk.push(library);
    }
  }
  gather(server);
  let fine = true;
  for (const library of toAsk) {
    const list = await askBooks(server, readerId, library.id);
    if (!list.books) {
      log('servers: "' + sourceName(server, library) + '" - its books: ' + list.why);
      server.askAt = Date.now() + CHECK_MS;
      if (list.status === 409) {
        library.here = false;
      } else if (list.status !== 503) {
        fine = false;
        break;
      }
      continue;
    }
    const before = library.books.length;
    library.books = joinParts(list.books.map((b): Book => ({
      server: server, library: library, path: b.path, name: b.name, title: titleOf(b.name), size: b.size,
      modified: b.modified
    })));
    if (!library.listed || library.books.length !== before) {
      log('servers: "' + shownName(server) + '" lists ' + library.books.length + ' book(s) in ' + list.books.length + ' file(s) of library ' +
        library.id.substring(0, 8) + (library.name ? ' "' + library.name + '"' : ''));
    }
    library.revision = list.revision;
    library.listed = true;
  }
  if (!got.libraries.length && server.state !== 'books') {
    log('servers: "' + shownName(server) + '" has no library' + (server.note ? ' (' + server.note + ')' : ''));
  }
  // (one library that can be read is enough; none at all is an answer too)
  if (!got.libraries.length || server.libraries.some((l) => l.here && l.listed)) {
    server.state = 'books';
  }
  gather(server);
  settleSources();
  return fine;
}

/**
 * Asks one server: a paired one for its proof (and, proved, for its books
 * when they are due), one not paired whether it is still there.
 * @param server the server.
 */
async function check(server: Server): Promise<void> {
  server.busy = true;
  server.checkedAt = Date.now();
  try {
    if (!server.token) {
      const info = await askInfo(server.host, server.port, 3000);
      if (info && info.id === server.id) {
        server.fails = 0;
        server.link = info.link;
        if (info.name !== server.name || info.nick !== server.nick) {
          server.name = info.name;
          server.nick = info.nick;
          keep();
        }
      } else if (++server.fails >= 3) {
        // it was only ever found, and is gone: no row for it
        log('servers: "' + shownName(server) + '" (not paired) is gone from ' + server.host);
        servers.splice(servers.indexOf(server), 1);
        keep();
      }
      return;
    }
    const was = server.state;
    // A CALLER KEEPS ONE SESSION PER SERVER (Link-protocol 12b): every proof is a NEW one, and the server
    // keeps a caller's newest few - a proof every 10 s would end the session a playing book's /slice address
    // holds within the minute. So a server that has proved is asked only whether it is still there (/info,
    // nothing of ours in it), and for its books by the session it gave (a signed call keeps that in use; "session
    // gone" proves anew - Link.call). It proves again when it has not answered, or answers as another.
    if (server.session && (was === 'books' || was === 'getting')) {
      const asked = Date.now();
      const info = await askInfo(server.host, server.port, 3000);
      if (!info && !server.silentSince) {
        server.silentSince = asked;
        log('servers: "' + shownName(server) + '" did not say it is there (' + Math.round((Date.now() - asked) / 100) / 10 +
          ' s) - asked again at once');
      }
      if (info && info.id === server.id && info.link >= NEED_LINK) {
        server.fails = 0;
        if (info.name !== server.name || info.nick !== server.nick) {
          server.name = info.name;
          server.nick = info.nick;
          keep();
        }
        // ("changes" another: a card swapped, a book added - asked at once)
        const due = info.changes !== server.changes || Date.now() >= server.askAt;
        server.changes = info.changes;
        // (its libraries refused - the pairing gone there, say: the proof below finds out what it is)
        if (!due || await ask(server)) {
          return;
        }
      }
    }
    const proved = await prove(server, readerId);
    if (proved.info && proved.why !== 'other' && (proved.info.name !== server.name || proved.info.nick !== server.nick)) {
      server.name = proved.info.name;
      server.nick = proved.info.nick;
      keep();
    }
    if (proved.info && proved.why !== 'other') {
      server.link = proved.info.link;
    }
    if (proved.why === '' && proved.info) {
      if (server.silentSince) {
        log('servers: "' + shownName(server) + '" answers again - ' + Math.round((Date.now() - server.silentSince) / 1000) +
          ' s after the first asking it did not answer');
        server.silentSince = 0;
      }
      server.fails = 0;
      server.changes = proved.info.changes;
      if (was !== 'books' && was !== 'getting') {
        log('servers: "' + shownName(server) + '" at ' + server.host + ':' + server.port + ' proved our pairing (link ' + server.link + ')');
        // (its libraries first: a card may have been swapped while it was away)
        server.state = 'getting';
        // (where it answered is where it is asked first at the next start)
        keep();
        changed();
      }
      await ask(server);
      return;
    }
    if (proved.why === 'no answer') {
      server.silentSince = server.silentSince || server.checkedAt;
      server.fails++;
      // (a whole look that did not find it has said "not on the network": that stands until it answers)
      server.state = was === 'not on the network' ? was : 'not answering';
      if (was !== server.state) {
        log('servers: "' + shownName(server) + '" at ' + server.host + ':' + server.port + ' - ' + proved.words);
      }
      // another address of its own first; then, once, a look: it may have moved
      if (server.others.length) {
        server.others.push(server.host);
        server.host = server.others.shift() as string;
      }
      if (server.fails === 2 && Date.now() - look.at > LOOK_PAUSE_MS) {
        startLook();
      }
      return;
    }
    if (proved.why === 'not paired') {
      // the server's word that the pairing is gone: forgotten here too
      log('servers: "' + shownName(server) + '" holds no pairing with this reader any more - forgotten here');
      server.token = '';
      server.session = '';
      server.state = 'not paired';
      server.libraries.slice(0).forEach((l) => drop(server, l));
      server.askAt = 0;
      gather(server);
      keep();
      return;
    }
    server.state = proved.why === 'old link' ? 'needs updating' : 'not checked';
    if (was !== server.state) {
      log('servers: "' + shownName(server) + '" at ' + server.host + ':' + server.port + ' - ' + proved.words);
    }
  } finally {
    server.busy = false;
    changed();
  }
}

/**
 * One turn, every second: whoever is due is asked.
 */
function turn(): void {
  turnPublic();
  turnUsb();
  const now = Date.now();
  for (const server of servers.slice(0)) {
    if (!server.busy && server.host && now - server.checkedAt >= CHECK_MS) {
      void check(server);
    }
  }
  // a paired server that is away may be at another address by now
  if (!look.running && now - look.at > LOOK_AGAIN_MS &&
      servers.some((s) => !!s.token && s.fails >= 2)) {
    startLook();
  }
}

/**
 * Asks a server now (its row chosen in the link panel).
 * @param server the server.
 */
export function askAgain(server: Server): void {
  server.checkedAt = 0;
  turn();
}

/** Whether the TV's cross-origin rule was found to stand between the reader and a server (said once). */
let walled = false;

/**
 * A TV MAY HOLD A PACKAGED APP TO A BROWSER'S CROSS-ORIGIN RULE
 * (notes/Tizen.md 4; no server here sends the headers): an address that gave a look nothing is asked once
 * more in a way that reads nothing. If it answers that, something is there
 * and the TV keeps it from the reader - the log says so.
 * @param host the address.
 */
function lookForWall(host: string): void {
  if (walled) {
    return;
  }
  void answersAt('http://' + host + ':' + LINK_HTTP_PORT + '/info').then((there) => {
    if (there && !walled) {
      walled = true;
      log('look: SOMETHING ANSWERS AT ' + host + ':' + LINK_HTTP_PORT + ' AND THE READER MAY NOT READ IT - this TV holds ' +
        'the app to the cross-origin rule: the server must send Access-Control-Allow-Origin');
      changed();
    }
  });
}

/**
 * Whether a server answers that this TV keeps from the reader.
 * @returns the answer.
 */
export function walledOff(): boolean {
  return walled;
}

/**
 * "Look on this network": every address of the TV's network (a.b.c.1 -
 * 254) asked for /info on the link's first port, LOOK_AT_ONCE at a time.
 * @returns false when it cannot begin (one runs, or the TV's address is not known).
 */
export function startLook(): boolean {
  if (look.running || !isAddress(tvAddress)) {
    return false;
  }
  const parts = tvAddress.split('.');
  let next = 1;
  let busy = 0;
  look.running = true;
  look.stop = false;
  look.asked = 0;
  look.total = 253;
  look.found = 0;
  look.at = Date.now();
  log('look: asking ' + parts[0] + '.' + parts[1] + '.' + parts[2] + '.1 - 254 for BookManager ...');
  // Asks the next addresses; ends the look when all were asked (or it was stopped).
  const more = (): void => {
    while (busy < LOOK_AT_ONCE && next <= 254 && !look.stop) {
      const host = parts[0] + '.' + parts[1] + '.' + parts[2] + '.' + next++;
      if (host === tvAddress) {
        continue;
      }
      busy++;
      void askInfo(host, LINK_HTTP_PORT, LOOK_WAIT_MS).then((info) => {
        busy--;
        look.asked++;
        if (info && found(host, LINK_HTTP_PORT, info)) {
          look.found++;
        }
        if (!info) {
          lookForWall(host);
        }
        changed();
        more();
      });
    }
    if (busy === 0 && look.running && (next > 254 || look.stop)) {
      look.running = false;
      look.done = !look.stop;
      log('look: ' + (look.stop ? 'stopped after ' : 'asked ') + look.asked + ' addresses in ' +
        Math.round((Date.now() - look.at) / 100) / 10 + ' s - ' + servers.length + ' BookManager(s) known, ' +
        look.found + ' new');
      if (look.done) {
        // a paired one that still does not answer after a whole look is not on this network
        for (const server of servers) {
          if (server.token && (!server.host || server.state === 'not answering')) {
            server.state = 'not on the network';
          }
        }
      }
      changed();
    }
  };
  changed();
  more();
  return true;
}

/**
 * The Private library panel was opened (zip 20): a look by itself, unless one began within the last LOOK_PAUSE_MS. A
 * server new on the network is not looked for otherwise while the known ones answer.
 */
export function lookForPanel(): void {
  if (Date.now() - look.at > LOOK_PAUSE_MS && startLook()) {
    log('look: begun by the panel');
  }
}

/**
 * Ends a running look.
 */
export function stopLook(): void {
  if (look.running) {
    look.stop = true;
  }
}

/**
 * How the look stands.
 * @returns it.
 */
export function theLook(): Look {
  return look;
}

/**
 * Whether a look can be made at all (the TV's address is known).
 * @returns the answer.
 */
export function canLook(): boolean {
  return isAddress(tvAddress);
}

/**
 * The servers, paired ones first, then by name.
 * @returns them.
 */
export function theServers(): Server[] {
  return servers.slice(0).sort((a, b) => {
    if (!a.token !== !b.token) {
      return a.token ? -1 : 1;
    }
    const x = shownName(a).toLowerCase();
    const y = shownName(b).toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

/**
 * Whether a text kept is a library's id.
 * @param text the text.
 * @returns the answer.
 */
function isLibrary(text: string): text is LibraryId {
  return text === 'public' || text === 'private' || text === 'usb';
}

/**
 * The library shown.
 * @returns 'public', 'private' or 'usb'.
 */
export function libraryShown(): LibraryId {
  if (!shown) {
    // (asked before startServers - the library's first drawing: as startPublic will settle it)
    let chosen = '';
    try {
      chosen = window.localStorage.getItem('readerLibrary') || '';
    } catch (e) {
      // (none kept)
    }
    return isLibrary(chosen) ? chosen : load().servers.some((k) => !!k.token) ? 'private' : 'public';
  }
  return shown;
}

/**
 * The Public library, as a server (its state, its books).
 * @returns it.
 */
export function thePublic(): Server {
  return PUBLIC;
}

/**
 * The library USB, as a server (its sticks are its libraries).
 * @returns it.
 */
export function theUsb(): Server {
  return USB;
}

/**
 * Shows a library, and keeps the choice. Public: its list asked now.
 * @param id the library.
 */
export function showLibrary(id: LibraryId): void {
  if (shown === id) {
    return;
  }
  shown = id;
  try {
    window.localStorage.setItem('readerLibrary', id);
  } catch (e) {
    // (not kept: this run only)
  }
  log('library: ' + LIBRARY_NAMES[id] + ' shown');
  if (id === 'usb') {
    USB.checkedAt = 0;
    turnUsb();
  }
  if (id === 'public' && !PUBLIC.listed) {
    PUBLIC.checkedAt = 0;
    turnPublic();
  }
  changed();
}

/**
 * The servers the shown library's books come from: the Public library, or
 * the BookManagers.
 * @returns them.
 */
export function theSources(): Server[] {
  return libraryShown() === 'public' ? [PUBLIC] : libraryShown() === 'usb' ? [USB] : theServers();
}

/**
 * Every server whose books are kept: the BookManagers, the Public library and USB.
 * @returns them.
 */
export function allSources(): Server[] {
  return theServers().concat([PUBLIC, USB]);
}

/**
 * Every book of every library (the covers kept are pruned by it).
 * @returns the books.
 */
export function allBooks(): Book[] {
  const all: Book[] = [];
  for (const server of allSources()) {
    for (const book of server.books) {
      all.push(book);
    }
  }
  return all;
}

/**
 * Every listed book of the library shown, by title.
 * @returns the books.
 */
export function theBooks(): Book[] {
  const all: Book[] = [];
  for (const server of theSources()) {
    for (const book of server.books) {
      all.push(book);
    }
  }
  return all.sort((a, b) => {
    const x = a.title.toLowerCase();
    const y = b.title.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

/**
 * Whether a book can be read now: its server has proved the pairing and answers.
 * @param book the book.
 * @returns the answer.
 */
export function available(book: Book): boolean {
  return book.library ? readable(book.server, book.library) : book.server.state === 'books';
}

/**
 * What a refused call says of its book's source (Link-libraries 7,
 * "Errors"): 409 - the library is not there now; 404 - the book is not:
 * the server is asked again at once, nothing is taken off by it.
 * @param book the book.
 * @param status the answer's status.
 */
function refused(book: Book, status: number): void {
  if (!book.library || (status !== 409 && status !== 404)) {
    return;
  }
  if (status === 409 && book.library.here) {
    log('library: "' + shownName(book.server) + '" says that ' + (book.library.name ? '"' + book.library.name + '"' :
      book.library.id.substring(0, 8)) + ' is not in it now');
    book.library.here = false;
  }
  if (status === 404) {
    book.library.revision = '';
  }
  book.server.askAt = 0;
  book.server.checkedAt = 0;
  changed();
}

/**
 * A Public book's address: its path beside the list, or its own https address.
 * @param book the book.
 * @returns the address.
 */
function webUrl(book: Book): string {
  return /^https:/.test(book.path) ? book.path : PUBLIC_LIST.replace(/[^/]*$/, '') + encodeURI(book.path);
}

/**
 * Whether a server is known to be away: it has not answered twice running
 * (once is not enough - a panel at the WiFi's edge misses one).
 * @param server the server.
 * @returns the answer.
 */
function knownAway(server: Server): boolean {
  return !server.web && !server.usb && server.fails >= 2 && (server.state === 'not answering' || server.state === 'not on the network');
}

/** The servers that do not know /playing: a server's id -> the session it said so in (asked again in its next). */
const noPlaying: Record<string, string> = {};
/** The servers that took it, for the log: said once. */
const tookPlaying: Record<string, boolean> = {};

/**
 * Tells a book's server what is heard of it (Playing.ts): POST /playing. Never fails, and nothing here goes by it.
 * @param book the file heard.
 * @param state 'playing', 'paused' or 'stopped'.
 * @param timeoutMs how long the server is given.
 */
export async function sayPlaying(book: Book, state: string, timeoutMs: number): Promise<void> {
  const server = book.server;
  if (server.web || server.usb || !server.token || !server.session || !book.library || knownAway(server) ||
      noPlaying[server.id] === server.session) {
    return;
  }
  try {
    const answer = await call(server, readerId, 'POST', '/playing', [['library', book.library.id], ['path', book.path],
      ['state', state]], {timeoutMs: timeoutMs});
    if (answer.status === 200) {
      if (!tookPlaying[server.id]) {
        tookPlaying[server.id] = true;
        log('playing: "' + shownName(server) + '" is told what is heard');
      }
    } else if (answer.status >= 400 && answer.status !== 401 && answer.status !== 409 && answer.status !== 429 &&
        answer.status !== 503 && tidy(jsonOf(answer).error).indexOf('no such book') < 0) {
      noPlaying[server.id] = server.session;
      log('playing: "' + shownName(server) + '" does not know the call (HTTP ' + answer.status + ') - not told in this session');
    }
  } catch (e) {
    log('playing: ' + tidy(String(e)));
  }
}

/**
 * Bytes of a book by a signed call: GET /book with offset and length
 * (Link-protocol 5; a reader asks 512 KiB at most at a time - 7).
 * @param book the book (its server proved).
 * @param offset the first byte.
 * @param length how many.
 * @param timeoutMs how long the server is given.
 * @returns the answer (status 200 with the bytes, or why not).
 */
export function readBook(book: Book, offset: number, length: number, timeoutMs = 15000): Promise<Answer> {
  if (book.server.web) {
    // the Public library: a Range read - 206 with exactly those bytes is the 200 of /book
    return http({
      method: 'GET', url: webUrl(book), headers: {Range: 'bytes=' + offset + '-' + (offset + length - 1)},
      binary: true, timeoutMs: 20000
    }).then((answer) => {
      if (answer.status === 206 || (answer.status === 200 && offset === 0 && answer.bytes.length === length)) {
        answer.status = 200;
      }
      return answer;
    });
  }
  if (book.server.usb) {
    return readUsb(book, offset, length);
  }
  if (knownAway(book.server)) {
    // (zip 02: not waited 15 s for what cannot come - it is asked whether it is back every CHECK_MS)
    return Promise.resolve({
      status: 0, text: '', bytes: new Uint8Array(0), ms: 0, why: 'its server is away', header: () => ''
    });
  }
  return call(book.server, readerId, 'GET', '/book', [['library', book.library ? book.library.id : ''],
    ['path', book.path], ['offset', offset], ['length', length]], {binary: true, timeoutMs: timeoutMs}).then((answer) => {
    refused(book, answer.status);
    return answer;
  });
}

/**
 * The address the player is given for part of a book (a signed /slice -
 * Link.sliceUrl; never logged).
 * @param book the book (its server proved).
 * @param offset the part's first byte.
 * @param length its length.
 * @param type its media type.
 * @returns the address ('' = its server cannot give one now).
 */
export function sliceOf(book: Book, offset: number, length: number, type: string): string {
  if (book.server.web) {
    return available(book) ? PUBLIC_SLICE + '?path=' + encodeURIComponent(book.path) + '&offset=' + offset +
      '&length=' + length + '&type=' + encodeURIComponent(type) : '';
  }
  if (book.server.usb) {
    // (a whole file has an address of the TV's own; a part of one has none - Sound.ts feeds it)
    return !available(book) || !book.library ? '' : (offset === 0 && length === book.size && addressOf(book.library.name + '/' + book.path)) ||
      NO_ADDRESS + book.library.name + '/' + book.path + '#' + offset;
  }
  return available(book) && book.library ? sliceUrl(book.server, readerId, book.library.id, book.path, offset, length, type) : '';
}

/**
 * Asks a server to show a pairing code (6a).
 * @param server the server.
 * @returns '' when it shows one now, else why not.
 */
export function pairAsk(server: Server): Promise<string> {
  log('pair: asking "' + shownName(server) + '" for a code');
  return askPair(server.host, server.port, readerId);
}

/**
 * Sends the code typed; paired, the token is kept under the server's id
 * and the server is asked to prove it at once.
 * @param server the server.
 * @param code the 6 digits.
 * @returns '' when paired, else why not.
 */
export async function pairConfirm(server: Server, code: string): Promise<string> {
  const got = await confirmPair(server.host, server.port, readerId, code);
  if (!got.token) {
    log('pair: "' + shownName(server) + '" - not paired: ' + got.why);
    return got.why;
  }
  log('pair: PAIRED with "' + shownName(server) + '"');
  // (a pairing made: its library is the one shown - Web-libraries.md)
  showLibrary('private');
  server.token = got.token;
  server.session = '';
  server.state = 'checking';
  server.fails = 0;
  server.checkedAt = 0;
  server.askAt = 0;
  keep();
  changed();
  turn();
  return '';
}

/**
 * Asks one address whether a BookManager is there (the page's own
 * "?bm=address" - a computer has no TV to tell the network's addresses).
 * @param host the address.
 * @param port the port.
 */
export async function tryAddress(host: string, port: number): Promise<void> {
  const info = await askInfo(host, port, 3000);
  if (info) {
    found(host, port, info);
  } else {
    log('servers: no BookManager answers at ' + host + ':' + port);
  }
}

/**
 * Begins: the kept servers, each asked at once; a look when nothing has
 * an address, or a pairing has none.
 * @param address this TV's address ('' = not known).
 */
export function startServers(address: string): void {
  const kept = load();
  readerId = kept.id;
  tvAddress = isAddress(address) ? address : '';
  for (const k of kept.servers) {
    servers.push({
      id: k.id, name: k.name, nick: k.nick, host: k.host, port: k.port, others: k.others.slice(0), token: k.token,
      session: '', state: k.token ? (k.host ? 'checking' : 'not on the network') : 'not paired', link: NEED_LINK,
      changes: '', libraries: [], note: '', books: [], listed: false, askAt: 0, checkedAt: 0, fails: 0, silentSince: 0, busy: false
    });
  }
  log('servers: ' + servers.length + ' kept, ' + servers.filter((s) => s.token).length + ' of them paired');
  startPublic();
  startUsb();
  setInterval(turn, 1000);
  turn();
  if (!servers.some((s) => !!s.host) || servers.some((s) => !!s.token && !s.host)) {
    startLook();
  }
  changed();
}

/** A Public book as kept between runs. */
interface KeptWebBook {
  /** Its path. */
  path: string;
  /** Its size. */
  size: number;
}

/**
 * Makes the Public library's books from its list's entries.
 * @param entries path and size of each.
 */
function setPublicBooks(entries: KeptWebBook[]): void {
  PUBLIC.books = entries.map((e): Book => {
    const name = e.path.replace(/^.*\//, '');
    return {
      server: PUBLIC, library: null, path: e.path, name: name, size: e.size, modified: '',
      title: titleOf(name.replace(/-+/g, ' ')).replace(/\b[a-z]/g, (c) => c.toUpperCase())
    };
  });
}

/**
 * Whether this TV says it has no network (zip 40: the words say "No
 * network", not that a library is not answering).
 * @returns true when the engine says it is offline.
 */
export function noNetwork(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * The network came back (the engine's "online"): every library is asked at
 * once, not at its next turn - the Public library's list waited up to a
 * minute (zip 40). Gone ("offline"): the words change at once.
 */
function watchNetwork(): void {
  window.addEventListener('online', () => {
    log('network: back - every library asked now');
    PUBLIC.checkedAt = 0;
    for (const server of servers) {
      server.checkedAt = 0;
    }
    turn();
    changed();
  });
  window.addEventListener('offline', () => {
    log('network: gone (the engine says so)');
    changed();
  });
}

/**
 * Begins the Public library: its list as kept (faint until it answers),
 * the library shown settled.
 */
function startPublic(): void {
  watchNetwork();
  try {
    const kept = JSON.parse(window.localStorage.getItem('readerPublic') || '[]') as KeptWebBook[];
    if (Array.isArray(kept)) {
      setPublicBooks(kept.filter((k) => k && typeof k.path === 'string' && k.size > 0));
    }
  } catch (e) {
    // (none kept)
  }
  let chosen = '';
  try {
    chosen = window.localStorage.getItem('readerLibrary') || '';
  } catch (e) {
    // (none kept)
  }
  shown = isLibrary(chosen) ? chosen : servers.some((s) => !!s.token) ? 'private' : 'public';
  log('library: ' + LIBRARY_NAMES[shown] + ' shown' + (chosen ? '' : ' (none chosen yet)') +
    ' - Public: ' + PUBLIC.books.length + ' book(s) kept');
}

/**
 * The Public library's list is asked when it is due - only while it is the
 * library shown.
 */
function turnPublic(): void {
  if (libraryShown() !== 'public' || PUBLIC.busy) {
    return;
  }
  const now = Date.now();
  if (PUBLIC.checkedAt && now - PUBLIC.checkedAt < (PUBLIC.listed ? PUBLIC_AGAIN_MS : PUBLIC_RETRY_MS)) {
    return;
  }
  PUBLIC.busy = true;
  PUBLIC.checkedAt = now;
  void listPublic().then(() => {
    PUBLIC.busy = false;
    changed();
  });
}

/**
 * Asks for the Public library's list; a book listed without its size is
 * asked for its first byte (its size is Content-Range's).
 */
async function listPublic(): Promise<void> {
  const answer = await http({method: 'GET', url: PUBLIC_LIST, timeoutMs: 15000});
  const books = jsonOf(answer).books;
  if (answer.status !== 200 || !Array.isArray(books)) {
    PUBLIC.fails++;
    if (PUBLIC.state !== 'not answering' || PUBLIC.fails === 1) {
      log('public: its list - ' + (answer.status ? 'HTTP ' + answer.status : answer.why) +
        (noNetwork() ? ' - this TV has no network' : '') + ' (asked again in a minute, or when the network is back)');
    }
    // (listed this run already: its books stay readable - only the list could not be read again)
    if (!PUBLIC.listed) {
      PUBLIC.state = 'not answering';
    }
    return;
  }
  const entries: KeptWebBook[] = [];
  for (const b of books as Record<string, unknown>[]) {
    if (!b || typeof b.path !== 'string' || !b.path || b.streamable === false) {
      continue;
    }
    let size = typeof b.size === 'number' && b.size > 0 ? b.size : 0;
    if (!size) {
      const known = PUBLIC.books.filter((k) => k.path === b.path)[0];
      size = known ? known.size : 0;
    }
    if (!size) {
      const first = await http({
        method: 'GET', url: webUrl({server: PUBLIC, library: null, path: b.path, name: '', title: '', size: 0, modified: ''}),
        headers: {Range: 'bytes=0-0'}, binary: true, timeoutMs: 15000
      });
      const m = /\/(\d+)\s*$/.exec(first.header('Content-Range'));
      size = m ? Number(m[1]) : 0;
    }
    if (size > 0) {
      entries.push({path: b.path, size: size});
    }
  }
  setPublicBooks(entries);
  try {
    window.localStorage.setItem('readerPublic', JSON.stringify(entries));
  } catch (e) {
    // (not kept: asked again at the next start)
  }
  if (!PUBLIC.listed || PUBLIC.fails) {
    log('public: ' + entries.length + ' book(s) listed in ' + answer.ms + ' ms');
  }
  PUBLIC.fails = 0;
  PUBLIC.listed = true;
  PUBLIC.state = 'books';
}

/**
 * Bytes of a book on a stick, as a server's answer.
 * @param book the book.
 * @param offset the first byte.
 * @param length how many.
 * @returns the answer: 200 with the bytes, or 0 and why not.
 */
async function readUsb(book: Book, offset: number, length: number): Promise<Answer> {
  const started = Date.now();
  const answer: Answer = {status: 0, text: '', bytes: new Uint8Array(0), ms: 0, why: '', header: () => ''};
  if (!book.library || !book.library.here) {
    answer.why = 'the stick is not in the TV';
    return answer;
  }
  try {
    answer.bytes = await readStick(book.library.name, book.path, offset, length);
    answer.status = 200;
  } catch (e) {
    answer.why = tidy(String(e && (e as Error).message || e));
  }
  answer.ms = Date.now() - started;
  return answer;
}

/** Whether the user was asked for leave to read a stick (a TV that asks). */
let usbAsked = false;
/** Why the sticks could not be read when last asked for ('' = they could). */
let usbWhy = '';
/** The sticks there have been in this run, by label: one put back is the same again to a book that was open. */
const sticksSeen: Record<string, Library> = {};

/**
 * Makes USB's books of the sticks' that are there, or were a moment ago.
 */
function gatherUsb(): void {
  USB.books = [];
  for (const library of USB.libraries) {
    for (const book of library.books) {
      USB.books.push(book);
    }
  }
  // (with no stick nothing is known to be gone: what was read of its books is kept for when it is back)
  USB.listed = USB.libraries.length > 0 && USB.libraries.every((l) => l.here && l.listed);
}

/**
 * A stick was taken out - or its TV was off.
 * @param label its label.
 */
function stickGone(label: string): void {
  const library = USB.libraries.filter((l) => l.name === label && l.here)[0];
  if (!library) {
    return;
  }
  library.here = false;
  library.listed = false;
  shutStick();
  gatherUsb();
  setTimeout(() => {
    if (!library.here) {
      USB.libraries = USB.libraries.filter((l) => l !== library);
      gatherUsb();
      changed();
    }
  }, GONE_MS);
  changed();
}

/**
 * Asks the TV for its sticks, and looks through one that is new.
 */
async function askSticks(): Promise<void> {
  if (!usbAsked) {
    usbAsked = true;
    const leave = await askForSticks();
    if (leave) {
      log('usb: the user\'s leave - ' + leave);
    }
  }
  const sticks = (await storages()).filter((s) => s.stick && s.state === 'MOUNTED').map((s) => s.label);
  USB.libraries.filter((l) => l.here && sticks.indexOf(l.name) < 0).forEach((l) => stickGone(l.name));
  for (const label of sticks) {
    let library = USB.libraries.filter((l) => l.name === label)[0];
    if (library && library.here && library.listed) {
      continue;
    }
    if (!library) {
      library = sticksSeen[label] || {id: 'stick-' + label, name: label, revision: '', here: true, listed: false, books: []};
      sticksSeen[label] = library;
      library.books = [];
      USB.libraries.push(library);
    }
    const mine = library;
    mine.here = true;
    if (!usbWhy) {
      USB.note = 'looking';
      changed();
    }
    const found = await booksOn(label);
    if (mine.here) {
      mine.books = joinParts(found.map((b): Book => ({
        server: USB, library: mine, path: b.path, name: b.name, title: titleOf(b.name), size: b.size, modified: b.modified
      })));
      mine.listed = true;
      log('usb: ' + mine.books.length + ' book(s) on ' + label);
      gatherUsb();
      changed();
    }
  }
  USB.note = '';
  usbWhy = '';
  gatherUsb();
}

/**
 * The sticks are asked for when it is due - only while USB is the library shown.
 */
function turnUsb(): void {
  const now = Date.now();
  if (libraryShown() !== 'usb' || USB.busy || (USB.checkedAt && now - USB.checkedAt < STICKS_MS)) {
    return;
  }
  const first = !USB.checkedAt;
  USB.busy = true;
  USB.checkedAt = now;
  const before = USB.note + USB.libraries.length + USB.books.length;
  askSticks().catch((e) => {
    const why = tidy(String(e && (e as Error).message || e));
    if (usbWhy !== why) {
      log('usb: not to be read - ' + why);
    }
    usbWhy = why;
    USB.note = why;
  }).then(() => {
    USB.busy = false;
    if (first || before !== USB.note + USB.libraries.length + USB.books.length) {
      changed();
    }
  });
}

/**
 * Begins USB: the TV tells when a stick comes or goes.
 */
function startUsb(): void {
  onStorage((label, state) => {
    log('usb: ' + label + ' is ' + state);
    if (state !== 'MOUNTED') {
      stickGone(label);
    }
    USB.checkedAt = 0;
    turnUsb();
  });
}
