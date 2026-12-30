// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// DEVELOPER MODE AND FORGET EVERYTHING (zip 19; the owner, 2026-12-30 06:40: "we
// need a Forget Everything for testing via Debug"; 06:41: "Debug mode must be
// enabled to show Forget Everything - Enable Debug by 7x OK in About"). Both are the
// Delphi reader's (Epubunum's notes/ui-design-3.md 6): About's Build pressed 7
// times turns developer mode on, and 7 more off; with it on, the library's Settings end
// with Forget everything.
//
// WHAT IS FORGOTTEN: all that this reader keeps - its id, the servers and their
// pairings, the places, the bookmarks, what was read of the books, the covers, every
// setting, developer mode itself - AND the copy that outlasts an install (Keep.ts): with
// that left, the next start would take it all back. NOT TOUCHED: a stick's books (nothing
// is ever written there); a server's own list of its readers.
//
// IT IS WRITTEN DOWN, THE PAGE BEGINS ANEW, AND THAT START DOES IT, before anything kept is
// read: what runs now would write its own part back. The mark goes last, with the
// storage: one cut short is done again at the next start.
//
// A NEW THING KEPT ANYWHERE BUT IN localStorage, the covers' database or Keep.ts's folder
// MUST BE FORGOTTEN HERE TOO.

import {openBox} from './Box';
import {forgetCovers} from './Covers';
import {forgetCopy} from './Keep';
import {log, tidy} from './Log';
import {theServers} from './Servers';
import {exitReader} from './Tv';
import {closeLayer, Layer, make, openLayer} from './Ui';

/** The name developer mode is kept under. */
const KEY_DEBUG = 'readerDebug';
/** The mark: the next start forgets everything. */
const KEY_FORGET = 'readerForget';
/** The page begins anew after this long, ms: the log's last lines go to the computer first. */
const BEGIN_MS = 1500;
/** A page that has not begun anew by then ends the reader instead, ms: the user's next start does it. */
const END_MS = 8000;

/** Developer mode (null = not read yet). */
let debug: boolean | null = null;

/**
 * Whether developer mode is on.
 * @returns the answer.
 */
export function debugOn(): boolean {
  if (debug === null) {
    try {
      debug = window.localStorage.getItem(KEY_DEBUG) === 'On';
    } catch (e) {
      debug = false;
    }
  }
  return debug;
}

/**
 * Turns developer mode on or off, and keeps it.
 * @returns whether it is on now.
 */
export function turnDebug(): boolean {
  debug = !debugOn();
  try {
    window.localStorage.setItem(KEY_DEBUG, debug ? 'On' : 'Off');
  } catch (e) {
    // (not kept: this run only)
  }
  log('debug: developer mode is now ' + (debug ? 'on' : 'off'));
  return debug;
}

/**
 * Forget everything, chosen in Settings: what goes, and the question. Cancel is chosen first, and is what Back does.
 */
export function askForget(): void {
  const paired = theServers().filter((s) => !!s.token).length;
  log('menu: Forget everything');
  const box = openBox('Forget everything', 'The reader is left as if just installed: ' + paired + (paired === 1 ? ' pairing' : ' pairings') +
    ', your places and bookmarks, the covers and every setting go.  Books on a USB stick are not touched.', [
    {label: 'Forget everything', run: confirmed},
    {label: 'Cancel', run: () => log('forget: cancelled')}
  ]);
  box.chooseKey('Cancel');
}

/** Forget everything was chosen: written down, and the page begins anew. */
function confirmed(): void {
  try {
    window.localStorage.setItem(KEY_FORGET, 'yes');
  } catch (e) {
    log('forget: NOTHING IS FORGOTTEN - it could not be written down (' + tidy(String(e)) + ')');
    openBox('Forget everything', 'Nothing is forgotten: it could not be written down.', [{label: 'Close'}]);
    return;
  }
  log('forget: confirmed - the reader begins anew, and forgets before anything is read');
  // (no answers and no Back: it takes the keys until the page goes)
  const layer = new Layer('shade');
  const box = make('div', 'box');
  box.appendChild(make('div', 'boxtitle', 'Forget everything'));
  box.appendChild(make('div', 'boxtext', 'Starting again ...'));
  layer.root.appendChild(box);
  openLayer(layer);
  window.setTimeout(() => {
    log('forget: the page did not begin anew - the reader ends, and forgets at its next start');
    closeLayer(layer);
    exitReader();
  }, END_MS);
  window.setTimeout(() => window.location.reload(), BEGIN_MS);
}

/**
 * At the start, before anything kept is read: forgets everything when the last run was told to.
 * @returns whether it did.
 */
export async function forgetIfAsked(): Promise<boolean> {
  try {
    if (window.localStorage.getItem(KEY_FORGET) !== 'yes') {
      return false;
    }
  } catch (e) {
    return false;
  }
  log('forget: everything, as the last run was told');
  await forgetCopy();
  await forgetCovers();
  // (last: the mark is in it)
  try {
    const entries = window.localStorage.length;
    window.localStorage.clear();
    log('forget: the storage, ' + entries + ' entries - done');
  } catch (e) {
    log('forget: THE STORAGE NOT EMPTIED - ' + tidy(String(e)));
  }
  return true;
}
