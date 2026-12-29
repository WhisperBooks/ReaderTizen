// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// THE BOOK THE TV WENT OFF IN (zip 11; the owner, 2026-12-29 08:44: "open that
// book at its place, paused, instead of stopping at the library"). A TV gone off may
// end the reader without a word to it (seen that night); its next start is then a new
// one. So the open book is written down while it is open, and crossed out when
// it is left by Back or by Exit: a start that finds one opens it, paused.

import {log, tidy} from './Log';

/** The name it is kept under: the open book's identity. */
const KEY = 'readerOpen';
/** A book opened by itself is written down again only when it has been open this long, ms: one that ended the reader is not opened for ever. */
const SOUND_MS = 10000;

/** The book this start is to open ('' = none, or no longer). */
let wanted = '';
/** The wait before a book opened by itself is written down. */
let timer = 0;

/**
 * Writes the open book down, or crosses it out.
 * @param identity the book's identity ('' = none is open).
 */
function keep(identity: string): void {
  try {
    if (identity) {
      window.localStorage.setItem(KEY, identity);
    } else {
      window.localStorage.removeItem(KEY);
    }
  } catch (e) {
    log('resume: the open book not kept - ' + tidy(String(e)));
  }
}

/** Reads, at the start, which book was open when the reader was last ended. */
export function startResume(): void {
  try {
    wanted = window.localStorage.getItem(KEY) || '';
  } catch (e) {
    wanted = '';
  }
  if (wanted) {
    log('resume: a book was open when the reader ended - opened again, paused, when it is on the shelf');
  }
}

/**
 * The book to open by itself.
 * @returns its identity ('' = none).
 */
export function toResume(): string {
  return wanted;
}

/** Something else is wanted: a key pressed in the library first. */
export function dropResume(): void {
  if (wanted) {
    wanted = '';
    keep('');
    log('resume: not now - a key was pressed first');
  }
}

/**
 * A book has been opened.
 * @param identity its identity.
 * @param byItself whether this start opened it.
 */
export function noteOpen(identity: string, byItself: boolean): void {
  wanted = '';
  window.clearTimeout(timer);
  if (byItself) {
    keep('');
    timer = window.setTimeout(() => keep(identity), SOUND_MS);
  } else {
    keep(identity);
  }
}

/** The book was left: by Back, or the reader by its menu's Exit. */
export function noteLeft(): void {
  window.clearTimeout(timer);
  keep('');
}
