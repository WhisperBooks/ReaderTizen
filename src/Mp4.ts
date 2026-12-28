// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// A LONG SOUND'S INDEX, READ WHERE IT IS WANTED (zip 03). An .m4a / .m4b has
// a table with the size of every 1/43 s of its sound: megabytes for a nine
// hour book, and a player fetches all of it before its first sound (11 - 16 s
// from a panel, on the owner's TV). The tables are flat: where a time lies is
// found from a few KB of them. This reads those, takes the sound's frames
// from the file and writes them as small MP4 pieces ("fragments") a page may
// give to the player itself (Feed.ts).
//
// Only plain AAC in one track is done; anything else says why, and the
// player gets the file's address as before. Every number is the file's word:
// checked before it is used.

/** Reads bytes of the sound's file. */
export type ReadSound = (offset: number, length: number) => Promise<Uint8Array>;

/** A box: its type, where its contents begin and where it ends. */
interface Box {
  /** Four letters. */
  type: string;
  /** Its first byte (its header's). */
  start: number;
  /** Its contents' first byte. */
  at: number;
  /** The byte after it. */
  end: number;
}

/** A table: where its entries begin, and how many there are. */
interface Table {
  /** The first entry's first byte. */
  at: number;
  /** How many. */
  count: number;
}

/** The tables are read in pieces of this many bytes. */
const PAGE = 16384;
/** The most pages kept (1 MB). */
const PAGES_MOST = 64;
/** The most bytes of a table that must be here whole (which chunk has how many frames; the durations). */
const WHOLE_MOST = 4194304;
/** A gap up to this between two chunks is read through rather than asked for apart. */
const GAP_MOST = 65536;
/** The most frames counted through from a chunk's start (a file with all of it in one chunk is not for this). */
const COUNT_MOST = 20000;

/**
 * A 32-bit number of some bytes.
 * @param b the bytes.
 * @param at where.
 * @returns it.
 */
function u32(b: Uint8Array, at: number): number {
  return b[at] * 0x1000000 + ((b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]);
}

/**
 * Bytes put together.
 * @param parts them.
 * @returns one array.
 */
function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/**
 * 32-bit numbers as bytes.
 * @param values them.
 * @returns the bytes.
 */
function words(...values: number[]): Uint8Array {
  const out = new Uint8Array(values.length * 4);
  values.forEach((v, i) => {
    out[i * 4] = (v >>> 24) & 255;
    out[i * 4 + 1] = (v >>> 16) & 255;
    out[i * 4 + 2] = (v >>> 8) & 255;
    out[i * 4 + 3] = v & 255;
  });
  return out;
}

/**
 * Letters as bytes.
 * @param s ASCII.
 * @returns the bytes.
 */
function letters(s: string): Uint8Array {
  return Uint8Array.from(s.split('').map((c) => c.charCodeAt(0)));
}

/**
 * A box written.
 * @param type its four letters.
 * @param parts its contents.
 * @returns its bytes.
 */
function box(type: string, ...parts: Uint8Array[]): Uint8Array {
  const inside = join(parts);
  return join([words(inside.length + 8), letters(type), inside]);
}

/** The index of one sound file, read as it is wanted. */
export class SoundIndex {
  /** The sound's length, s. */
  duration = 0;
  /** What the pieces are, for the player. */
  mime = '';
  /** The index's own size, bytes, and whether it lies at the file's end (for the log). */
  size = 0;
  /** Whether it lies after the sound. */
  atEnd = false;
  /** What the times of the pieces are too late by, s (the encoder's own first frames, not to be heard). */
  early = 0;
  /** How many frames there are. */
  frames = 0;
  /** The track's units a second. */
  private scale = 0;
  /** The frames' sizes (count entries; `same` when all are of one size). */
  private sizes: Table = {at: 0, count: 0};
  /** Every frame's size, when they are all the same (0 = the table). */
  private same = 0;
  /** The chunks' offsets in the file. */
  private chunks: Table = {at: 0, count: 0};
  /** Whether those are of 64 bits. */
  private wide = false;
  /** From which chunk (0 = the first) how many frames each has, and the frame that chunk begins with. */
  private runs: {chunk: number; each: number; frame: number}[] = [];
  /** From which frame how long each is, and when that one begins (units). */
  private lengths: {frame: number; each: number; time: number}[] = [];
  /** The description of the sound, as it lies in the file. */
  private described = new Uint8Array(0);
  /** Pieces of the tables kept, by their number. */
  private pages = new Map<number, Promise<Uint8Array>>();
  /** The pieces made so far (each is numbered). */
  private made = 0;

