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
// - A USB STICK in it (zip 06): its folders listed, its files read. NOTHING IS
//   WRITTEN on it: every file is opened with "r";
// - FILES OF THE READER'S OWN in the TV's "documents" (Keep.ts).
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
  application?: {
    getCurrentApplication(): {exit(): void; getRequestedAppControl?(): {appControl?: {data?: ControlData[]}} | null};
    launchAppControl?(control: unknown, id: string, done: () => void, failed: (error: unknown) => void,
      reply: {onsuccess(data?: ControlData[]): void; onfailure(): void}): void;
  };
  /** Makes what one application asks another with. */
  ApplicationControl?: new (operation: string, uri: null, mime: string, category: null, data: ControlData[]) => unknown;
  /** Makes a part of that. */
  ApplicationControlData?: new (key: string, value: string[]) => ControlData;
  /** What the platform is. */
  systeminfo?: {getCapability(key: string): unknown};
  /** What the user lets the application do (a TV may not have it). */
  ppm?: {
    checkPermission(privilege: string): string;
    requestPermission(privilege: string, done: (result: string) => void, failed: (error: unknown) => void): void;
  };
  /** The storages and their files. */
  filesystem?: {
    listStorages(done: (storages: Storage[]) => void, failed: (error: unknown) => void): void;
    addStorageStateChangeListener(done: (storage: Storage) => void, failed: (error: unknown) => void): number;
    listDirectory(path: string, done: (names: string[]) => void, failed: (error: unknown) => void): void;
    isDirectory(path: string): boolean;
    resolve(path: string, done: (folder: OldFolder) => void, failed: (error: unknown) => void, mode: string): void;
    openFile(path: string, mode: string, makeFolders?: boolean): FileHandle;
    toURI(path: string): string;
    deleteDirectory?(path: string, recursive: boolean, done: (path: string) => void, failed: (error: unknown) => void): void;
  };
}

/** A part of what one application asks another: a name and texts. */
interface ControlData {
  /** The name. */
  key: string;
  /** The texts. */
  value: string[];
}

/** A storage, as the TV has it. */
interface Storage {
  /** Its name, which its paths begin with ("removable_sda1"). */
  label: string;
  /** INTERNAL or EXTERNAL. */
  type: string;
  /** MOUNTED, REMOVED, UNMOUNTABLE. */
  state: string;
}

/** A folder or a file in it, as the TV's older call has it (deprecated since Tizen 5.0; it tells sizes, the new one does not). */
interface OldFolder {
  /** Its name. */
  name: string;
  /** Whether it is a folder. */
  isDirectory: boolean;
  /** Its size (a folder: none). */
  fileSize?: number;
  /** When it was changed. */
  modified?: Date;
  /** What is in it. */
  listFiles(done: (files: OldFolder[]) => void, failed: (error: unknown) => void): void;
}

/** What is in a stick's folder. */
export interface StickEntry {
  /** Its name. */
  name: string;
  /** Whether it is a folder. */
  folder: boolean;
  /** Its size (-1 = not told). */
  size: number;
  /** When it was changed ('' = not told). */
  modified: string;
}

/** An open file, as the TV has it. */
interface FileHandle {
  /** Goes to a place; the place it then is at. */
  seekNonBlocking(offset: number, done: (at: number) => void, failed: (error: unknown) => void, whence: string): void;
  /** Reads on from there. */
  readDataNonBlocking(done: (bytes: Uint8Array) => void, failed: (error: unknown) => void, size: number): void;
  /** All of it as text, at once. */
  readString(): string;
  /** Writes a text. */
  writeString(text: string): void;
  /** Writes bytes. */
  writeData(bytes: Uint8Array): void;
  /** Closes it. */
  close(): void;
}

/** A stick's file, open to be read. */
export interface StickFile {
  /** Its size. */
  size: number;
  /** Reads bytes of it. */
  read(offset: number, length: number): Promise<Uint8Array>;
  /** Closes it. */
  close(): void;
}

