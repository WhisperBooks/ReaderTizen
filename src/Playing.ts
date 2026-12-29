// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// THE SERVER IS TOLD WHAT IS HEARD (zip 13; the owner, 2026-12-29 09:59: "Maybe we
// could send that info back to PicoPanel (or others)?"; the call as the PicoPanel's
// session put it, 10:01). The sound is fetched minutes ahead by /book calls
// (Feed.ts), so a server cannot tell playing from paused, stopped, or the
// last minutes of a book. So: POST /playing?library=L&path=P&state=playing|paused|stopped,
// signed like the others (Servers.sayPlaying) -
// - when it changes, and every BEAT_MS while a book is open: a server that hears
//   nothing for a while forgets it (a TV that went off says no goodbye);
// - `path` is the file HEARD, not the one being fetched;
// - one at a time, the newest word only: "paused" cannot overtake "playing";
// - nothing waits for it, and what comes of it changes nothing here.

import {Book, sayPlaying} from './Servers';

/** Said again this often, ms. */
const BEAT_MS = 30000;
/** A change is said this long after it came, ms: a chapter that begins is "not playing" for a moment. */
const SETTLE_MS = 300;

/** What is heard of which file. */
interface Word {
  /** The file. */
  book: Book;
  /** Whether it plays or stands. */
  state: 'playing' | 'paused';
}

/** What is so now (null = no book is open, or it has ended). */
let want: Word | null = null;
/** What was said last (null = nothing, or "stopped"). */
let told: Word | null = null;
/** It is to be said again though nothing has changed. */
let due = false;
/** A call is under way. */
let busy = false;
/** The wait before a change is said. */
let timer = 0;
/** Whether the beat has been begun. */
let beating = false;

/** Says what is to be said, one call after another. */
async function pump(): Promise<void> {
  if (busy) {
    return;
  }
  busy = true;
  for (;;) {
    if (told && (!want || want.book.server !== told.book.server)) {
      // (closed, or read on from another server: the one it was is told)
      const was = told.book;
      told = null;
      await sayPlaying(was, 'stopped', 4000);
    } else if (want && (due || !told || told.book !== want.book || told.state !== want.state)) {
      due = false;
      told = want;
      await sayPlaying(want.book, want.state, 4000);
    } else {
      break;
    }
  }
  busy = false;
}

/**
 * What is heard now (told at every change on the page; the same again is nothing).
 * @param book the file heard (null = none: closed, or at its end).
 * @param playing whether it plays.
 */
export function nowPlaying(book: Book | null, playing: boolean): void {
  const state = playing ? 'playing' : 'paused';
  if (book ? want && want.book === book && want.state === state : !want) {
    return;
  }
  want = book ? {book: book, state: state} : null;
  window.clearTimeout(timer);
  // (hidden, the TV may stop the page at any moment)
  if (!book || document.hidden) {
    void pump();
  } else {
    timer = window.setTimeout(() => void pump(), SETTLE_MS);
  }
  if (!beating) {
    beating = true;
    window.setInterval(() => {
      if (want) {
        due = true;
        void pump();
      }
    }, BEAT_MS);
  }
}

/**
 * The reader is about to end (Exit): "stopped", if something was said.
 * @returns done when it was said, or after a second at most.
 */
export async function sayStopped(): Promise<void> {
  const was = told;
  want = null;
  told = null;
  window.clearTimeout(timer);
  if (was) {
    await sayPlaying(was.book, 'stopped', 1000);
  }
}