  /**
   * Over one file.
   * @param read reads its bytes.
   * @param length its size.
   */
  private constructor(private read: ReadSound, private length: number) {}

  /**
   * Opens a file's index: some small reads, whatever its size.
   * @param read reads the file's bytes.
   * @param length the file's size.
   * @param least an index smaller than this is not worth it, bytes.
   * @returns the index, or why the player is to have the file itself.
   */
  static async open(read: ReadSound, length: number, least: number): Promise<{index: SoundIndex | null; why: string}> {
    const index = new SoundIndex(read, length);
    try {
      const why = await index.find(least);
      return {index: why ? null : index, why: why};
    } catch (e) {
      return {index: null, why: 'its index was not read - ' + String(e && (e as Error).message || e).substring(0, 120)};
    }
  }

  /**
   * Bytes of the tables, by pages kept.
   * @param at the first.
   * @param count how many.
   * @returns them.
   */
  private async bytes(at: number, count: number): Promise<Uint8Array> {
    if (at < 0 || count < 0 || at + count > this.length) {
      throw new Error('it points outside the file');
    }
    const parts: Uint8Array[] = [];
    for (let page = Math.floor(at / PAGE); page * PAGE < at + count; page++) {
      let got = this.pages.get(page);
      if (!got) {
        const from = page * PAGE;
        got = this.read(from, Math.min(PAGE, this.length - from));
        this.pages.set(page, got);
        // (a read that failed is not kept: asked for again)
        got.catch(() => this.pages.delete(page));
        if (this.pages.size > PAGES_MOST) {
          this.pages.delete(this.pages.keys().next().value as number);
        }
      }
      const bytes = await got;
      const first = Math.max(0, at - page * PAGE);
      parts.push(bytes.subarray(first, Math.min(bytes.length, at + count - page * PAGE)));
    }
    const out = parts.length === 1 ? parts[0] : join(parts);
    if (out.length !== count) {
      throw new Error('a part of it did not come whole');
    }
    return out;
  }

  /**
   * The boxes inside a stretch of the file.
   * @param from its first byte.
   * @param to the byte after it.
   * @param until stop after one of this type ('' = all).
   * @returns them.
   */
  private async boxes(from: number, to: number, until = ''): Promise<Box[]> {
    const out: Box[] = [];
    let at = from;
    while (at + 8 <= to && out.length < 64) {
      const head = await this.bytes(at, Math.min(16, to - at));
      const type = String.fromCharCode(head[4], head[5], head[6], head[7]);
      let size = u32(head, 0);
      let header = 8;
      if (size === 1 && head.length === 16) {
        size = u32(head, 8) * 0x100000000 + u32(head, 12);
        header = 16;
      } else if (size === 0) {
        size = to - at;
      }
      if (size < header || at + size > to) {
        throw new Error('a box of a wrong size');
      }
      out.push({type: type, start: at, at: at + header, end: at + size});
      if (type === until) {
        break;
      }
      at += size;
    }
    return out;
  }

  /**
   * A table's bytes, whole.
   * @param of its box.
   * @param each an entry's size.
   * @returns the bytes of its entries, and their count.
   */
  private async whole(of: Box, each: number): Promise<{b: Uint8Array; count: number}> {
    const count = u32(await this.bytes(of.at, 8), 4);
    const size = count * each;
    if (size > WHOLE_MOST || of.at + 8 + size > of.end) {
      throw new Error('a table too large');
    }
    return {b: size > PAGE ? await this.read(of.at + 8, size) : await this.bytes(of.at + 8, size), count: count};
  }