/** The TV has this long to answer about its files (the user, too, when asked), ms. */
const ANSWER_MS = 60000;
/** The permission a stick may want of the user. */
const STICK_PRIVILEGE = 'http://tizen.org/privilege/externalstorage';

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

/**
 * The TV's files.
 * @returns their object, or null (a browser).
 */
function files(): NonNullable<TizenApi['filesystem']> | null {
  const t = api('tizen') as TizenApi | null;
  return (t && t.filesystem) || null;
}

/**
 * Something the TV answers later.
 * @param ask asks it.
 * @returns what it answered; fails with an Error in the TV's words.
 */
function later<T>(ask: (done: (value: T) => void, failed: (error: unknown) => void) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    // Fails, in words.
    const failed = (e: unknown): void => {
      window.clearTimeout(timer);
      reject(new Error(wordsOf(e)));
    };
    const timer = window.setTimeout(() => reject(new Error('the TV gave no answer in ' + ANSWER_MS / 1000 + ' s')), ANSWER_MS);
    try {
      ask((value) => {
        window.clearTimeout(timer);
        resolve(value);
      }, failed);
    } catch (e) {
      failed(e);
    }
  });
}

/**
 * Whether the user lets the reader at a stick: asked for when the TV says that it is to be.
 * @returns the TV's words ('' = this TV asks nobody).
 */
export async function askForSticks(): Promise<string> {
  const t = api('tizen') as TizenApi | null;
  const ppm = t && t.ppm;
  if (!ppm) {
    return '';
  }
  const now = String(ppm.checkPermission(STICK_PRIVILEGE));
  return now !== 'PPM_ASK' ? now :
    'asked: ' + await later<string>((done, failed) => ppm.requestPermission(STICK_PRIVILEGE, done, failed));
}

/**
 * The storages the TV has now.
 * @returns them ([] in a browser); fails when it does not say.
 */
export async function storages(): Promise<{label: string; stick: boolean; state: string}[]> {
  const f = files();
  const all = f ? await later<Storage[]>((done, failed) => f.listStorages(done, failed)) : [];
  return Array.from(all).map((s) => ({label: tidy(s.label), stick: String(s.type) === 'EXTERNAL', state: tidy(s.state)}));
}

/**
 * Tells when a storage comes or goes.
 * @param told told its label and its state.
 */
export function onStorage(told: (label: string, state: string) => void): void {
  const f = files();
  if (!f) {
    return;
  }
  try {
    f.addStorageStateChangeListener((s) => told(tidy(s.label), tidy(s.state)), (e) => log('usb: ' + wordsOf(e)));
  } catch (e) {
    log('usb: this TV does not tell when a stick comes - ' + wordsOf(e));
  }
}

/**
 * The names in a stick's folder.
 * @param path the folder ("removable_sda1/Books").
 * @returns them; fails when it cannot be listed.
 */
export async function namesIn(path: string): Promise<string[]> {
  const f = files();
  return f ? Array.from(await later<string[]>((done, failed) => f.listDirectory(path, done, failed))).map(String) : [];
}

/**
 * What is in a stick's folder, with the sizes: by the TV's older call.
 * @param path the folder.
 * @returns it, or null when this TV has not that call; fails when the folder cannot be listed.
 */
export async function filesIn(path: string): Promise<StickEntry[] | null> {
  const f = files();
  if (!f || typeof f.resolve !== 'function') {
    return null;
  }
  const folder = await later<OldFolder>((done, failed) => f.resolve(path, done, failed, 'r'));
  if (typeof folder.listFiles !== 'function') {
    return null;
  }
  const all = await later<OldFolder[]>((done, failed) => folder.listFiles(done, failed));
  return Array.from(all).map((o): StickEntry => ({
    name: String(o.name), folder: !!o.isDirectory, size: !o.isDirectory && Number(o.fileSize) >= 0 ? Number(o.fileSize) : -1,
    modified: o.modified && typeof o.modified.getTime === 'function' ? String(o.modified.getTime()) : ''
  }));
}

/**
 * Whether a path of a stick's is a folder.
 * @param path the path.
 * @returns the answer (false also when the TV cannot say).
 */
