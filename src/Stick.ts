// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// THE BOOKS ON A USB STICK (zip 08): a stick's folders looked through for
// books, and their bytes read, by the TV's own calls (Tv.ts; notes/Tizen.md
// 8). NOTHING IS WRITTEN on it. Servers.ts makes the library USB of what is
// found here; the rest of the reader reads it as it reads a server's books.
//
// A file read stays open for the next read (FILES_OPEN of them, the one used
// last kept longest). A stick taken out, or a TV that was off, makes an open
// file useless: a read that fails is tried once with the file opened anew.

import {log, tidy} from './Log';
import {filesIn, namesIn, isFolder, openStickFile, StickEntry, StickFile} from './Tv';

/** A book's file on a stick. */
export interface StickBook {
  /** Its path from the stick's top folder. */
  path: string;
  /** Its file name. */
  name: string;
  /** Its size. */
  size: number;
  /** When it was last changed ('' = not told). */
  modified: string;
}

/** The most names looked at. */
const NAMES_MOST = 20000;
/** The deepest folder looked into. */
const DEPTH_MOST = 8;
/** This many files are kept open. */
const FILES_OPEN = 4;
/** A book's file. */
const BOOK = /\.(epub|m4b|m4a|mp3)$/i;
/** Names that are no books', whatever they end with (a Mac's "._" files, a bin, Windows' own). */
const NOT_BOOKS = /^([.$]|system volume information$)/i;

/** The files open, by stick and path (the one used last at the end). */
const open = new Map<string, Promise<StickFile>>();

/**
 * A folder's entries: at once with their sizes, where the TV's older call
 * gives them; else its names, each looked at.
 * @param path the folder, with its stick.
 * @returns them (size -1 = not known).
 */
async function entriesOf(path: string): Promise<StickEntry[]> {
  const all = await filesIn(path);
  return all || (await namesIn(path)).map((name): StickEntry => ({
    name: name, folder: !BOOK.test(name) && !NOT_BOOKS.test(name) && isFolder(path + '/' + name), size: -1, modified: ''
  }));
}

/**
 * Looks through a stick for books.
 * @param stick its label.
 * @returns them, by path; fails when its top folder cannot be listed.
 */
export async function booksOn(stick: string): Promise<StickBook[]> {
  const started = Date.now();
  const books: StickBook[] = [];
  const todo: {path: string; depth: number}[] = [{path: '', depth: 0}];
  let names = 0;
  let folders = 0;
  let opened = 0;
  for (let next = todo.shift(); next && names < NAMES_MOST; next = todo.shift()) {
    let entries: StickEntry[];
    try {
      entries = await entriesOf(stick + (next.path ? '/' + next.path : ''));
    } catch (e) {
      if (!next.path) {
        throw e;
      }
      log('usb: a folder not listed - ' + tidy(String(e && (e as Error).message || e)));
      continue;
    }
    folders++;
    for (const entry of entries) {
      names++;
      const path = (next.path ? next.path + '/' : '') + entry.name;
      if (NOT_BOOKS.test(entry.name)) {
        continue;
      }
      if (entry.folder) {
        if (next.depth < DEPTH_MOST) {
          todo.push({path: path, depth: next.depth + 1});
        }
        continue;
      }
      if (!BOOK.test(entry.name)) {
        continue;
      }
      let size = entry.size;
      if (size < 0) {
        try {
          const file = await openStickFile(stick + '/' + path);
          size = file.size;
          file.close();
          opened++;
        } catch (e) {
          size = 0;
        }
      }
      if (size > 0) {
        books.push({path: path, name: entry.name, size: size, modified: entry.modified});
      }
    }
  }
  log('usb: ' + books.length + ' book files among ' + names + ' names in ' + folders + ' folders of ' + stick + ', ' +
    (Date.now() - started) + ' ms' + (opened ? ' (' + opened + ' opened for their sizes)' : ''));
  return books.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}

/**
 * A file, open.
 * @param key its stick and path.
 * @returns it.
 */
function opened(key: string): Promise<StickFile> {
  let file = open.get(key);
  if (file) {
    open.delete(key);
  } else {
    file = openStickFile(key);
    // (one that did not open is not kept)
    file.catch(() => open.delete(key));
  }
  open.set(key, file);
  if (open.size > FILES_OPEN) {
    shut(open.keys().next().value as string);
  }
  return file;
}

/**
 * Closes a file.
 * @param key its stick and path.
 */
function shut(key: string): void {
  const file = open.get(key);
  open.delete(key);
  if (file) {
    // (what it is being read for is let finish: Tv.ts closes it after)
    file.then((f) => f.close(), () => undefined);
  }
}

/**
 * Bytes of a stick's file.
 * @param stick the stick's label.
 * @param path the file's path on it.
 * @param offset the first byte.
 * @param length how many.
 * @returns them; fails in the TV's words.
 */
export async function readStick(stick: string, path: string, offset: number, length: number): Promise<Uint8Array> {
  const key = stick + '/' + path;
  try {
    return await (await opened(key)).read(offset, length);
  } catch (e) {
    shut(key);
    return (await opened(key)).read(offset, length);
  }
}

/** Closes every file: a stick was taken out. */
export function shutStick(): void {
  Array.from(open.keys()).forEach(shut);
}