  /**
   * Finds the tables.
   * @param least as open() takes it.
   * @returns '' or why this file is not for this.
   */
  private async find(least: number): Promise<string> {
    const moov = (await this.boxes(0, this.length, 'moov')).filter((b) => b.type === 'moov')[0];
    if (!moov) {
      return 'not an MP4 with an index';
    }
    this.size = moov.end - moov.start;
    this.atEnd = moov.start > this.length / 2;
    if (this.size < least) {
      return 'its index is small';
    }
    for (const trak of (await this.boxes(moov.at, moov.end)).filter((b) => b.type === 'trak')) {
      const parts = await this.boxes(trak.at, trak.end);
      const mdia = parts.filter((b) => b.type === 'mdia')[0];
      const inside = mdia ? await this.boxes(mdia.at, mdia.end) : [];
      const hdlr = inside.filter((b) => b.type === 'hdlr')[0];
      if (!hdlr || String.fromCharCode(...Array.from((await this.bytes(hdlr.at, 12)).subarray(8, 12))) !== 'soun') {
        continue;
      }
      return this.track(parts, inside);
    }
    return 'no sound track in it';
  }

  /**
   * Takes the sound track's tables.
   * @param parts the track's boxes.
   * @param inside its mdia's.
   * @returns '' or why not.
   */
  private async track(parts: Box[], inside: Box[]): Promise<string> {
    const mdhd = inside.filter((b) => b.type === 'mdhd')[0];
    const minf = inside.filter((b) => b.type === 'minf')[0];
    const stblBox = minf ? (await this.boxes(minf.at, minf.end)).filter((b) => b.type === 'stbl')[0] : undefined;
    if (!mdhd || !stblBox) {
      return 'its sound track is not whole';
    }
    const head = await this.bytes(mdhd.at, 24);
    this.scale = u32(head, head[0] === 1 ? 20 : 12);
    const tables: Record<string, Box> = {};
    for (const b of await this.boxes(stblBox.at, stblBox.end)) {
      tables[b.type] = b;
    }
    const offsets = tables.stco || tables.co64;
    if (!this.scale || !tables.stsd || !tables.stts || !tables.stsc || !tables.stsz || !offsets) {
      return 'its sound track is not whole';
    }
    if (tables.stsd.end - tables.stsd.at > PAGE) {
      return 'its sound is described at length';
    }
    this.described = (await this.bytes(tables.stsd.start, tables.stsd.end - tables.stsd.start)).slice(0);
    const kind = this.kindOf(this.described);
    if (!kind) {
      return 'its sound is not plain AAC';
    }
    this.mime = 'audio/mp4; codecs="' + kind + '"';

    const stsz = await this.bytes(tables.stsz.at, 12);
    this.same = u32(stsz, 4);
    this.frames = u32(stsz, 8);
    this.sizes = {at: tables.stsz.at + 12, count: this.frames};
    this.wide = !tables.stco;
    this.chunks = {at: offsets.at + 8, count: u32(await this.bytes(offsets.at, 8), 4)};
    if (!this.frames || !this.chunks.count || (!this.same && this.sizes.at + this.frames * 4 > tables.stsz.end) ||
        this.chunks.at + this.chunks.count * (this.wide ? 8 : 4) > offsets.end) {
      return 'its tables are not whole';
    }

    const stts = await this.whole(tables.stts, 8);
    let frame = 0;
    let time = 0;
    for (let i = 0; i < stts.count; i++) {
      const count = u32(stts.b, i * 8);
      const each = u32(stts.b, i * 8 + 4);
      if (count) {
        this.lengths.push({frame: frame, each: each, time: time});
      }
      frame += count;
      time += count * each;
    }
    if (frame < this.frames || !time) {
      return 'its times are not whole';
    }

    const stsc = await this.whole(tables.stsc, 12);
    frame = 0;
    for (let i = 0; i < stsc.count; i++) {
      const chunk = u32(stsc.b, i * 12) - 1;
      const each = u32(stsc.b, i * 12 + 4);
      const last = this.runs[this.runs.length - 1];
      if (last) {
        frame += (chunk - last.chunk) * last.each;
      }
      if (!each || chunk < 0 || (last ? chunk <= last.chunk : chunk !== 0)) {
        return 'its chunks are not in order';
      }
      this.runs.push({chunk: chunk, each: each, frame: frame});
    }
    if (!this.runs.length) {
      return 'its chunks are not whole';
    }

    // the edit list: the encoder's first frames, left out by a player (one plain entry, or none)
    const edts = parts.filter((b) => b.type === 'edts')[0];
    const elst = edts ? (await this.boxes(edts.at, edts.end)).filter((b) => b.type === 'elst')[0] : undefined;
    if (elst) {
      const b = await this.bytes(elst.at, Math.min(28, elst.end - elst.at));
      const from = b[0] === 1 ? u32(b, 16) * 0x100000000 + u32(b, 20) : u32(b, 12);
      if (u32(b, 4) !== 1 || from > this.scale) {
        return 'it is edited';
      }
      this.early = from / this.scale;
    }
    this.duration = time / this.scale - this.early;
    return '';
  }

