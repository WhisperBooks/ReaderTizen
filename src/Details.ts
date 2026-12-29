// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// A BOOK'S TECHNICAL DETAILS (zip 15; the owner, 2026-12-29 20:28: "It will list
// the filesize, filetype and location [...] this make it useful if you've
// forgotten where a book is"; 20:38: "Add this to Tizen as well"). The words
// and the rows are the Delphi reader's (its zip 861; Epubunum's
// notes/ui-design-3.md 5).
//
// Every library is looked through, not only the one shown. Two editions
// of a book are one book here as they are on the shelf (Shelf.ts).

import {isAudiobook} from './Books';
import {available, Book, shownName, sourceName} from './Servers';
import {copiesOf, Entry} from './Shelf';

/** One place a book is in. */
export interface Place {
  /** Which ("Private - Pi5"). */
  where: string;
  /** Whether it can be read there now, in words. */
  state: string;
}

/** What the page shows of a book. */
export interface Details {
  /** Its file's type. */
  type: string;
  /** Its size. */
  size: string;
  /** Where it is, those that can be read now first. */
  places: Place[];
}

/**
 * A size in GB, MB or KB.
 * @param bytes the size.
 * @returns the text.
 */
export function sizeText(bytes: number): string {
  return bytes >= 1073741824 ? (bytes / 1073741824).toFixed(1) + ' GB' :
    bytes >= 1048576 ? Math.round(bytes / 1048576) + ' MB' : Math.max(1, Math.round(bytes / 1024)) + ' KB';
}

/**
 * Where a copy is, and whether it can be read there now.
 * @param book the copy.
 * @returns the words.
 */
function placeOf(book: Book): Place {
  const server = book.server;
  const now = available(book) && (!server.web || server.listed);
  if (server.web) {
    return {where: 'Public', state: now ? 'available' : server.fails ? 'not answering' : 'not looked at yet'};
  }
  if (server.usb) {
    return {where: 'Storage - ' + shownName(server), state: now ? 'available' : 'not in the TV'};
  }
  // (away: the server's name alone - the shelf's "last in" is what the state says)
  return {where: 'Private - ' + (now ? sourceName(server, book.library) : shownName(server)), state: now ? 'available' :
    server.state === 'books' ? 'its library is not there now' : server.state === 'checking' ? 'being looked for' :
      'not on the network now'};
}

/**
 * A book's technical details, as they are now.
 * @param entry the book.
 * @returns them.
 */
export function detailsFor(entry: Entry): Details {
  const book = entry.book;
  const parts = book.parts || [book];
  const dot = book.name.lastIndexOf('.');
  const type = (dot >= 0 ? book.name.substring(dot + 1).toUpperCase() : '') || 'not known';
  const bytes = parts.reduce((sum, part) => sum + (part.size > 0 ? part.size : 0), 0);
  const places = copiesOf(entry).map(placeOf);
  return {
    type: isAudiobook(book) ? type + ' audiobook' + (parts.length > 1 ? ', ' + parts.length + ' files' : '') : type,
    size: bytes ? sizeText(bytes) : 'not known now',
    places: places.filter((p) => p.state === 'available').concat(places.filter((p) => p.state !== 'available'))
  };
}
