// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// THE BOOK'S SOUND: ReaderVega's Sound, on the page's ONE <audio> element
// (a TV plays one at a time). A clip in the file
// already loaded is a seek; another file is another address given to the
// same element.
//
// A TV'S CLOCK MAY MOVE IN STEPS (the owner's LG: 0.2 s; this one: TO
// SEE) and a word lasts about 0.3 s: THE TIME TOLD TO THE BOOK IS RECKONED BETWEEN THE STEPS - from the moment the element's time
// was last seen to change, by the page's own clock, while it plays - never
// further than one step ahead of what the element says. The element is
// looked at every 25 ms while it plays.
//
// SPEED (Reading > Speed, 0.5 - 1.5): the element's playbackRate, as
// Samsung's page has it; the pitch kept, as an element does by itself.
// What is heard: notes/Tizen.md 5, TO SEE (heard there at every speed, 2026-12-28; the owner's LG is silent so).
//
// A LONG SOUND IS FED (zip 03 - Feed.ts, Mp4.ts): a file whose index is large
// is not given to the element by its address, for a player fetches the whole
// index before its first sound; the reader finds the place itself and gives
// the element the sound piece by piece. `address` stays the file's own, so
// that the book knows its file by it. Whatever does not go that way - another
// kind of file, a TV that refuses - is played by its address as ever.
//
// A BOOK OF MANY .mp3 FILES (zip 05) is fed too, each file going on behind the
// one before (Feed.ts): the book says which by `after`. The element's time then
// runs through them all; `address`, the time and the length told are always
// those of the file that is heard.
//
// A /slice ADDRESS HOLDS A PROOF: an address is never logged.

import {canFeed, Feed, FedFile, FedSound, NO_ADDRESS} from './Feed';
import {log, tidy} from './Log';
import {Pages, ReadSound} from './Boxes';
import {Mp3Index} from './Mp3';
import {SoundIndex} from './Mp4';

/** A sound's file as the book reads it: its bytes, by the reader's own calls. */
export interface SoundFile {
  /** Its bytes, by pages: read by `source`. */
  pages: Pages;
  /** Reads bytes of it from the server it is read from now. */
  source: ReadSound;
  /** Its index, once looked for (null in it = to be played by its address). */
  index?: Promise<FedSound | null>;
  /** It is an .mp3 (else an MP4). */
  mp3: boolean;
  /** The TV would not be fed it: played by its address from then on (zip 20: this file alone, not every one of its kind). */
  refused?: boolean;
}

/** This many files are kept as they were looked at. */
const FILES_KEPT = 4;
/** The files looked at last, by what they are (the one used last at the end). */
const filesKept = new Map<string, SoundFile>();

/**
 * A sound's file. One looked at before in this run is the same one again,
 * its index with it (2 s from a panel, by the owner's log of 1.0.3) - read
 * from where it lies now.
 * @param key what it is: the book, its size and date, and the sound's place in it.
 * @param size its size.
 * @param source reads its bytes.
 * @param mp3 it is an .mp3.
 * @returns the file.
 */
export function soundFile(key: string, size: number, source: ReadSound, mp3 = false): SoundFile {
  let file = filesKept.get(key);
  if (file) {
    file.source = source;
    filesKept.delete(key);
  } else {
    const made: SoundFile = {pages: new Pages((offset, length) => made.source(offset, length), size), source: source,
      mp3: mp3};
    file = made;
  }
  filesKept.set(key, file);
  if (filesKept.size > FILES_KEPT) {
    filesKept.delete(filesKept.keys().next().value as string);
  }
  return file;
}

/** The most of a sound read whole, for a player that is to have it so, bytes. */
const WHOLE_MOST = 300 * 1048576;
/** ... by pieces of this. */
const WHOLE_PIECE = 1048576;
/** An index smaller than this is left to the player, bytes (half a second of a slow panel's). */
const FEED_FROM = 262144;
/** Fed, and not one sound after this long though the player has some: played by its address, ms. */
const FED_SILENT_MS = 8000;

/** So many files of a kind refused, and none of it ever heard fed: the TV does not take that kind, and is not asked again in this run. */
const REFUSED_MOST = 3;

