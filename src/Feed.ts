// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// A LONG SOUND GIVEN TO THE PLAYER PIECE BY PIECE (zip 03): the browser's
// MediaSource. The player is not given the file's address - it would fetch
// the file's whole index first -: the reader finds the wanted place itself
// (Mp4.ts), reads the sound by the book's own signed calls, and hands it over
// some minutes ahead of what is heard. The element, its clock, its seeks and
// its speed are as with an address, so nothing else knows of it (Sound.ts).
//
// - A SEEK outside what the player has: what was on its way is let go of and
//   the new place read first.
// - A READ THAT FAILS (the server away) is asked again every RETRY_MS; what
//   the player has goes on being heard, then stands still - the page's own
//   watch says the rest (Page.watchSound).
// - ONE FILE AFTER ANOTHER (zip 05): an .mp3's pieces (Mp3.ts) have no times
//   of their own, so when a file is given to its end the next one is asked for
//   (`follow`) and goes on behind it, minutes before it is heard: no silence
//   between a book's files. `heard` says which file a time of the element is in.
// - A TV THAT REFUSES any of it: `onRefused`, and Sound gives the element the
//   file's address, as before zip 03.

import {log, tidy} from './Log';

/** A sound that can be given piece by piece (Mp4.ts, Mp3.ts). Its places are its own: frames, or bytes. */
export interface FedSound {
  /** Its length, s. */
  duration: number;
  /** What the pieces are, for the player. */
  mime: string;
  /** What the sound is, for the log: its kind, its rate, its channels. */
  what: string;
  /** Its index's size, bytes (0 = it has none). */
  size: number;
  /** Whether that lies at the file's end. */
  atEnd: boolean;
  /** What its pieces' times are too late by, s. */
  early: number;
  /** The place after its last. */
  frames: number;
  /** Its pieces have no times of their own: another file may go on behind it. */
  joins: boolean;
  /** What must be the same in that file. */
  alike: string;
  /** What the player is given before the first piece. */
  start(): Uint8Array;
  /** The place of a time. */
  frameAt(seconds: number): number;
  /** The time of a place. */
  secondsAt(place: number): number;
  /** The sound from a place on, and the place after it. */
  piece(first: number, seconds: number): Promise<{bytes: Uint8Array; next: number}>;
}

/** A file with its sound. */
export interface FedFile {
  /** Its own address, which it is known by. */
  url: string;
  /** Its sound. */
  index: FedSound;
}

/** A file as it lies in what the element plays. */
interface Stretch extends FedFile {
  /** Where it begins there, s. */
  base: number;
}

/** Finds the file after one (null = none, or not one to go on with; fails when it cannot be read now). */
export type Follow = (file: FedFile) => Promise<FedFile | null>;

/** A sound with no address of its own begins its name with this (a part of a book on a USB stick): it can only be fed, or read whole. */
export const NO_ADDRESS = 'usb:';

/** The first piece after a start or a seek, s of sound (short: it is what the first sound waits for); each next is twice as long ... */
const FIRST_S = 4;
/** ... up to this, s: one of 20 s at once behind one of 4 s came too late over a weak link (1.0.6's log, a stop at 4 s). */
const PIECE_S = 20;
/** The player is given this much ahead of what is heard, s (the TV itself took 390 s: a server's going is ridden out). */
const AHEAD_S = 300;
/** What was heard longer ago than this is taken from the player, s. */
const BEHIND_S = 30;
/** Frames given before the one wanted: the decoder's run-up. */
const RUN_UP = 2;
/** A read that failed is asked again after this, ms. */
const RETRY_MS = 2000;
/**
 * A refusal is told this much later, ms: the element says WHY in an error of its own, just after the buffer's
 * (Sound's listener takes it from there), and it would be gone with the address.
 */
const WHY_MS = 300;
/** How often it looks whether more is wanted, ms. */
const LOOK_MS = 500;

/**
 * Whether the browser takes such pieces.
 * @param mime what they are (SoundIndex.mime).
 * @returns the answer.
 */
export function canFeed(mime: string): boolean {
  const Source = (window as unknown as {MediaSource?: typeof MediaSource}).MediaSource;
  return !!Source && typeof Source.isTypeSupported === 'function' && Source.isTypeSupported(mime);
}

