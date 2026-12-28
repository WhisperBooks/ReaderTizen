// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// WHAT ONLY THE TV KNOWS OR DOES (notes/Tizen.md): all of it is asked for
// here. In a browser, where the page is tried, nothing of it is there: the
// reader goes on without.
//
// - ITS KEYS: a page is given the arrows, OK and Back by themselves; every
//   other key only when it is registered (takeKeys);
// - ITS SCREEN SAVER is held off by asking (holdScreen; ScreenOn.ts says when);
// - ITS MODEL AND ADDRESS (askTv) - a web page cannot otherwise learn the
//   address, and "Look on this network" starts from it; leaving the reader
//   (exitReader).
//
// The two objects are Samsung's: `tizen` (a packaged app always has it) and
// `webapis` (from the script index.html loads, $WEBAPIS/webapis/webapis.js).
// A TV that has not something, or refuses it, is a line in the log.

import {log, tidy} from './Log';
import {isAddress} from './Store';

/** The part of `tizen` used here (Samsung's; not in the DOM's types). */
interface TizenApi {
  /** The remote's keys. */
  tvinputdevice?: {registerKey(name: string): void};
  /** This application. */
  application?: {getCurrentApplication(): {exit(): void}};
  /** What the platform is. */
  systeminfo?: {getCapability(key: string): unknown};
}

/** The part of `webapis` used here. */
interface WebApis {
  /** The TV's own words for itself. */
  productinfo?: {getRealModel(): string; getFirmware(): string};
  /** The TV's network. */
  network?: {getIp(): string};
  /** The screen saver. */
  appcommon?: {
    AppCommonScreenSaverState: {SCREEN_SAVER_OFF: number; SCREEN_SAVER_ON: number};
    setScreenSaver(state: number, done?: (result: unknown) => void, failed?: (error: unknown) => void): void;
  };
}

/** The reader's name as a server shows it (X-Link-Client, /pair's client). */
export const READER_NAME = 'Samsung TV (Tizen)';

/** The keys asked for: a remote's or a headset's play keys, the channel key, a remote's digits (a pairing code). */
const KEYS = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'ChannelUp', 'ChannelDown',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
/**
 * Codes made another's before anything looks at them: a keyboard's Play /
 * Pause the remote's, and the channel key a page's up / down (a
 * keyboard's 33 / 34).
 */
const CODES: Record<number, number> = {179: 10252, 427: 33, 428: 34};
/** The screen saver is given back this long after the sound stopped (between two chapters it stops for a moment), ms. */
const RELEASE_MS = 5000;

/** Whether the screen saver is held off now. */
let held = false;
/** When it was last wanted held off (ms). */
let wantedAt = 0;

/**
 * The object of a name, when the page has it.
 * @param name 'tizen' or 'webapis'.
 * @returns it, or null.
 */
function api(name: string): unknown {
  const o = (window as unknown as Record<string, unknown>)[name];
  return o && typeof o === 'object' ? o : null;
}

/**
 * Whether this is a TV (Tizen gives every packaged app the object), not a browser.
 * @returns the answer.
 */
export function onTv(): boolean {
  return api('tizen') !== null;
}

/**
 * Something asked of the TV: what it says, or '' and a line in the log.
 * @param what for the log.
 * @param from asks it.
 * @returns the words, one line.
 */
function asked(what: string, from: () => unknown): string {
  try {
    return tidy(from());
  } catch (e) {
    log('tv: ' + what + ' - ' + wordsOf(e));
    return '';
  }
}

/**
 * An error of the TV's in words (its errors are objects of their own: name, message, code).
 * @param e the error.
 * @returns the words.
 */
function wordsOf(e: unknown): string {
  const o = (e && typeof e === 'object' ? e : {}) as {name?: unknown; message?: unknown};
  return tidy(o.name || o.message ? String(o.name || '') + ' ' + String(o.message || '') : String(e));
}