/** What the player is doing, for the screen and the book. */
export interface SoundState {
  /** A file is given to the player. */
  loaded: boolean;
  /** It plays (it is not paused - its first sound may still be on its way). */
  playing: boolean;
  /** Where it is, seconds (reckoned between the element's steps while it plays). */
  time: number;
  /** How long it is, seconds (0 = not known yet). */
  duration: number;
  /** The speed. */
  rate: number;
  /** The time is where it was asked to be (false between a load and its first seek). */
  settled: boolean;
  /** It came to its end. */
  ended: boolean;
  /** Its time is moving: sound is coming (false from a load or a seek until the element's time first moves on). */
  moving: boolean;
}

/** Told at every change of the sound's state. */
export type SoundListener = (state: SoundState) => void;

/** A seek not seen in currentTime by then is taken as done anyway, ms. */
const SETTLE_MS = 8000;
/** The element is looked at this often while it plays, ms. */
const LOOK_MS = 25;
/** The reckoned time goes no further past the element's own than this, s (its step is 0.2 s). */
const AHEAD_MOST = 0.25;

/** The state when there is no file. */
const NONE: SoundState = {
  loaded: false, playing: false, time: 0, duration: 0, rate: 1, settled: true, ended: false, moving: false
};

/** The book's sound. */
export class Sound {
  /** The one element (made at the first use, kept for the reader's life). */
  private audio: HTMLAudioElement | null = null;
  /** The address given to it ('' when none). */
  private address = '';
  /** A time to go to once the file has its metadata (-1 = none). */
  private pendingSeek = -1;
  /** When the pending seek was asked (ms) - settled anyway after SETTLE_MS. */
  private pendingSince = 0;
  /** The file has its metadata (a seek can be made now). */
  private ready = false;
  /** Play once the metadata has come and the seek is set - never before, or the file's start is heard first. */
  private playWhenReady = false;
  /** The element was asked to play, and nobody has paused it since (its own word is "paused" after an error - zip 20). */
  private asked = false;
  /** The element's time as last seen, s. */
  private seenTime = 0;
  /** When it was seen to change to that (the page's clock, ms). */
  private seenAt = 0;
  /** The element's time has moved on since the last load or seek. */
  private moving = false;
  /** When the address was given (ms), for the log's "first sound". */
  private began = 0;
  /** Whether the first sound of this address was said. */
  private saidFirst = false;
  /** The timer that looks at the element while it plays (0 = none). */
  private timer = 0;
  /** Who is told. */
  private listeners: SoundListener[] = [];
  /** The state, replaced at every change. */
  private state: SoundState = NONE;
  /** The files that may be fed, by their addresses (told by the book). */
  private files: Record<string, SoundFile> = {};
  /** What feeds the element now (null = it has the file's address). */
  private feed: Feed | null = null;
  /** How many files of a kind this TV refused to be fed, by the kind (its mime). */
  private refused: Record<string, number> = {};
  /** The kinds heard fed in this run: this TV takes them, whatever one file does. */
  private heardFed: Record<string, boolean> = {};
  /** The address of a sound read whole ('' = none). */
  private wholeUrl = '';
  /** What the element is fed ('' = nothing). */
  private feedMime = '';
  /** Where the file that is heard begins in the element's time, s. */
  private base = 0;
  /** Its length by the feed, s (0 = the element's word). */
  private fedLength = 0;
  /** When it began to play fed without a sound yet (ms; 0 = not so). */
  private silentSince = 0;
  /** Told when the player cannot play what it was given (in words; no address in them). */
  onError: (words: string) => void = () => undefined;
  /** The book's word on which file goes on behind one (by its address; null = none). */
  after: (url: string) => {url: string; file: SoundFile} | null = () => null;

  /**
   * Listens (told the state at once).
   * @param listener told at every change.
   */
  listen(listener: SoundListener): void {
    this.listeners.push(listener);
    listener(this.state);
  }

  /**
   * Tells of a file that may be fed.
   * @param url its address.
   * @param file how it is read.
   */
  know(url: string, file: SoundFile): void {
    this.files[url] = file;
  }

  /**
   * A file's address is another one (its server has given another session,
   * and the old address ended with the old one). Fed, it is only known by
   * the new one. By its address and paused, the element is given the new one at
   * the same place, still paused - it would ask for more by the old one and be
   * refused (the PicoPanel's log, 2026-12-28, after the TV had slept).
   * Playing, it is left alone: what it has asked for goes on coming.
   * @param was the old address.
   * @param now the new one.
   */
  renew(was: string, now: string): void {
    if (!was || !now || was === now) {
      return;
    }
    if (this.feed && this.feed.baseOf(was) >= 0) {
      this.feed.rename(was, now);
      if (this.address === was) {
        this.address = now;
      }
      return;
    }
    const audio = this.audio;
    if (this.address === was && audio && audio.paused && !this.playWhenReady) {
      const at = this.pendingSeek >= 0 ? this.pendingSeek : Math.max(0, this.seenTime);
      log('sound: paused at ' + at.toFixed(2) + ' s - given its new address there, still paused');
      this.load(now, at, this.state.rate, false);
    }
  }

