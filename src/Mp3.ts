// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// AN .mp3 READ FRAME BY FRAME (zip 05): how long it is, where a time lies in
// it, and its sound cut into pieces of whole frames for the player's feed
// (Feed.ts) - so that a book's next file is given to the player behind the
// one that is heard, with no silence between them.
//
// An .mp3 has no index. A place in it is reckoned: by its bytes a second, or
// by the hundred marks its Xing header has when its rate changes on the way.
// From there on every frame says itself how long it is.

import {Pages, u32} from './Boxes';
import {FedSound} from './Feed';

/** A frame's head. */
interface Frame {
  /** kbit/s. */
  rate: number;
  /** Samples a second. */
  hertz: number;
  /** Its samples. */
  samples: number;
  /** Its bytes. */
  size: number;
  /** Bytes between its head and a Xing header in it. */
  side: number;
}

/** The rates of MPEG 1's layer III, kbit/s; of MPEG 2's and 2.5's. */
const RATES = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]];
/** MPEG 1's samples a second. */
const HERTZ = [44100, 48000, 32000, 0];
/** The largest frame, bytes. */
const FRAME_MOST = 1441;
/** This much is looked through for the first frame, bytes. */
const LOOK = 8192;

/**
 * The frame at a place.
 * @param b some bytes.
 * @param p the place.
 * @returns it (null = none there).
 */
function frameIn(b: Uint8Array, p: number): Frame | null {
  if (p + 4 > b.length || b[p] !== 255 || (b[p + 1] & 0xe0) !== 0xe0 || ((b[p + 1] >> 1) & 3) !== 1) {
    return null;
  }
  const version = (b[p + 1] >> 3) & 3;
  const first = version === 3;
  const hertz = HERTZ[(b[p + 2] >> 2) & 3] / (first ? 1 : version === 2 ? 2 : 4);
  const rate = RATES[first ? 0 : 1][b[p + 2] >> 4];
  const mono = b[p + 3] >> 6 === 3;
  return version === 1 || !hertz || !rate ? null : {
    rate: rate, hertz: hertz, samples: first ? 1152 : 576,
    size: Math.floor((first ? 144000 : 72000) * rate / hertz) + ((b[p + 2] >> 1) & 1),
    side: first ? (mono ? 17 : 32) : (mono ? 9 : 17)
  };
}

/**
 * The first frame from a place on: one that another follows, for two bytes alone are no proof.
 * @param b some bytes.
 * @param from the place.
 * @returns where it is (-1 = none).
 */
function firstIn(b: Uint8Array, from: number): number {
  for (let p = from; p + 4 <= b.length; p++) {
    const f = b[p] === 255 ? frameIn(b, p) : null;
    if (f && (p + f.size + 4 > b.length || frameIn(b, p + f.size))) {
      return p;
    }
  }
  return -1;
}

/** An .mp3's sound. */
export class Mp3Index implements FedSound {
  /** Its length, s (reckoned when no header of it says so). */
  duration = 0;
  /** What the pieces are, for the player. */
  mime = 'audio/mpeg';
  /** It has no index. */
  size = 0;
  /** ... so not at the end either. */
  atEnd = false;
  /** Nothing of it is early. */
  early = 0;
  /** The byte after its sound: its places are bytes. */
  frames = 0;
  /** Its times are counted by the player from where a piece is put: another file can go on behind it. */
  joins = true;
  /** What must be the same in a file that goes on behind it: samples a second, and how many channels. */
  alike = '';
  /** What the sound is, for the log. */
  what = '';
  /** Its first byte of sound. */
  private from = 0;
  /** Its bytes a second, on the whole. */
  private pace = 0;
  /** The hundred marks: how far through the bytes each hundredth of the time is, in 256ths ([] = an even rate). */
  private marks: number[] = [];

  /**
   * Over one file.
   * @param file its bytes, by pages.
   */
  private constructor(private file: Pages) {}

  /**
   * Looks at a file's beginning.
   * @param file the file.
   * @returns the sound, or why the player is to have the file itself.
   */
  static async open(file: Pages): Promise<{index: Mp3Index | null; why: string}> {
    const index = new Mp3Index(file);
    try {
      const why = await index.find();
      return {index: why ? null : index, why: why};
    } catch (e) {
      return {index: null, why: 'its index was not read - ' + String(e && (e as Error).message || e).substring(0, 120)};
    }
  }

