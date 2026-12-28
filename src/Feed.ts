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
// - A TV THAT REFUSES any of it: `onRefused`, and Sound gives the element the
//   file's address, as before zip 03.

import {log, tidy} from './Log';
import {SoundIndex} from './Mp4';

/** The first piece after a start or a seek, s of sound (short: it is what the first sound waits for). */
const FIRST_S = 4;
/** Each piece after it, s. */
const PIECE_S = 20;
/** The player is given this much ahead of what is heard, s (the TV itself took 390 s: a server's going is ridden out). */
const AHEAD_S = 300;
/** What was heard longer ago than this is taken from the player, s. */
const BEHIND_S = 30;
/** Frames given before the one wanted: the decoder's run-up. */
const RUN_UP = 2;
/** A read that failed is asked again after this, ms. */
const RETRY_MS = 2000;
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
  /** Counts the seeks: a piece read for an earlier one is let go of. */
  private place = 0;
  /** The frame the next piece begins with (-1 = found from the wanted time). */
  private next = -1;
  /** The time wanted before the element is there itself, s. */
  private wanted: number;
  /** Whether a round is being done. */
  private busy = false;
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
   * @param index the sound's index.
   * @param audio the element.
   * @param at the time wanted first, s.
   * @param onRefused told once when the browser will not have it.
   */
  constructor(private index: SoundIndex, private audio: HTMLAudioElement, at: number,
      private onRefused: (why: string) => void) {
    this.wanted = at;
    this.address = URL.createObjectURL(this.source);
    this.source.addEventListener('sourceopen', () => this.open());
    audio.addEventListener('seeking', this.onSeek);
    audio.addEventListener('loadedmetadata', this.onKnown);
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
      const buffer = this.source.addSourceBuffer(this.index.mime);
      this.buffer = buffer;
      this.source.duration = this.index.duration;
      buffer.timestampOffset = -this.index.early;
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

  /** The time being read for after a seek, s (-1 = none): the same seek told twice is one. */
  private reading = -1;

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
          reject(new Error('the player did not take a piece'));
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
        await this.done((b) => b.appendBuffer(this.index.start() as BufferSource));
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
      this.next = Math.max(0, this.index.frameAt(time) - RUN_UP);
      this.reading = time;
    } else if (end >= 0 && this.next < this.index.frames && Math.abs(this.index.secondsAt(this.next) - end) > 1) {
      // (sent back to an earlier stretch the player still has: that one goes on)
      this.next = this.index.frameAt(end);
    }
    if (this.next >= this.index.frames) {
      if (!this.ended && this.source.readyState === 'open') {
        this.ended = true;
        this.source.endOfStream();
      }
      return false;
    }
    let piece: {bytes: Uint8Array; next: number};
    try {
      piece = await this.index.piece(this.next, fresh ? FIRST_S : PIECE_S);
    } catch (e) {
      if (!this.failing && !this.closed) {
        this.failing = true;
        log('sound: a piece of it not read - ' + tidy(String(e && (e as Error).message || e)) + '; asked again until it comes');
      }
      if (place === this.place) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      }
      return true;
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
      this.next = piece.next;
      this.reading = -1;
    }
    await this.forget(time - BEHIND_S);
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
