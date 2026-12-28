// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// A FILE READ A LITTLE AT A TIME (zip 04, taken out of Mp4.ts): the few KB
// wanted of a file of hundreds of MB, by pages that are kept for as long as
// the file is; and the boxes an MP4 is made of. For the sound's index
// (Mp4.ts) and for what an audiobook says of itself (AudioFile.ts), which
// read much the same pages.

/** Reads bytes of a file. */
export type ReadSound = (offset: number, length: number) => Promise<Uint8Array>;

/** A box of an MP4: its type, where its contents begin and where it ends. */
export interface Box {
  /** Four letters. */
  type: string;
  /** Its first byte (its header's). */
  start: number;
  /** Its contents' first byte. */
  at: number;
  /** The byte after it. */
  end: number;
}

/** The file is read in pieces of this many bytes. */
export const PAGE = 16384;
/** The most pages kept (1 MB). */
const PAGES_MOST = 64;

/**
 * A 32-bit number of some bytes.
 * @param b the bytes.
 * @param at where.
 * @returns it.
 */
export function u32(b: Uint8Array, at: number): number {
  return b[at] * 0x1000000 + ((b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]);
}

/**
 * Bytes put together.
 * @param parts them.
 * @returns one array.
 */
export function join(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** One file, by pages. */
export class Pages {
  /** Pieces of it kept, by their number. */
  private pages = new Map<number, Promise<Uint8Array>>();

  /**
   * Over one file.
   * @param read reads its bytes.
   * @param length its size.
   */
  constructor(readonly read: ReadSound, readonly length: number) {}

  /**
   * Bytes of it, by pages kept.
   * @param at the first.
   * @param count how many.
   * @returns them.
   */
  async bytes(at: number, count: number): Promise<Uint8Array> {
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
  async boxes(from: number, to: number, until = ''): Promise<Box[]> {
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
}