  /** Forgets every file told of (the book closed). */
  forget(): void {
    this.files = {};
  }

  /** The address loaded ('' = none). */
  get url(): string {
    return this.address;
  }

  /** The state now. */
  get current(): SoundState {
    return this.state;
  }

  /** How much more the player has from where it is, s: to the file's end is as good as any (Infinity). */
  get ahead(): number {
    const audio = this.audio;
    if (!audio || !this.address || audio.readyState < 1) {
      return 0;
    }
    const now = Number(audio.currentTime) || 0;
    for (let i = 0; i < audio.buffered.length; i++) {
      if (audio.buffered.start(i) <= now + 0.1 && audio.buffered.end(i) >= now) {
        return audio.buffered.end(i) >= audio.duration - 1 ? Infinity : audio.buffered.end(i) - now;
      }
    }
    return 0;
  }

  /**
   * Replaces the state and tells the listeners.
   * @param next the new state.
   */
  private set(next: SoundState): void {
    this.state = next;
    this.listeners.forEach((l) => l(next));
  }

  /**
   * The element, made at its first use with its listeners.
   * @returns it.
   */
  private element(): HTMLAudioElement {
    if (this.audio) {
      return this.audio;
    }
    const audio = document.createElement('audio');
    this.audio = audio;
    audio.preload = 'auto';
    document.body.appendChild(audio);
    // Two decimals of a time.
    const at = (): string => ((Number(audio.currentTime) || 0) - this.base).toFixed(2);
    audio.addEventListener('loadedmetadata', () => {
      log('sound: its index is here after ' + (Date.now() - this.began) + ' ms - ' +
        (Number(audio.duration) || 0).toFixed(0) + ' s of sound');
      this.seekNow();
    });
    for (const name of ['loadedmetadata', 'playing', 'pause', 'seeked', 'ended', 'timeupdate']) {
      audio.addEventListener(name, () => this.update());
    }
    audio.addEventListener('seeking', () => {
      this.moving = false;
    });
    audio.addEventListener('playing', () => {
      if (!this.saidFirst) {
        this.saidFirst = true;
        log('sound: the first sound ' + (Date.now() - this.began) + ' ms after its address was given, at ' + at() + ' s');
      } else {
        log('sound: the player plays at ' + at() + ' s');
      }
      this.watch(true);
    });
    audio.addEventListener('pause', () => {
      this.asked = this.asked && !!audio.error;
      log('sound: the player paused at ' + at() + ' s');
      this.watch(false);
    });
    for (const name of ['ended', 'waiting', 'stalled']) {
      audio.addEventListener(name, () => {
        if (this.address) {
          log('sound: ' + name + ' at ' + at() + ' s');
        }
      });
    }
    audio.addEventListener('error', () => {
      // (an element whose address was taken away says "error" too: not one)
      if (!this.address) {
        return;
      }
      const error = audio.error;
      // (the engine's reason is longer than a line of tidy's: three of them)
      const why = error && error.message ? [0, 80, 160].map((from) => tidy(error.message.substring(from, from + 80))).join(' ').trim() : '';
      const words = 'code ' + (error ? error.code : '?') + (why ? ' ' + why : '');
      log('sound: ERROR ' + words + ' at ' + at() + ' s');
      if (this.feed) {
        this.byAddress('it says ' + words);
        return;
      }
      this.watch(false);
      this.onError(words);
    });
    return audio;
  }

  /**
   * Looks at the element every LOOK_MS while it plays - or stops looking.
   * @param on whether it plays.
   */
  private watch(on: boolean): void {
    window.clearInterval(this.timer);
    this.timer = on ? window.setInterval(() => this.update(), LOOK_MS) : 0;
  }

