// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// A LOOK AT A USB STICK (zip 06): what this TV lets the reader do with one,
// in the log's "usb:" lines - and nothing on the screen. The answers say how a
// stick's books are to be read, if they are: this file is then taken out.
//
// It lists the stick's folders, opens one book of each kind by the reader's
// own readers, times its reads, and tries whether the player and a page's own
// call take a file's address. NOTHING IS WRITTEN on the stick. Done once at the
// start and once for a stick put in later, never while a sound is loaded.

import {readFacts} from './AudioFile';
import {Pages} from './Boxes';
import {EpubArchive, readPackage} from './Epub';
import {log, tidy} from './Log';
import {addressOf, askForSticks, isFolder, namesIn, onStorage, openStickFile, storages, StickFile} from './Tv';

/** The reader's own start is over by then, ms. */
const AFTER_MS = 15000;
/** The most names looked at. */
const NAMES_MOST = 5000;
/** The deepest folder looked into. */
const DEPTH_MOST = 6;
/** How much is read at once to time it, bytes. */
const BLOCK = 1048576;
/** ... and how many times. */
const BLOCKS = 16;
/** A player or a call that says nothing is given up after this, ms. */
const WAIT_MS = 8000;

/** The sticks looked at in this run. */
const looked: Record<string, boolean> = {};

/**
 * An error in words.
 * @param e the error.
 * @returns the words.
 */
function words(e: unknown): string {
  return tidy(String(e && (e as Error).message || e));
}

/**
 * Lists a stick's books.
 * @param root the stick's label.
 * @returns their paths, and what the listing took, in words.
 */
async function booksOn(root: string): Promise<{books: string[]; said: string}> {
  const books: string[] = [];
  const started = Date.now();
  let folders = 0;
  let names = 0;
  let wrong = 0;
  let asking = 0;
  let firstWrong = '';
  const todo: {path: string; depth: number}[] = [{path: root, depth: 0}];
  for (let next = todo.shift(); next && names < NAMES_MOST; next = todo.shift()) {
    let inside: string[] = [];
    try {
      inside = await namesIn(next.path);
      folders++;
    } catch (e) {
      wrong++;
      firstWrong = firstWrong || words(e);
      if (next.path === root) {
        throw e;
      }
    }
    for (const name of inside) {
      names++;
      const path = next.path + '/' + name;
      if (/^[.$]/.test(name) || name === 'System Volume Information') {
        continue;
      }
      if (/\.(epub|m4b|m4a|mp3)$/i.test(name)) {
        books.push(path);
        continue;
      }
      const at = performance.now();
      const folder = next.depth < DEPTH_MOST && isFolder(path);
      asking += performance.now() - at;
      if (folder) {
        todo.push({path: path, depth: next.depth + 1});
      }
    }
  }
  return {books: books, said: names + ' names in ' + folders + ' folders, ' + (Date.now() - started) + ' ms (' + asking.toFixed(0) +
    ' ms of it asking which are folders)' + (wrong ? ', ' + wrong + ' not listed - ' + firstWrong : '')};
}

/**
 * Times a file's reads: one after another, then small ones here and there.
 * @param file the file.
 * @returns the words.
 */
async function timed(file: StickFile): Promise<string> {
  let at = Date.now();
  let got = 0;
  for (let i = 0; i < BLOCKS && got + BLOCK <= file.size; i++) {
    got += (await file.read(got, BLOCK)).length;
  }
  const whole = Date.now() - at;
  at = Date.now();
  const places = [0.9, 0.1, 0.7, 0.3, 0.99, 0.5, 0.2, 0.8];
  for (const place of places) {
    const length = Math.min(16384, file.size);
    await file.read(Math.floor((file.size - length) * place), length);
  }
  return (got ? (got / 1048576).toFixed(0) + ' MB in ' + whole + ' ms (' + (got / 1048.576 / Math.max(1, whole)).toFixed(1) + ' MB/s), ' : '') +
    'a piece of 16 KB anywhere ' + ((Date.now() - at) / places.length).toFixed(0) + ' ms';
}

/**
 * Whether the player takes a file's own address (its beginning only: nothing is heard).
 * @param address the address.
 * @returns the words.
 */
function played(address: string): Promise<string> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    const started = Date.now();
    // Ends it, once.
    const over = (said: string): void => {
      window.clearTimeout(timer);
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
      resolve(said + ', ' + (Date.now() - started) + ' ms');
    };
    const timer = window.setTimeout(() => over('says nothing'), WAIT_MS);
    audio.preload = 'metadata';
    audio.muted = true;
    audio.onloadedmetadata = () => over('takes it - ' + audio.duration.toFixed(0) + ' s of sound');
    audio.onerror = () => over('does not - code ' + (audio.error ? audio.error.code + ' ' + tidy(audio.error.message || '') : '?'));
    audio.src = address;
  });
}