export function isFolder(path: string): boolean {
  const f = files();
  try {
    return !!f && f.isDirectory(path);
  } catch (e) {
    return false;
  }
}

/**
 * A stick's file as an address of this TV's own.
 * @param path the path.
 * @returns it ('' = none given).
 */
export function addressOf(path: string): string {
  const f = files();
  return f ? String(f.toURI(path) || '') : '';
}

/**
 * Opens a stick's file to be read, and nothing else.
 * @param path the path.
 * @returns it; fails in the TV's words.
 */
export async function openStickFile(path: string): Promise<StickFile> {
  const f = files();
  if (!f) {
    throw new Error('no files here');
  }
  let handle: FileHandle;
  try {
    handle = f.openFile(path, 'r');
  } catch (e) {
    throw new Error(wordsOf(e));
  }
  const size = await later<number>((done, failed) => handle.seekNonBlocking(0, done, failed, 'END'));
  // (one place in the file at a time: each read waits for the one before)
  let turn: Promise<unknown> = Promise.resolve();
  return {
    size: Number(size),
    read: (offset, length) => {
      const mine = turn.then(async () => {
        await later<number>((done, failed) => handle.seekNonBlocking(offset, done, failed, 'BEGIN'));
        const b = await later<Uint8Array>((done, failed) => handle.readDataNonBlocking(done, failed, length));
        if (b.length !== length) {
          throw new Error('it gave ' + b.length + ' bytes for ' + length);
        }
        return b;
      });
      turn = mine.catch(() => undefined);
      return mine;
    },
    close: () => {
      // (after the reads under way)
      turn = turn.then(() => {
        try {
          handle.close();
        } catch (e) {
          log('usb: close - ' + wordsOf(e));
        }
      });
    }
  };
}

/**
 * Whether the reader can have files of its own in the TV's "documents".
 * @returns the answer.
 */
export function canKeepFiles(): boolean {
  const f = files();
  return !!f && typeof f.openFile === 'function';
}

/**
 * Does something with one of the reader's own files, and closes it.
 * @param path its path.
 * @param mode "r" or "w" (made anew, its folders too).
 * @param what does it.
 * @returns what that gave; fails in the TV's words.
 */
function withOwn<T>(path: string, mode: 'r' | 'w', what: (handle: FileHandle) => T): T {
  const f = files();
  if (!f) {
    throw new Error('no files here');
  }
  let handle: FileHandle | null = null;
  try {
    handle = f.openFile(path, mode, mode === 'w');
    return what(handle);
  } catch (e) {
    throw new Error(wordsOf(e));
  } finally {
    if (handle) {
      try {
        handle.close();
      } catch (e) {
        log('tv: a file of its own not closed - ' + wordsOf(e));
      }
    }
  }
}

/**
 * One of the reader's own files, as text.
 * @param path its path.
 * @returns the text; fails when it is not there.
 */
export function readOwnText(path: string): string {
  return withOwn(path, 'r', (h) => String(h.readString()));
}

/**
 * Writes one of the reader's own files.
 * @param path its path.
 * @param text what it holds from now on.
 */
export function writeOwnText(path: string, text: string): void {
  withOwn(path, 'w', (h) => h.writeString(text));
}

/**
 * One of the reader's own files, as bytes.
 * @param path its path.
 * @returns the bytes, or null when it is not there.
 */
export async function readOwnBytes(path: string): Promise<Uint8Array | null> {
  let file: StickFile;
  try {
    file = await openStickFile(path);
  } catch (e) {
    return null;
  }
  try {
    return file.size ? await file.read(0, file.size) : null;
  } catch (e) {
    return null;
  } finally {
    file.close();
  }
}

/**
 * Deletes one of the reader's own folders and all in it (Samsung's deleteDirectory, since Tizen 5.0).
 * @param path the folder.
 * @returns false when it was not there; fails in the TV's words.
 */