  /**
   * The element's state taken: its time reckoned between its steps while
   * it plays, the pending seek settled when the time is there.
   */
  private update(): void {
    const audio = this.audio;
    if (!audio || !this.address) {
      return;
    }
    const now = performance.now();
    const whole = Number(audio.currentTime) || 0;
    if (this.feed) {
      const heard = this.feed.heard(whole);
      this.base = heard.base;
      this.fedLength = heard.duration;
      if (heard.url !== this.address && this.pendingSeek < 0) {
        log('sound: into the next file without a break');
        this.address = heard.url;
        this.seenTime -= heard.base;
      }
    }
    const own = whole - this.base;
    const plays = !audio.paused && !audio.ended;
    if (own !== this.seenTime) {
      // its time has changed: this moment is that time (a jump - a seek - is no moving on)
      if (own > this.seenTime && own - this.seenTime < 1 && plays) {
        this.moving = true;
        if (this.feed) {
          this.heardFed[this.feedMime] = true;
        }
      }
      this.seenTime = own;
      this.seenAt = now;
    }
    if (this.feed && plays && !this.moving && audio.buffered.length && audio.readyState > 2) {
      this.silentSince = this.silentSince || now;
      if (now - this.silentSince > FED_SILENT_MS) {
        this.byAddress('no sound came of it');
        return;
      }
    } else {
      this.silentSince = 0;
    }
    let time = own;
    if (plays && this.moving) {
      time = own + Math.min(AHEAD_MOST, Math.max(0, (now - this.seenAt) / 1000) * (Number(audio.playbackRate) || 1));
    }
    let settled = this.pendingSeek < 0;
    if (!settled && (Math.abs(own - this.pendingSeek) < 1.5 || Date.now() - this.pendingSince > SETTLE_MS)) {
      this.pendingSeek = -1;
      settled = true;
    }
    this.set({
      loaded: true,
      playing: !audio.paused,
      time: time,
      duration: this.fedLength || Number(audio.duration) || 0,
      rate: this.state.rate,
      settled: settled,
      ended: Boolean(audio.ended),
      moving: this.moving && plays
    });
  }

  /**
   * The metadata is here: the pending seek made, then - asked for - played.
   */
  private seekNow(): void {
    const audio = this.audio;
    if (!audio || !this.address) {
      return;
    }
    this.ready = true;
    if (this.pendingSeek >= 0) {
      log('sound: to ' + this.pendingSeek.toFixed(2) + ' s');
      try {
        audio.currentTime = this.pendingSeek;
      } catch (e) {
        log('sound: seek - ' + tidy(String(e)));
      }
    }
    if (this.playWhenReady) {
      this.playWhenReady = false;
      this.start();
    }
  }

  /**
   * Has the element play (a refusal is the log's and the page's).
   */
  private start(): void {
    const audio = this.audio;
    if (!audio) {
      return;
    }
    this.asked = true;
    try {
      const asked = audio.play();
      if (asked && typeof asked.catch === 'function') {
        asked.catch((e) => {
          // (a pause or another address before it began is not a refusal)
          if (e && e.name === 'AbortError') {
            return;
          }
          log('sound: play refused - ' + tidy(String(e)));
          this.onError('the player refused to play (' + tidy(String(e && e.name)) + ')');
        });
      }
    } catch (e) {
      log('sound: play - ' + tidy(String(e)));
    }
  }

  /**
   * Plays an address from a time: a seek when it is the one loaded, else
   * the address given to the element.
   * @param url the address (BookManager's /slice).
   * @param at seconds into it.
   * @param rate the speed.
   */
  async playFrom(url: string, at: number, rate: number): Promise<void> {
    const audio = this.audio;
    // (a file given behind or before the one heard: there already)
    const base = this.feed ? this.feed.baseOf(url) : -1;
    if (audio && (url === this.address || base >= 0)) {
      try {
        this.address = url;
        this.base = Math.max(0, base);
        this.seenTime = -1;
        this.pendingSeek = at;
        this.pendingSince = Date.now();
        this.moving = false;
        this.set({...this.state, ended: false, settled: false, moving: false});
        if (this.ready) {
          audio.currentTime = this.base + at;
          if (audio.paused) {
            this.start();
          }
        } else {
          // the metadata not here yet: played by seekNow, after its seek
          this.playWhenReady = true;
        }
        this.setRate(rate);
      } catch (e) {
        log('sound: seek - ' + tidy(String(e)));
      }
      return;
    }
    this.load(url, at, rate, true);
  }