/**
 * Asks the TV what it is and where it is on the network.
 * @returns its model, its Tizen's version, its address ('' where it said nothing).
 */
export function askTv(): {model: string; sdk: string; address: string} {
  if (!onTv()) {
    log('tv: not a TV - a browser');
    return {model: '', sdk: '', address: ''};
  }
  const t = api('tizen') as TizenApi;
  const w = api('webapis') as WebApis | null;
  if (!w) {
    log('tv: no webapis here - its model, its address and its screen saver cannot be asked for');
  }
  const model = asked('its model', () => w && w.productinfo ? w.productinfo.getRealModel() : '');
  const sdk = asked('its Tizen', () => t.systeminfo ?
    t.systeminfo.getCapability('http://tizen.org/feature/platform.version') : '');
  const firmware = asked('its firmware', () => w && w.productinfo ? w.productinfo.getFirmware() : '');
  const address = asked('its address', () => w && w.network ? w.network.getIp() : '');
  log('tv: model ' + (model || 'not told') + ', Tizen ' + (sdk || 'not told') + ', firmware ' + (firmware || 'not told'));
  log('tv: on the network at ' + (address || 'no address (not connected?)'));
  log('tv: the page is ' + window.innerWidth + ' x ' + window.innerHeight + ', ' + window.devicePixelRatio +
    ' of the screen\'s pixels to one of its');
  return {model: model, sdk: sdk, address: isAddress(address) ? address : ''};
}

/**
 * Has the TV give the page the keys it otherwise keeps (once, at the
 * start). A key this TV does not know is left out.
 */
export function takeKeys(): void {
  const t = api('tizen') as TizenApi | null;
  if (!t || !t.tvinputdevice) {
    return;
  }
  const missing: string[] = [];
  let why = '';
  for (const name of KEYS) {
    try {
      t.tvinputdevice.registerKey(name);
    } catch (e) {
      missing.push(name);
      why = wordsOf(e);
    }
  }
  log('tv: ' + (KEYS.length - missing.length) + ' of ' + KEYS.length + ' keys registered' +
    (missing.length ? ' - not ' + missing.join(', ') + ' (' + why + ')' : ''));
}

/**
 * A key's code as the reader knows it.
 * @param e the key's event.
 * @returns the code (Ui.ts's KEY).
 */
export function codeOf(e: KeyboardEvent): number {
  return CODES[e.keyCode] || e.keyCode;
}

/**
 * Ends the reader (its menu's Exit; Yes to "Exit epubunum?").
 */
export function exitReader(): void {
  const t = api('tizen') as TizenApi | null;
  try {
    if (t && t.application) {
      t.application.getCurrentApplication().exit();
    } else {
      window.close();
    }
  } catch (e) {
    log('tv: exit - ' + wordsOf(e));
  }
}

/**
 * Holds the TV's screen saver off, or gives it back (called often: only a
 * change is asked for).
 * @param want whether it is to be off now.
 */
export function holdScreen(want: boolean): void {
  const now = Date.now();
  if (want) {
    wantedAt = now;
  }
  if (want === held || (!want && now - wantedAt < RELEASE_MS)) {
    return;
  }
  held = want;
  const w = api('webapis') as WebApis | null;
  if (!w || !w.appcommon) {
    log('screen: this TV gives no way to hold its screen saver off');
    return;
  }
  const what = want ? 'held off while the book plays' : 'given back';
  try {
    const states = w.appcommon.AppCommonScreenSaverState;
    w.appcommon.setScreenSaver(want ? states.SCREEN_SAVER_OFF : states.SCREEN_SAVER_ON,
      () => log('screen: the TV\'s screen saver ' + what),
      (e) => log('screen: the TV\'s screen saver not ' + what + ' - ' + wordsOf(e)));
  } catch (e) {
    log('screen: the TV\'s screen saver not ' + what + ' - ' + wordsOf(e));
  }
}