export async function deleteOwnFolder(path: string): Promise<boolean> {
  const f = files();
  if (!f || !isFolder(path)) {
    return false;
  }
  if (typeof f.deleteDirectory !== 'function') {
    throw new Error('this TV has not the call');
  }
  const call = f.deleteDirectory.bind(f);
  await later<string>((done, failed) => call(path, true, done, failed));
  return true;
}

/**
 * One of the reader's own files as an address of this TV's.
 * @param path its path.
 * @returns it ('' = none given).
 */
export function addressOfOwn(path: string): string {
  return addressOf(path);
}

/** The reader's second program (config.xml's tizen:service; app/service/service.js). */
const SERVICE = 'epubunumtv.service';
/** It has this long to answer, ms. */
const SERVICE_MS = 20000;

/**
 * Whether the TV runs programs in the background.
 * @returns its word ("true", "false", or that it did not say).
 */
export function serviceHere(): string {
  const t = api('tizen') as TizenApi | null;
  return asked('programs in the background', () => t && t.systeminfo ?
    String(t.systeminfo.getCapability('http://tizen.org/feature/web.service')) : '') || 'not told of';
}

/**
 * Has the reader's second program give the TV a row for its home screen.
 * @param row the row, as Samsung has it written.
 * @returns what it answered; fails in the TV's words when it cannot be asked.
 */
export function askService(row: string): Promise<string> {
  const t = api('tizen') as TizenApi | null;
  return new Promise((resolve, reject) => {
    const app = t && t.application;
    if (!t || !app || !app.launchAppControl || !t.ApplicationControl || !t.ApplicationControlData) {
      reject(new Error('this TV starts no other program'));
      return;
    }
    const timer = window.setTimeout(() => reject(new Error('its program did not answer in ' + SERVICE_MS / 1000 + ' s')), SERVICE_MS);
    // Ends the waiting with a failure.
    const failed = (why: string): void => {
      window.clearTimeout(timer);
      reject(new Error(why));
    };
    try {
      app.launchAppControl(new t.ApplicationControl('http://tizen.org/appcontrol/operation/pick', null, 'image/jpeg', null,
        [new t.ApplicationControlData('caller', ['ForegroundApp']), new t.ApplicationControlData('row', [row])]), SERVICE,
      () => log('home row: the second program is started'), (e) => failed('its program was not started - ' + wordsOf(e)), {
        onsuccess: (data) => {
          window.clearTimeout(timer);
          const said = Array.from(data || []).filter((d) => d.key === 'said')[0];
          resolve(said ? tidy(said.value[0]) : 'its program answered nothing');
        },
        onfailure: () => failed('its program said that it failed')
      });
    } catch (e) {
      failed(wordsOf(e));
    }
  });
}

/**
 * Tells what the reader was opened with by a tile of its row: at the start, and while it runs.
 * @param told told the tile's own words, as the TV wraps them.
 */
export function onAsked(told: (payload: string) => void): void {
  // Looks at what the reader was last asked.
  const look = (): void => {
    const t = api('tizen') as TizenApi | null;
    try {
      const app = t && t.application ? t.application.getCurrentApplication() : null;
      const by = app && app.getRequestedAppControl ? app.getRequestedAppControl() : null;
      const data = Array.from(by && by.appControl && by.appControl.data || []);
      const payload = data.filter((d) => d.key === 'PAYLOAD')[0];
      if (payload && payload.value[0]) {
        told(String(payload.value[0]));
      }
    } catch (e) {
      log('home row: what the reader was opened with - ' + wordsOf(e));
    }
  };
  window.addEventListener('appcontrol', look);
  look();
}

/** A refusal to write bytes was said. */
let bytesRefused = false;

/**
 * Writes one of the reader's own files (a refusal is the log's, once).
 * @param path its path.
 * @param bytes what it holds from now on.
 */
export function writeOwnBytes(path: string, bytes: Uint8Array): void {
  try {
    withOwn(path, 'w', (h) => h.writeData(bytes));
  } catch (e) {
    if (!bytesRefused) {
      bytesRefused = true;
      log('tv: a file of its own not written - ' + tidy(String(e && (e as Error).message || e)));
    }
  }
}