  /**
   * What the sound is, as the player is asked for it.
   * @param stsd the description's box.
   * @returns "mp4a.40.2" and its like, '' when it is not AAC plainly described.
   */
  private kindOf(stsd: Uint8Array): string {
    // (the box's 16 bytes, then the one entry: its 8, 20 of a sound's, 8 of ... version 0 only)
    if (u32(stsd, 12) !== 1 || String.fromCharCode(stsd[20], stsd[21], stsd[22], stsd[23]) !== 'mp4a' ||
        stsd[32] !== 0 || stsd[33] !== 0) {
      return '';
    }
    let at = 16 + 36;
    while (at + 8 <= stsd.length && String.fromCharCode(stsd[at + 4], stsd[at + 5], stsd[at + 6], stsd[at + 7]) !== 'esds') {
      at += Math.max(8, u32(stsd, at));
    }
    at += 12;
    // Steps over a descriptor's tag and its length (1 - 4 bytes).
    const into = (tag: number): boolean => {
      if (stsd[at] !== tag) {
        return false;
      }
      at++;
      while (stsd[at] & 128) {
        at++;
      }
      at++;
      return true;
    };
    if (!into(3)) {
      return '';
    }
    const flags = stsd[at + 2];
    at += 3 + (flags & 128 ? 2 : 0) + (flags & 64 ? stsd[at + 3] + 1 : 0) + (flags & 32 ? 2 : 0);
    if (!into(4) || stsd[at] !== 0x40) {
      return '';
    }
    at += 13;
    if (!into(5)) {
      return '';
    }
    const type = stsd[at] >> 3;
    return type === 2 || type === 5 || type === 29 ? 'mp4a.40.' + type : '';
  }