  /**
   * Loads an address and seeks it to a time, without playing - at a book's
   * open, so that Play then starts at once.
   * @param url the address.
   * @param at seconds into it.
   * @param rate the speed.
   */
  async prepare(url: string, at: number, rate: number): Promise<void> {
    if (this.audio && url === this.address) {
      return;
    }
    log('sound: prepared at ' + at.toFixed(2) + ' s');
    this.load(url, at, rate, false);
  }

  /**
   * Gives the element an address, sought to a time once it has its metadata.
   * @param url the address.
   * @param at seconds into it.
   * @param rate the speed.
   * @param play play once it is there (else wait for playFrom).
   */
  private load(url: string, at: number, rate: number, play: boolean): void {
    const audio = this.element();
    this.watch(false);
    this.address = url;
    this.base = 0;
    this.fedLength = 0;
    this.ready = false;
    this.moving = false;
    this.saidFirst = false;
    this.began = Date.now();
    this.seenTime = 0;
    this.seenAt = performance.now();
    this.pendingSeek = at > 0.05 ? at : -1;
    this.pendingSince = Date.now();
    this.set({...NONE, rate: this.state.rate, loaded: true, settled: this.pendingSeek < 0});
    // never autoplay: the start of the file would be heard before the seek - seekNow plays
    audio.autoplay = false;
    this.playWhenReady = play;
    this.asked = false;
    this.unfeed();
    const file = this.files[url];
    if (!file) {
      this.give(url);
      this.setRate(rate);
      return;
    }
    // (another file's sound, and its end, are not this one's while its index is looked at)
    audio.removeAttribute('src');
    audio.load();
    this.setRate(rate);
    void this.indexOf(file, url.indexOf(NO_ADDRESS) === 0 ? 0 : FEED_FROM).then((index) => {
      if (this.address !== url || this.feed) {
        return;
      }
      if (!index || file.refused || this.kindRefused(index.mime)) {
        this.giveFile(url, file);
      } else {
        const feed = new Feed({url: url, index: index}, audio, Math.max(0, this.pendingSeek), (from) => this.follow(from),
          (why) => this.byAddress(why));
        this.feed = feed;
        this.feedMime = index.mime;
        this.give(feed.address);
      }
      this.setRate(this.state.rate);
    });
  }

  /**
   * A file's index, looked for once.
   * @param file the file.
   * @param least a smaller index is left to the player, bytes.
   * @returns it (null = to be played by its address).
   */
  private indexOf(file: SoundFile, least: number): Promise<FedSound | null> {
    if (!file.index) {
      const opened: Promise<{index: FedSound | null; why: string}> = file.mp3 ? Mp3Index.open(file.pages) :
        SoundIndex.open(file.pages, least);
      file.index = opened.then((got) => {
        if (!got.index) {
          log('sound: by its address - ' + got.why);
          if (got.why.indexOf('its index was not read') === 0) {
            // (its server away, say: looked for again the next time)
            file.index = undefined;
          }
          return null;
        }
        const it = got.index;
        const can = canFeed(it.mime);
        if (!file.mp3 || !can) {
          log('sound: ' + (file.mp3 ? 'an .mp3' : `its index is ${(it.size / 1048576).toFixed(1)} MB, at the ` +
            `${it.atEnd ? 'END' : 'start'} of the file`) + ' - ' +
            (can && !file.refused && !this.kindRefused(it.mime) ? 'read where it is wanted, the sound fed to the player (' + it.what + ')' :
              can ? 'by its address, as refused before' : 'this TV takes no pieces of ' + it.mime));
        }
        return can ? it : null;
      });
    }
    return file.index;
  }

  /**
   * The file to go on with behind one.
   * @param from the one.
   * @returns it, null when there is none or it is of another kind; fails when it could not be read now.
   */
  private async follow(from: FedFile): Promise<FedFile | null> {
    const next = this.after(from.url);
    if (!next) {
      return null;
    }
    const index = await this.indexOf(next.file, FEED_FROM);
    if (!index && !next.file.index) {
      throw new Error('the next file could not be looked at');
    }
    if (!index || next.file.refused || !index.joins || index.mime !== from.index.mime || index.alike !== from.index.alike) {
      log('sound: the next file is of another kind - given when this one has ended');
      return null;
    }
    return {url: next.url, index: index};
  }