  /**
   * Finds its first frame and what that says.
   * @returns '' or why this file is not for this.
   */
  private async find(): Promise<string> {
    const length = this.file.length;
    if (length < 512) {
      return 'an .mp3 with nothing in it';
    }
    let from = 0;
    const h = await this.file.bytes(0, 10);
    if (h[0] === 0x49 && h[1] === 0x44 && h[2] === 0x33) {
      // (its tag stepped over; 2.4's may have a footer)
      from = 10 + (((h[6] & 127) << 21) | ((h[7] & 127) << 14) | ((h[8] & 127) << 7) | (h[9] & 127)) +
        (h[3] === 4 && (h[5] & 16) ? 10 : 0);
    }
    if (from + 512 > length) {
      return 'an .mp3 with nothing behind its tag';
    }
    const b = await this.file.bytes(from, Math.min(LOOK, length - from));
    const p = firstIn(b, 0);
    const f = p < 0 ? null : frameIn(b, p);
    if (!f) {
      return 'no .mp3 sound where it should begin';
    }
    // (an old tag at the very end is no sound)
    const last = await this.file.bytes(length - 128, 3);
    this.frames = length - (last[0] === 0x54 && last[1] === 0x41 && last[2] === 0x47 ? 128 : 0);
    this.from = from + p;
    this.alike = f.hertz + ' Hz, ' + (b[p + 3] >> 6 === 3 ? 1 : 2);
    this.what = '.mp3, ' + this.alike + ' channel(s)';
    const x = p + 4 + f.side;
    const word = x + 120 <= b.length ? String.fromCharCode(b[x], b[x + 1], b[x + 2], b[x + 3]) : '';
    let count = 0;
    if (word === 'Xing' || word === 'Info') {
      const has = b[x + 7];
      count = has & 1 ? u32(b, x + 8) : 0;
      const marks = x + 8 + (has & 1 ? 4 : 0) + (has & 2 ? 4 : 0);
      if (word === 'Xing' && (has & 4) && marks + 100 <= b.length) {
        this.marks = Array.from(b.subarray(marks, marks + 100));
      }
      // (that frame is the header's, not sound)
      this.from += f.size;
    } else if (p + 54 <= b.length && String.fromCharCode(b[p + 36], b[p + 37], b[p + 38], b[p + 39]) === 'VBRI') {
      count = u32(b, p + 50);
      this.from += f.size;
    }
    this.duration = count ? count * f.samples / f.hertz : (this.frames - this.from) / (f.rate * 125);
    this.pace = (this.frames - this.from) / this.duration;
    return this.duration > 0 && isFinite(this.pace) && this.pace > 0 ? '' : 'an .mp3 of no length';
  }

  /**
   * What the player is told before the first piece: nothing, each frame says it.
   * @returns no bytes.
   */
  start(): Uint8Array {
    return new Uint8Array(0);
  }

  /**
   * Where a time lies.
   * @param seconds the time.
   * @returns the byte, or one a little before it.
   */
  frameAt(seconds: number): number {
    const all = this.frames - this.from;
    const share = Math.max(0, Math.min(1, seconds / this.duration));
    let through = share;
    if (this.marks.length === 100) {
      const n = Math.min(99, Math.floor(share * 100));
      const before = this.marks[n];
      const after = n < 99 ? this.marks[n + 1] : 256;
      through = (before + (after - before) * (share * 100 - n)) / 256;
    }
    return this.from + Math.floor(all * through);
  }

  /**
   * What time a place is, reckoned.
   * @param at the byte.
   * @returns the time, s.
   */
  secondsAt(at: number): number {
    return (at - this.from) / this.pace;
  }

  /**
   * Whole frames from a place on.
   * @param first the place: the first frame from there.
   * @param seconds about how much.
   * @returns the frames, and the place after them.
   */
  async piece(first: number, seconds: number): Promise<{bytes: Uint8Array; next: number}> {
    const none = new Uint8Array(0);
    const at = Math.max(this.from, first);
    const count = Math.min(this.frames - at, Math.ceil(this.pace * seconds) + 2 * FRAME_MOST);
    if (count < 4) {
      return {bytes: none, next: this.frames};
    }
    const b = await this.file.read(at, count);
    const end = at + count >= this.frames;
    const p = firstIn(b, 0);
    if (p < 0) {
      // (not sound: stepped over)
      return {bytes: none, next: end ? this.frames : at + count - 3};
    }
    let to = p;
    for (let f = frameIn(b, to); f && to + f.size <= b.length; f = frameIn(b, to)) {
      to += f.size;
    }
    // (what follows is a frame cut off by the end of this piece, or no sound: looked at anew by the next)
    if (to === p) {
      return {bytes: none, next: end ? this.frames : at + p + 1};
    }
    return {bytes: b.subarray(p, to), next: end && this.frames - (at + to) < FRAME_MOST ? this.frames : at + to};
  }
}