  /**
   * What the player is given first: the sound described, no frame in it.
   * @returns the bytes.
   */
  start(): Uint8Array {
    const matrix = words(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
    const none = words(0, 0);
    return join([
      box('ftyp', letters('iso5'), words(512), letters('iso5iso6mp41')),
      box('moov',
        box('mvhd', words(0, 0, 0, this.scale, 0, 0x10000, 0x1000000, 0, 0), matrix, words(0, 0, 0, 0, 0, 0, 2)),
        box('trak',
          box('tkhd', words(7, 0, 0, 1, 0, 0, 0, 0, 0, 0x1000000), matrix, words(0, 0)),
          box('mdia',
            box('mdhd', words(0, 0, 0, this.scale, 0, 0x55c40000)),
            box('hdlr', words(0, 0), letters('soun'), words(0, 0, 0), new Uint8Array(1)),
            box('minf',
              box('smhd', words(0, 0)),
              box('dinf', box('dref', words(0, 1), box('url ', words(1)))),
              box('stbl', this.described, box('stts', none), box('stsc', none), box('stsz', words(0, 0, 0)),
                box('stco', none))))),
        box('mvex', box('trex', words(0, 1, 1, 0, 0, 0))))
    ]);
  }

  /**
   * The frame heard at a time.
   * @param seconds the time in the sound, as the player tells it.
   * @returns its number.
   */
  frameAt(seconds: number): number {
    const time = (Math.max(0, seconds) + this.early) * this.scale;
    let run = this.lengths[0];
    for (const l of this.lengths) {
      if (l.time <= time) {
        run = l;
      }
    }
    return Math.max(0, Math.min(this.frames - 1, run.frame + (run.each ? Math.floor((time - run.time) / run.each) : 0)));
  }

  /**
   * When a frame is heard, as the player tells it.
   * @param frame its number.
   * @returns the time, s.
   */
  secondsAt(frame: number): number {
    return this.timeOf(frame).time / this.scale - this.early;
  }

  /**
   * When a frame begins and how long it is.
   * @param frame its number.
   * @returns both, in the track's units.
   */
  private timeOf(frame: number): {time: number; each: number} {
    let run = this.lengths[0];
    for (const l of this.lengths) {
      if (l.frame <= frame) {
        run = l;
      }
    }
    return {time: run.time + (frame - run.frame) * run.each, each: run.each};
  }

  /**
   * The chunk a frame is in.
   * @param frame its number.
   * @returns the chunk, its first frame and how many it has.
   */
  private chunkOf(frame: number): {chunk: number; first: number; each: number} {
    let low = 0;
    let high = this.runs.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (this.runs[mid].frame <= frame) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    const run = this.runs[low];
    const n = Math.floor((frame - run.frame) / run.each);
    return {chunk: run.chunk + n, first: run.frame + n * run.each, each: run.each};
  }

  /**
   * The sizes of some frames.
   * @param first the first.
   * @param count how many.
   * @returns them.
   */
  private async sizesOf(first: number, count: number): Promise<number[]> {
    const out: number[] = [];
    const b = this.same ? null : await this.bytes(this.sizes.at + first * 4, count * 4);
    for (let i = 0; i < count; i++) {
      out.push(b ? u32(b, i * 4) : this.same);
    }
    return out;
  }

  /**
   * A piece of the sound for the player.
   * @param first its first frame.
   * @param seconds about how much of it.
   * @returns its bytes, and the frame the next one begins with.
   */
  async piece(first: number, seconds: number): Promise<{bytes: Uint8Array; next: number}> {
    const start = this.timeOf(first);
    const count = Math.max(1, Math.min(this.frames - first, Math.ceil(seconds * this.scale / (start.each || 1024)), 4000));
    // where each frame lies
    const spans: {at: number; end: number}[] = [];
    const sizes: number[] = [];
    let frame = first;
    while (frame < first + count) {
      const chunk = this.chunkOf(frame);
      if (chunk.chunk >= this.chunks.count || frame - chunk.first > COUNT_MOST) {
        throw new Error('a frame outside its chunks');
      }
      const upTo = Math.min(chunk.first + chunk.each, first + count);
      const width = this.wide ? 8 : 4;
      const o = await this.bytes(this.chunks.at + chunk.chunk * width, width);
      let at = this.wide ? u32(o, 0) * 0x100000000 + u32(o, 4) : u32(o, 0);
      const all = await this.sizesOf(chunk.first, upTo - chunk.first);
      for (let i = 0; i < all.length; i++) {
        if (chunk.first + i >= frame) {
          sizes.push(all[i]);
          spans.push({at: at, end: at + all[i]});
        }
        at += all[i];
      }
      frame = upTo;
    }
    // read in as few calls as the gaps allow, then the frames taken out in their order
    const data = new Uint8Array(sizes.reduce((n, s) => n + s, 0));
    let to = 0;
    for (let i = 0; i < spans.length;) {
      let j = i + 1;
      while (j < spans.length && spans[j].at >= spans[j - 1].end && spans[j].at - spans[j - 1].end <= GAP_MOST) {
        j++;
      }
      const from = spans[i].at;
      const length = spans[j - 1].end - from;
      if (from + length > this.length) {
        throw new Error('a frame outside the file');
      }
      const got = await this.read(from, length);
      if (got.length !== length) {
        throw new Error('the sound did not come whole');
      }
      for (; i < j; i++) {
        data.set(got.subarray(spans[i].at - from, spans[i].end - from), to);
        to += spans[i].end - spans[i].at;
      }
    }
    // (each frame's length too: the last ones may be shorter)
    const each: number[] = [];
    sizes.forEach((size, i) => each.push(this.timeOf(first + i).each, size));
    const head = (offset: number): Uint8Array => box('moof',
      box('mfhd', words(0, this.made)),
      box('traf',
        box('tfhd', words(0x020000, 1)),
        box('tfdt', words(0x1000000, Math.floor(start.time / 0x100000000), start.time % 0x100000000)),
        box('trun', words(0x000301, sizes.length, offset), words(...each))));
    this.made++;
    return {bytes: join([head(head(0).length + 8), box('mdat', data)]), next: first + count};
  }
}
