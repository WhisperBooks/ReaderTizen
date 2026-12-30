// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// THE READER'S OWN ROW ON THE TV'S HOME SCREEN - A TEST (zip 22; the owner, 2026-12-30 09:11: "if you're on the
// home screen you get your own row(s)"). Samsung calls it Smart Hub Preview (notes/Tizen.md 11): tiles over an
// application's icon, each opening something in it. To be, if it works: the books read last.
//
// What is not known, and is tried here: whether this TV shows it for a reader that is not from the store; whether a
// tile's picture may lie on the TV itself (Samsung's examples are all on the web) - without that a private book
// has no cover there. A picture the TV cannot get may spoil the whole row, so each is sent alone too.
//
// IN DEVELOPER MODE ALONE: Settings, Home screen row. Nothing is sent by itself.

import {openBox} from './Box';
import {log, tidy} from './Log';
import {addressOfOwn, askService, onAsked, serviceHere, writeOwnBytes} from './Tv';

/** The web's picture: the reader's icon, where its sources are. */
const WEB_PICTURE = 'https://raw.githubusercontent.com/WhisperBooks/ReaderTizen/main/app/icon.png';
/** The TV's: drawn here, written there (Forget everything takes the folder away). */
const OWN_PICTURE = 'documents/epubunum-dev/row-tile.jpg';
/** Its side, px (Samsung: 250 px high at least, 360 KB at most). */
const SIDE = 500;
/** Samsung wants this long between two rows, ms. */
const AGAIN_MS = 600000;

/** Which tiles are sent. */
export type RowTest = 'web' | 'tv' | 'both';

/** When a row was last sent, ms (0 = not in this run). */
let sentAt = 0;

/**
 * Draws the TV's own picture and writes it there.
 * @returns its address, as the TV gives it; fails with why there is none.
 */
async function ownPicture(): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIDE;
  const g = canvas.getContext('2d');
  if (!g) {
    throw new Error('no canvas');
  }
  g.fillStyle = '#ffbe28';
  g.fillRect(0, 0, SIDE, SIDE);
  g.fillStyle = '#1c3454';
  g.font = 'bold 110px sans-serif';
  g.textAlign = 'center';
  g.fillText('From', SIDE / 2, 225);
  g.fillText('this TV', SIDE / 2, 345);
  const bytes = Uint8Array.from(window.atob(canvas.toDataURL('image/jpeg', 0.9).split(',')[1]), (c) => c.charCodeAt(0));
  writeOwnBytes(OWN_PICTURE, bytes);
  const address = addressOfOwn(OWN_PICTURE);
  if (!address) {
    throw new Error('the TV gave it no address');
  }
  log('home row: a picture of ' + Math.round(bytes.length / 1024) + ' kB written - ' + address);
  return address;
}

/**
 * Sends a row to the TV, and says how it went.
 * @param which its tiles.
 */
export async function sendRow(which: RowTest): Promise<void> {
  const now = Date.now();
  if (sentAt && now - sentAt < AGAIN_MS) {
    const left = Math.ceil((AGAIN_MS - (now - sentAt)) / 60000);
    log('home row: not sent - the TV wants 10 minutes between two, ' + left + ' to go');
    openBox('Home screen row', 'The TV wants 10 minutes between two rows: ' + left + (left === 1 ? ' more minute.' : ' more minutes.'),
      [{label: 'Close'}]);
    return;
  }
  let said: string;
  try {
    log('home row: ' + which + ' asked for - the TV says that programs in the background are ' + serviceHere());
    const tiles: Record<string, unknown>[] = [];
    // A tile.
    const tile = (title: string, address: string, name: string): void => {
      tiles.push({title: title, subtitle: 'epubunum', image_ratio: '1by1', image_url: address,
        action_data: JSON.stringify({test: name}), is_playable: false});
    };
    if (which !== 'tv') {
      tile('From the web', WEB_PICTURE, 'web');
    }
    if (which !== 'web') {
      tile('From this TV', await ownPicture(), 'tv');
    }
    said = await askService(JSON.stringify({sections: [{title: 'epubunum test', tiles: tiles}]}));
    if (said === 'the TV took it') {
      sentAt = now;
    }
  } catch (e) {
    said = 'not sent - ' + tidy(String(e && (e as Error).message || e));
  }
  log('home row: ' + which + ' - ' + said);
  openBox('Home screen row', 'The answer: ' + said + '.' + (sentAt === now ?
    '\nPress Home, and stop on epubunum among the icons.' : ''), [{label: 'Close'}]);
}

/** Begins: a tile chosen on the home screen is heard of, whether it started the reader or the reader was there already. */
export function startHomeRow(): void {
  onAsked((payload) => {
    let test = '';
    try {
      const values = (JSON.parse(payload) as {values?: unknown}).values;
      const own = (typeof values === 'string' ? JSON.parse(values) : values) as {test?: unknown} | undefined;
      test = own && typeof own.test === 'string' ? tidy(own.test) : '';
    } catch (e) {
      // (said below)
    }
    log('home row: A TILE WAS CHOSEN - ' + (test || 'not understood: ' + tidy(payload)));
    openBox('Home screen row', 'A tile brought you here: ' + (test === 'web' ? 'From the web.' : test === 'tv' ? 'From this TV.' :
      'it was not understood.'), [{label: 'Close'}]);
  });
}