/**
 * Whether a page's own call reads a part of a file by its address.
 * @param address the address.
 * @returns the words.
 */
function called(address: string): Promise<string> {
  return new Promise((resolve) => {
    const started = Date.now();
    const x = new XMLHttpRequest();
    // Says how it went.
    const over = (how: string): void => resolve(how + ', ' + (Date.now() - started) + ' ms');
    try {
      x.open('GET', address);
      x.setRequestHeader('Range', 'bytes=1000-1999');
      x.responseType = 'arraybuffer';
      x.timeout = WAIT_MS;
      x.onload = () => over('answered ' + x.status + ' with ' + (x.response ? (x.response as ArrayBuffer).byteLength : 0) +
        ' bytes for 1000');
      x.onerror = () => over('refused');
      x.ontimeout = () => over('says nothing');
      x.send();
    } catch (e) {
      over(words(e));
    }
  });
}

/**
 * Opens one book as the reader would, and says what came of it.
 * @param path its path.
 */
async function openOne(path: string): Promise<void> {
  const name = path.substring(path.lastIndexOf('/') + 1);
  const said = 'usb: "' + tidy(name) + '" - ';
  let file: StickFile | null = null;
  try {
    let at = Date.now();
    file = await openStickFile(path);
    const it = file;
    log(said + (it.size / 1048576).toFixed(1) + ' MB, opened in ' + (Date.now() - at) + ' ms; ' + await timed(it));
    at = Date.now();
    if (/\.epub$/i.test(name)) {
      const pkg = await readPackage(await EpubArchive.open(it.size, (offset, length) => it.read(offset, length)));
      log(said + 'read as a book: "' + tidy(pkg.title) + '", ' + (Date.now() - at) + ' ms');
    } else {
      const facts = await readFacts(new Pages((offset, length) => it.read(offset, length), it.size), name, name, true, 'one');
      log(said + 'read as an audiobook: "' + tidy(facts.title) + '", ' + facts.duration.toFixed(0) + ' s, ' +
        facts.chapters.length + ' chapters' + (facts.cover ? ', a cover' : '') + ', ' + (Date.now() - at) + ' ms');
      const address = addressOf(path);
      log(said + 'its address is ' + (address ? tidy(address.replace(/[^/]*$/, '...')) : 'not given'));
      if (address) {
        // (one element at a time: a book opened meanwhile has it)
        log(said + 'by that address: the player ' + (document.querySelector('audio[src]') ? 'not asked - a book is open' :
          await played(address)));
        log(said + 'by that address: a call ' + await called(address));
      }
    }
  } catch (e) {
    log(said + 'NOT read: ' + words(e));
  } finally {
    if (file) {
      file.close();
    }
  }
}

/** Looks at the sticks there are and were not looked at. */
async function look(): Promise<void> {
  try {
    const all = await storages();
    log('usb: the storages - ' + (all.map((s) => s.label + ' ' + (s.stick ? 'EXTERNAL' : 'INTERNAL') + ' ' + s.state).join('; ') ||
      'none told'));
    const sticks = all.filter((s) => s.stick && s.state === 'MOUNTED' && !looked[s.label]);
    if (!all.some((s) => s.stick)) {
      log('usb: no stick in the TV - put one in, and it is looked at');
    }
    for (const stick of sticks) {
      looked[stick.label] = true;
      const found = await booksOn(stick.label);
      // How many of a kind.
      const of = (end: RegExp): string[] => found.books.filter((b) => end.test(b));
      const kinds = [/\.epub$/i, /\.m4b$/i, /\.m4a$/i, /\.mp3$/i];
      log('usb: ' + stick.label + ' - ' + found.said);
      log('usb: ' + stick.label + ' - ' + of(kinds[0]).length + ' .epub, ' + of(kinds[1]).length + ' .m4b, ' +
        of(kinds[2]).length + ' .m4a, ' + of(kinds[3]).length + ' .mp3');
      for (const kind of kinds) {
        const first = of(kind)[0];
        if (first) {
          await openOne(first);
        }
      }
      log('usb: ' + stick.label + ' - looked at');
    }
  } catch (e) {
    log('usb: NOT to be read - ' + words(e));
  }
}

/** Begins: a look some seconds after the start, and one at each stick put in later. */
export function startUsbLook(): void {
  // One look at a time.
  let turn: Promise<void> = Promise.resolve();
  setTimeout(() => {
    turn = askForSticks().then((said) => log('usb: the user\'s leave - ' + (said || 'this TV asks for none')),
      (e) => log('usb: the user\'s leave - ' + words(e))).then(look);
    onStorage((label, state) => {
      log('usb: ' + label + ' is ' + state);
      looked[label] = false;
      if (state === 'MOUNTED') {
        turn = turn.then(look);
      }
    });
  }, AFTER_MS);
}
