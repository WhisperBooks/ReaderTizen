// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// BOOKMARKS (zip 10; the owner, 2026-12-29 01:18: "Bookmarks is one I had
// thought of as well, Bedtime are a special case"). Made on purpose, from the open
// book's menu, and kept until they are taken away - Bedtime's (Bedtime.ts) are
// made by any key and wiped when Bedtime is next chosen; one of those
// can be kept as one of these. A read-along book's and an audiobook's are the same.
//
// They are the BOOK's, whichever server or stick it is read from: kept by its
// identity. What is written of each is what any reader could use, were they ever
// to go from one to another.

import {log, tidy} from './Log';

/** One bookmark. */
export interface Bookmark {
  /** The chapter (spine document; an audiobook's chapter) it is in. */
  chapter: number;
  /** The place in it: an element's id, or an audiobook's "file:second" ('' = the chapter's start). */
  id: string;
  /** How far in the chapter that is, to put them in the book's order (no unit). */
  order: number;
  /** When it was made, ms since 1970. */
  at: number;
  /** The chapter's name then - an audiobook's with the time in it. */
  where: string;
  /** The first words there ('' = an audiobook). */
  words: string;
}

/** The name they are kept under: a JSON object, a book's identity -> its bookmarks, in the book's order. */
const KEY = 'readerBookmarks';
/** As many of one book: more are refused, never one thrown away. */
const MOST = 200;

/** Every book's (null = not read from the storage yet). */
let all: Record<string, Bookmark[]> | null = null;

/**
 * One bookmark out of the storage, checked.
 * @param from what is there.
 * @returns it, or null.
 */
function checked(from: unknown): Bookmark | null {
  const o = (from || {}) as Record<string, unknown>;
  if (typeof o.chapter !== 'number' || !(o.chapter >= 0) || Math.floor(o.chapter) !== o.chapter ||
      typeof o.id !== 'string' || o.id.length > 300 || typeof o.at !== 'number' || !(o.at > 0)) {
    return null;
  }
  return {chapter: o.chapter, id: o.id, order: typeof o.order === 'number' && o.order >= 0 ? o.order : 0, at: o.at,
    where: tidy(String(o.where || '')).substring(0, 200), words: tidy(String(o.words || '')).substring(0, 200)};
}

/**
 * Every book's bookmarks, read once.
 * @returns them, by identity.
 */
function load(): Record<string, Bookmark[]> {
  if (all) {
    return all;
  }
  all = {};
  try {
    const read = JSON.parse(window.localStorage.getItem(KEY) || '{}') as Record<string, unknown>;
    for (const identity of Object.keys(read || {})) {
      const list = read[identity];
      const good = (list instanceof Array ? list : []).map(checked).filter((b): b is Bookmark => !!b);
      if (good.length) {
        all[identity] = good.slice(0, MOST);
      }
    }
  } catch (e) {
    log('bookmarks: what was kept cannot be read - ' + tidy(String(e)));
  }
  return all;
}

/**
 * Writes them.
 * @returns whether they were kept.
 */
function save(): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(load()));
    return true;
  } catch (e) {
    log('bookmarks: NOT KEPT - ' + tidy(String(e)));
    return false;
  }
}

/**
 * A book's bookmarks, in the book's order.
 * @param identity the book's identity.
 * @returns them ([] = none).
 */
export function bookmarksOf(identity: string): Bookmark[] {
  return load()[identity] || [];
}

/**
 * Adds one.
 * @param identity the book's identity.
 * @param mark the bookmark.
 * @returns what the screen says of it.
 */
export function addBookmark(identity: string, mark: Bookmark): string {
  const books = load();
  const mine = books[identity] || [];
  if (mine.some((b) => b.chapter === mark.chapter && b.id === mark.id)) {
    log('bookmarks: one is there already');
    return 'There is a bookmark here already';
  }
  if (mine.length >= MOST) {
    log('bookmarks: this book has ' + MOST + ' - not added');
    return 'Not added: this book has ' + MOST + ' bookmarks';
  }
  const before = books[identity];
  books[identity] = mine.concat([mark]).sort((a, b) => a.chapter - b.chapter || a.order - b.order || a.at - b.at);
  if (!save()) {
    if (before) {
      books[identity] = before;
    } else {
      delete books[identity];
    }
    return 'The bookmark could not be kept';
  }
  log('bookmarks: added in chapter ' + (mark.chapter + 1) + ' - ' + books[identity].length + ' in this book');
  return 'Bookmark added';
}

/**
 * Takes one away.
 * @param identity the book's identity.
 * @param mark the bookmark, as bookmarksOf gave it.
 */
export function removeBookmark(identity: string, mark: Bookmark): void {
  const books = load();
  books[identity] = bookmarksOf(identity).filter((b) => b !== mark);
  log('bookmarks: one taken away - ' + books[identity].length + ' in this book');
  if (!books[identity].length) {
    delete books[identity];
  }
  save();
}