  /**
   * Has the element load a file that is not fed: by its address - or, when
   * it has none, read whole first.
   * @param url its address.
   * @param file how it is read.
   */
  private giveFile(url: string, file: SoundFile): void {
    if (url.indexOf(NO_ADDRESS) !== 0) {
      this.give(url);
      return;
    }
    const size = file.pages.length;
    if (size > WHOLE_MOST) {
      this.onError('it is too large to be read whole');
      return;
    }
    log('sound: read whole for the player - ' + (size / 1048576).toFixed(1) + ' MB');
    // Reads it, piece by piece, while it is the one wanted.
    const whole = async (): Promise<void> => {
      const parts: BlobPart[] = [];
      for (let at = 0; at < size; at += WHOLE_PIECE) {
        parts.push(await file.pages.read(at, Math.min(WHOLE_PIECE, size - at)) as BlobPart);
        if (this.address !== url) {
          return;
        }
      }
      this.wholeUrl = URL.createObjectURL(new Blob(parts));
      this.give(this.wholeUrl);
      this.setRate(this.state.rate);
    };
    whole().catch((e) => {
      if (this.address === url) {
        log('sound: not read whole - ' + tidy(String(e && (e as Error).message || e)));
        this.onError('it could not be read');
      }
    });
  }

  /**
   * Has the element load an address.
   * @param address the file's, or a feed's.
   */
  private give(address: string): void {
    const audio = this.element();
    audio.src = address;
    audio.load();
  }

  /** Ends the feeding, when there is one. */
  private unfeed(): void {
    this.silentSince = 0;
    if (this.wholeUrl) {
      URL.revokeObjectURL(this.wholeUrl);
      this.wholeUrl = '';
    }
    if (this.feed) {
      this.feed.close();
      this.feed = null;
    }
  }

  /**
   * Whether this TV takes no file of a kind.
   * @param mime the kind.
   * @returns the answer.
   */
  private kindRefused(mime: string): boolean {
    return !this.heardFed[mime] && (this.refused[mime] || 0) >= REFUSED_MOST;
  }

  /**
   * The TV will not be fed: the file's address given to it, from the same
   * place. THAT FILE ALONE is not fed again in this run (zip 20; 1.0.18's log: one
   * .m4b refused, and every one after it had its whole index fetched) - with it the one
   * that was being given behind it. Its kind only after REFUSED_MOST, none ever heard.
   * @param why for the log.
   */
  private byAddress(why: string): void {
    const url = this.address;
    const audio = this.audio;
    if (!url || !audio || !this.feed) {
      return;
    }
    const plays = this.playWhenReady || !audio.paused || this.asked;
    const at = this.pendingSeek >= 0 ? this.pendingSeek : this.seenTime;
    const given = this.feed.givingUrl;
    const mime = this.feedMime;
    const doing = this.feed.doing;
    log('sound: this file is not to be fed - ' + why + ' (given ' + doing + '): played by its address from now on');
    for (const file of [this.files[url], this.files[given]]) {
      if (file) {
        file.refused = true;
      }
    }
    const behind = this.files[given];
    void (behind && behind.index || Promise.resolve(null)).then((index) => {
      if (index) {
        log('sound: what was refused - ' + index.what);
      }
    });
    this.refused[mime] = (this.refused[mime] || 0) + 1;
    if (this.kindRefused(mime)) {
      log('sound: ' + REFUSED_MOST + ' files refused, none ever heard - no ' + mime + ' is fed in this run');
    }
    this.load(url, at, this.state.rate, plays);
  }

  /** Pauses. */
  pause(): void {
    const audio = this.audio;
    this.playWhenReady = false;
    this.asked = false;
    if (audio && !audio.paused) {
      audio.pause();
    }
  }

  /**
   * The speed.
   * @param rate the speed.
   */
  setRate(rate: number): void {
    const changed = rate !== this.state.rate;
    this.set({...this.state, rate: rate});
    if (this.audio) {
      try {
        this.audio.playbackRate = rate;
        if (changed) {
          log('sound: speed ' + rate.toFixed(1) + ' (playbackRate reads ' + this.audio.playbackRate + ')');
        }
      } catch (e) {
        log('sound: rate - ' + tidy(String(e)));
      }
    }
  }

  /** Stops and takes the address away from the element. */
  async stop(): Promise<void> {
    const audio = this.audio;
    const had = this.address !== '';
    this.address = '';
    this.pendingSeek = -1;
    this.ready = false;
    this.playWhenReady = false;
    this.moving = false;
    this.watch(false);
    this.unfeed();
    this.set({...NONE, rate: this.state.rate});
    if (!audio || !had) {
      return;
    }
    try {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch (e) {
      log('sound: stop - ' + tidy(String(e)));
    }
  }
}