/** One sound being given to the element. */
export class Feed {
  /** The address the element is given for it. */
  readonly address: string;
  /** The browser's source. */
  private source = new MediaSource();
  /** Its one buffer (null = not open yet). */
  private buffer: SourceBuffer | null = null;
  /** What the player was given last, for the log. */
  doing = 'nothing yet';
  /** Counts the seeks: a piece read for an earlier one is let go of. */
  private place = 0;
  /** The frame the next piece begins with (-1 = found from the wanted time). */
  private next = -1;
  /** The time wanted before the element is there itself, s. */
  private wanted: number;
  /** Whether a round is being done. */
  private busy = false;
  /** The files given, in order (one, unless others went on behind it). */
  private files: Stretch[];
  /** The one the next piece is of. */
  private giving: Stretch;
  /** How long the next piece is, s. */
  private step = FIRST_S;
  /** Whether the end was told. */
  private ended = false;
  /** No more is given. */
  private closed = false;
  /** How far ahead it gives, s: less once the player said that it is full. */
  private ahead = AHEAD_S;
  /** Whether the last read failed (said once). */
  private failing = false;
  /** Whether the sound was described to the player. */
  private described = false;
  /** Whether the first piece was said. */
  private said = false;
  /** When this began, ms. */
  private began = Date.now();
  /** The timer that looks. */
  private timer = 0;
  /** What hears of the element's seeks. */
  private onSeek = (): void => this.seeked();
  /** What hears that the element knows the sound: its own time counts from then on (Sound.seekNow has sent it, by then). */
  private onKnown = (): void => {
    window.setTimeout(() => {
      this.wanted = -1;
    }, 0);
  };

  /**
   * Begins (the element is given `address` by who made this).
   * @param file the file.
   * @param audio the element.
   * @param at the time wanted first, s.
   * @param follow finds the file to go on with behind one that joins.
   * @param onRefused told once when the browser will not have it.
   */
  constructor(file: FedFile, private audio: HTMLAudioElement, at: number, private follow: Follow,
      private onRefused: (why: string) => void) {
    this.giving = {url: file.url, index: file.index, base: 0};
    this.files = [this.giving];
    this.wanted = at;
    this.address = URL.createObjectURL(this.source);
    this.source.addEventListener('sourceopen', () => this.open());
    audio.addEventListener('seeking', this.onSeek);
    audio.addEventListener('loadedmetadata', this.onKnown);
  }

  /**
   * The file that is heard at a time of the element.
   * @param time the element's time, s.
   * @returns its address, where it begins in the element's time and how long it is, s.
   */
  heard(time: number): {url: string; base: number; duration: number} {
    let n = this.files.length - 1;
    // (a hair's breadth: an element sent to a file's beginning may say a little less)
    while (n > 0 && this.files[n].base > time + 0.02) {
      n--;
    }
    const next = this.files[n + 1];
    const it = this.files[n];
    return {url: it.url, base: it.base, duration: next ? next.base - it.base : it.index.duration};
  }

  /** The address of the file its last piece was of. */
  get givingUrl(): string {
    return this.giving.url;
  }

  /**
   * Where a file begins in the element's time.
   * @param url its address.
   * @returns it, s (-1 = that file is not in it).
   */
  baseOf(url: string): number {
    const it = this.files.filter((f) => f.url === url)[0];
    return it ? it.base : -1;
  }

  /**
   * A file is known by another address now. What feeds it asks by the reader's own calls: nothing else changes.
   * @param was its address.
   * @param now the new one.
   */
  rename(was: string, now: string): void {
    this.files.filter((f) => f.url === was).forEach((f) => {
      f.url = now;
    });
  }

