// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// KEEP THE SCREEN ON: while a book plays the TV's screen saver is held off -
// Samsung lets an app ask for that (Tv.holdScreen) -, and given back when it
// stops. On unless set Off (Settings > Keep the screen on, kept
// "readerKeepScreen"). Not reading: the screen saver as always. (ReaderWebOS
// needs a hidden video every 28 minutes for the same: LG gives no way to ask.)

import {log} from './Log';
import {holdScreen} from './Tv';

/** The name the setting is kept under. */
const KEY = 'readerKeepScreen';
/** How often it is looked at, ms. */
const LOOK_MS = 1000;

/** The setting (null = not read yet). */
let on: boolean | null = null;

/**
 * Whether the screen is kept on (On unless set Off).
 * @returns 'On' or 'Off'.
 */
export function keepScreen(): string {
  if (on === null) {
    on = true;
    try {
      on = window.localStorage.getItem(KEY) !== 'Off';
    } catch (e) {
      // (no storage: On)
    }
  }
  return on ? 'On' : 'Off';
}

/**
 * Steps the setting (Left / Right on its row) and keeps it.
 * @param by -1 (Off) or 1 (On).
 * @returns the setting now.
 */
export function stepKeepScreen(by: number): string {
  const next = by > 0;
  if (next !== (keepScreen() === 'On')) {
    on = next;
    try {
      window.localStorage.setItem(KEY, next ? 'On' : 'Off');
    } catch (e) {
      // (not kept: this run only)
    }
    log('screen: keep the screen on - ' + (next ? 'On' : 'Off'));
  }
  return keepScreen();
}

/**
 * Starts looking.
 * @param playing whether a book plays now.
 */
export function startScreenOn(playing: () => boolean): void {
  window.setInterval(() => holdScreen(keepScreen() === 'On' && playing()), LOOK_MS);
}