  /** Ends it: nothing more is read or given. */
  close(): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    window.clearInterval(this.timer);
    this.audio.removeEventListener('seeking', this.onSeek);
    this.audio.removeEventListener('loadedmetadata', this.onKnown);
    URL.revokeObjectURL(this.address);
  }

  /**
   * The browser will not have it.
   * @param why for the log.
   */
  private refuse(why: string): void {
    if (!this.closed) {
      this.close();
      this.onRefused(why);
    }
  }

  /** The source is open: the sound described to the player, then the first piece. */
  private open(): void {
    if (this.closed || this.buffer) {
      return;
    }
    try {
      const buffer = this.source.addSourceBuffer(this.giving.index.mime);
      this.buffer = buffer;
      this.source.duration = this.giving.index.duration;
      buffer.timestampOffset = -this.giving.index.early;
    } catch (e) {
      this.refuse(tidy(String(e)));
      return;
    }
    this.timer = window.setInterval(() => void this.round(), LOOK_MS);
    // (the first piece is read while the player takes the description)
    void this.round();
  }

  /** The element was sent elsewhere. */
  private seeked(): void {
    const to = Number(this.audio.currentTime) || 0;
    this.wanted = -1;
    if (this.endOf(to) < 0 && Math.abs(to - this.reading) > 1) {
      this.place++;
      this.next = -1;
      void this.round();
    }
  }

  /** The time being read for after a seek, s (-10 = none, far from every time): the same seek told twice is one. */
  private reading = -10;

  /**
   * How far what the player has goes on from a time.
   * @param time the time, s.
   * @returns its end, s (-1 = the player has not that time).
   */
  private endOf(time: number): number {
    const has = this.buffer ? this.buffer.buffered : null;
    for (let i = 0; has && i < has.length; i++) {
      if (has.start(i) <= time + 0.1 && has.end(i) > time) {
        return has.end(i);
      }
    }
    return -1;
  }

  /**
   * Has the buffer do something, and waits until it is done.
   * @param what does it.
   * @returns when it is done; fails with the browser's reason.
   */
  private done(what: (buffer: SourceBuffer) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const buffer = this.buffer;
      if (!buffer) {
        reject(new Error('no buffer'));
        return;
      }
      // Ends the waiting.
      const over = (failed: boolean) => (): void => {
        buffer.removeEventListener('updateend', fine);
        buffer.removeEventListener('error', wrong);
        if (failed) {
          window.setTimeout(() => reject(new Error('the player did not take it')), WHY_MS);
        } else {
          resolve();
        }
      };
      const fine = over(false);
      const wrong = over(true);
      buffer.addEventListener('updateend', fine);
      buffer.addEventListener('error', wrong);
      try {
        what(buffer);
      } catch (e) {
        buffer.removeEventListener('updateend', fine);
        buffer.removeEventListener('error', wrong);
        reject(e);
      }
    });
  }

  /**
   * Gives the player pieces until it has enough (one round at a time: each
   * looks anew at what is wanted, so a seek is followed at once).
   */
  private async round(): Promise<void> {
    if (this.busy || this.closed) {
      return;
    }
    this.busy = true;
    try {
      if (!this.described) {
        this.described = true;
        const start = this.giving.index.start();
        if (start.length) {
          this.doing = 'the description, ' + start.length + ' bytes';
          await this.done((b) => b.appendBuffer(start as BufferSource));
        }
      }
      while (!this.closed && await this.one()) {
        // (the next)
      }
    } catch (e) {
      this.refuse(tidy(String(e && (e as Error).message || e)));
    }
    this.busy = false;
  }

  /**
   * One piece, when one is wanted.
   * @returns whether to look again at once.
   */
  private async one(): Promise<boolean> {
    const place = this.place;
    const time = this.wanted >= 0 ? this.wanted : Number(this.audio.currentTime) || 0;
    const end = this.endOf(time);
    if (end >= 0 && end - time >= this.ahead) {
      return false;
    }
    const fresh = this.next < 0;
    if (fresh) {
      const heard = this.heard(time);
      this.giving = this.files.filter((f) => f.url === heard.url)[0];
      this.next = Math.max(0, this.giving.index.frameAt(time - this.giving.base) - RUN_UP);
      this.reading = time;
      this.step = FIRST_S;
      if (this.giving.index.joins) {
        // (its pieces go where they are put: the player emptied, and told where; the files behind are found anew)
        this.files = this.files.slice(0, this.files.indexOf(this.giving) + 1);
        await this.putAt(time);
        if (place !== this.place) {
          return true;
        }
        this.reach(this.giving.base + this.giving.index.duration);
      }
    } else if (!this.giving.index.joins && end >= 0 && this.next < this.giving.index.frames &&
        Math.abs(this.giving.index.secondsAt(this.next) - end) > 1) {
      // (sent back to an earlier stretch the player still has: that one goes on)
      this.next = this.giving.index.frameAt(end);
    }
    if (this.next >= this.giving.index.frames && this.giving.index.joins && !this.ended) {
      let more: FedFile | null = null;
      try {
        more = await this.follow(this.giving);
      } catch (e) {
        return this.again(place, e);
      }
      if (this.closed || place !== this.place) {
        return !this.closed;
      }
      const has = this.buffer ? this.buffer.buffered : null;
      if (more && has && has.length) {
        this.giving = {url: more.url, index: more.index, base: has.end(has.length - 1)};
        this.files.push(this.giving);
        this.next = more.index.frameAt(0);
        this.reach(this.giving.base + more.index.duration);
        log('sound: the next file goes on behind this one, ' + (this.giving.base - time).toFixed(0) + ' s before it is heard');
      }
    }
    if (this.next >= this.giving.index.frames) {
      if (!this.ended && this.source.readyState === 'open') {
        this.ended = true;
        this.source.endOfStream();
      }
      return false;
    }
    let piece: {bytes: Uint8Array; next: number};
    try {
      piece = await this.giving.index.piece(this.next, this.step);
    } catch (e) {
      return this.again(place, e);
    }
    if (this.failing) {
      this.failing = false;
      log('sound: its pieces come again');
    }
    if (this.closed || place !== this.place) {
      return !this.closed;
    }
    // (a source whose end was told is open again by the next piece: a seek back)
    this.ended = false;
    if (!piece.bytes.length) {
      this.next = piece.next;
      return true;
    }
    this.doing = 'the piece from ' + this.giving.index.secondsAt(this.next).toFixed(2) + ' s, ' + piece.bytes.length + ' bytes';
    try {
      await this.done((b) => b.appendBuffer(piece.bytes as BufferSource));
    } catch (e) {
      if (e && (e as Error).name === 'QuotaExceededError') {
        return this.full(time);
      }
      throw e;
    }
    if (!this.said) {
      this.said = true;
      log(`sound: its first piece given to the player after ${Date.now() - this.began} ms`);
    }
    if (place === this.place) {
      this.step = Math.min(PIECE_S, this.step * 2);
      this.next = piece.next;
      this.reading = -10;
    }
    await this.forget(time - BEHIND_S);
    return true;
  }

  /**
   * Empties the player and has the next piece begin at a time (a sound that joins).
   * @param time the time, s.
   */
  private async putAt(time: number): Promise<void> {
    const b = this.buffer;
    if (b && b.buffered.length) {
      await this.done((o) => o.remove(0, Infinity));
    }
    if (b && this.source.readyState === 'open') {
      b.abort();
    }
    if (b) {
      b.timestampOffset = time;
    }
  }

  /**
   * Has the element know that there is sound as far as a time. IT TAKES NO
   * SEEK PAST ITS DURATION: with that only as long as what it had been given,
   * a step beyond ended there, and a panel that had not gone was said to have
   * (the owner, 1.0.6: Right held in a long chapter).
   * @param end the time, s.
   */
  private reach(end: number): void {
    const b = this.buffer;
    if (b && !b.updating && this.source.readyState === 'open' && !(this.source.duration >= end)) {
      this.source.duration = end;
    }
  }

  /**
   * A read failed: said once, and waited a little.
   * @param place the seek it was for.
   * @param e the failure.
   * @returns to look again.
   */
  private async again(place: number, e: unknown): Promise<boolean> {
    if (!this.failing && !this.closed) {
      this.failing = true;
      log('sound: a piece of it not read - ' + tidy(String(e && (e as Error).message || e)) + '; asked again until it comes');
    }
    if (place === this.place) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
    return true;
  }

  /**
   * The player is full: what was heard taken away, and less kept ahead.
   * @param time where it is heard, s.
   * @returns whether to look again at once.
   */
  private async full(time: number): Promise<boolean> {
    const has = Math.max(0, this.endOf(time) - time);
    this.ahead = Math.max(PIECE_S, Math.min(this.ahead, has) - PIECE_S);
    log(`sound: the player is full with ${has.toFixed(0)} s ahead - ${this.ahead.toFixed(0)} s kept from now on`);
    await this.forget(time - 2);
    // (what lies after it from before a seek is of no use either)
    const b = this.buffer;
    if (b && b.buffered.length > 1) {
      await this.done((o) => o.remove(Math.max(this.endOf(time), time) + 1, Infinity));
    }
    return false;
  }

  /**
   * Takes from the player what lies before a time.
   * @param time the time, s.
   */
  private async forget(time: number): Promise<void> {
    const b = this.buffer;
    // (by the ten seconds: not at every piece)
    if (!b || !b.buffered.length || b.buffered.start(0) > time - 10 || time <= 0) {
      return;
    }
    await this.done((o) => o.remove(0, time));
  }
}
