// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// WHAT AN AUDIOBOOK SAYS OF ITSELF (zip 04; Epubunum's notes/ui-audio-only.md
// 6, its uAudioBook.pas): the name, who wrote it, who reads it, the picture,
// the chapters and the length, out of an .m4b's or .m4a's "moov" or an
// .mp3's ID3 tag - by some small reads, the picture itself left where it is.
//
// - THE NAME: the album, else the title, else the file's name; "(Unabridged)"
//   and its like left out. THE AUTHOR: the album's artist, else the artist.
//   READ BY: the narrator's tag, else the composer when not the author.
// - THE CHAPTERS of an .m4b: Nero's list or the chapter track, whichever has
//   more. As many in both: the list, which is one read - the track's names
//   lie all over the file, one read each. They come after the sound then
//   (readName), "Chapter 3" until each is here. Of an .mp3: its CHAP frames,
//   else OverDrive's markers.
// - THE LENGTH of an .mp3: its Xing, Info or VBRI header's frames, else its
//   bytes at the first frame's rate - the player corrects it.
// - A book of many .mp3 files: Folders.ts; each file is read by itself here.
//
// Every number is the file's word: checked before it is used.

import {Box, Pages, u32} from './Boxes';

/** A chapter. */
export interface AudioChapter {
  /** Its name ('' = none, or not read yet). */
  title: string;
  /** Where it begins, s from the book's start. */
  start: number;
}

/** What a file says of itself. */
export interface AudioFacts {
  /** The book's name. */
  title: string;
  /** This file's own title ('' = none): a chapter's, in a book of many files. */
  own: string;
  /** Who wrote it ('' = not said). */
  author: string;
  /** Who reads it ('' = not said). */
  narrator: string;
  /** Its genre ('' = not said). */
  genre: string;
  /** Its year (0 = not said). */
  year: number;
  /** Its length, s (0 = not known: the player says it). */
  duration: number;
  /** Where its picture lies in the file (null = it has none that can be read there). */
  cover: {offset: number; length: number} | null;
  /** Its chapters, in order, the first from 0 ([] = none). */
  chapters: AudioChapter[];
  /** Where the chapters are from, for the log. */
  from: string;
  /** The names still to be read: each one's chapter and where it lies. */
  names: {chapter: AudioChapter; offset: number; length: number}[];
}

/** The tags, as they are written. */
interface Tags {
  /** The title. */
  title: string;
  /** The album. */
  album: string;
  /** The artist. */
  artist: string;
  /** The album's artist. */
  albumArtist: string;
  /** The composer. */
  composer: string;
  /** The narrator. */
  narrator: string;
}

/** The most chapters taken. */
const CHAPTERS_MOST = 2000;
/** The most bytes of a text tag. */
const TEXT_MOST = 65536;
/** The most characters of a name kept. */
const NAME_MOST = 250;
/** The most bytes of an ID3 tag looked through. */
const TAG_MOST = 64 * 1048576;
/** A whole tag that must be read at once (each FF in it written as FF 00) may be this large, bytes. */
const WHOLE_MOST = 1048576;
/** Words about the recording, not the book's name. */
const EXTRAS = ['(unabridged)', '[unabridged]', '(abridged)', '[abridged]', '- unabridged', ': unabridged'];

/**
 * A text made fit to show: one line, its ends bare, cut.
 * @param text the text.
 * @returns it.
 */
function clean(text: string): string {
  return text.replace(/[\x00-\x1f\x7f]+/g, ' ').replace(/ {2,}/g, ' ').trim().substring(0, NAME_MOST);
}

/**
 * Bytes as text.
 * @param b the bytes.
 * @param kind the characters' code, as TextDecoder names it.
 * @returns the text.
 */
function decode(b: Uint8Array, kind: string): string {
  return new TextDecoder(kind).decode(b);
}

/**
 * Text of an MP4: UTF-16 when it says so by its first two bytes, UTF-8, else the old Western one.
 * @param b the bytes.
 * @returns the text.
 */
function textOf(b: Uint8Array): string {
  if (b.length >= 2 && ((b[0] === 0xfe && b[1] === 0xff) || (b[0] === 0xff && b[1] === 0xfe))) {
    return decode(b.subarray(2), b[0] === 0xfe ? 'utf-16be' : 'utf-16le');
  }
  try {
    return new TextDecoder('utf-8', {fatal: true}).decode(b);
  } catch (e) {
    return decode(b, 'windows-1252');
  }
}

/**
 * A book's name without "(Unabridged)" and its like.
 * @param title the name.
 * @returns it.
 */
function bookTitle(title: string): string {
  let out = title;
  for (const extra of EXTRAS) {
    const at = out.toLowerCase().indexOf(extra);
    if (at > 0) {
      out = (out.substring(0, at) + out.substring(at + extra.length)).trim();
    }
  }
  return out;
}

/**
 * The first year in a text.
 * @param text the text.
 * @returns it (0 = none).
 */
function yearIn(text: string): number {
  const m = /\d{4}/.exec(text);
  return m ? Number(m[0]) : 0;
}

/**
 * The one box of a type.
 * @param boxes some boxes.
 * @param type the type.
 * @returns it, or undefined.
 */
function one(boxes: Box[], type: string): Box | undefined {
  return boxes.filter((b) => b.type === type)[0];
}

/**
 * Reads what a file says of itself.
 * @param file the file.
 * @param name its name.
 * @param shown the name shown when it has none inside.
 * @param chapters whether its chapters are wanted (the library does without).
 * @param kind 'one': a book by itself; 'many': one of a book's many files; 'part': one of a folder's, known by its own title.
 * @returns the facts; an error with "not whole" in it when the file ends before what it says it holds.
 */
export async function readFacts(file: Pages, name: string, shown: string, chapters: boolean,
    kind: 'one' | 'many' | 'part'): Promise<AudioFacts> {
  const facts: AudioFacts = {
    title: '', own: '', author: '', narrator: '', genre: '', year: 0, duration: 0, cover: null, chapters: [], from: '', names: []
  };
  const tags: Tags = {title: '', album: '', artist: '', albumArtist: '', composer: '', narrator: ''};
  if (/\.mp3$/i.test(name)) {
    const sound = await readId3(file, facts, tags);
    if (chapters) {
      facts.duration = await mp3Length(file, sound);
    }
  } else {
    await readMp4(file, facts, tags, chapters);
  }
  facts.own = tags.title;
  facts.title = (kind === 'part' ? tags.title : bookTitle(tags.album) || (kind === 'one' ? bookTitle(tags.title) : '')) ||
    shown;
  facts.author = !tags.albumArtist || /^various( artists)?$/i.test(tags.albumArtist) ? tags.artist : tags.albumArtist;
  facts.narrator = tags.narrator ||
    (tags.composer && tags.composer.toLowerCase() !== facts.author.toLowerCase() ? tags.composer : '');
  // in order, none past the end, the first from the start
  facts.chapters = facts.chapters.filter((c) => !facts.duration || c.start < facts.duration)
    .sort((a, b) => a.start - b.start);
  if (facts.chapters.length) {
    facts.chapters[0].start = 0;
  }
  return facts;
}

/**
 * An .m4b's or .m4a's facts.
 * @param file the file.
 * @param facts they go here.
 * @param tags and its tags here.
 * @param chapters whether the chapters are wanted.
 */
async function readMp4(file: Pages, facts: AudioFacts, tags: Tags, chapters: boolean): Promise<void> {
  let top: Box[];
  try {
    top = await file.boxes(0, file.length, 'moov');
  } catch (e) {
    if (e instanceof Error && e.message === 'a box of a wrong size') {
      throw new Error('not whole, or not an MP4 file');
    }
    throw e;
  }
  const moov = one(top, 'moov');
  if (!moov) {
    throw new Error('not whole, or not an MP4 file (it has no "moov")');
  }
  const inside = await file.boxes(moov.at, moov.end);
  const mvhd = one(inside, 'mvhd');
  if (mvhd && mvhd.end - mvhd.at >= 32) {
    const b = await file.bytes(mvhd.at, 32);
    const scale = u32(b, b[0] === 1 ? 20 : 12);
    const length = b[0] === 1 ? u32(b, 24) * 0x100000000 + u32(b, 28) : u32(b, 16);
    facts.duration = scale ? length / scale : 0;
  }
  const udta = one(inside, 'udta');
  const said = udta ? await file.boxes(udta.at, udta.end) : [];
  const meta = one(said, 'meta');
  if (meta && meta.end - meta.at > 16) {
    // (a "full" box: four bytes first - but not in QuickTime's own)
    const b = await file.bytes(meta.at, 8);
    const plain = String.fromCharCode(b[4], b[5], b[6], b[7]) === 'hdlr';
    const ilst = one(await file.boxes(meta.at + (plain ? 0 : 4), meta.end), 'ilst');
    if (ilst) {
      await readTags(file, ilst, facts, tags);
    }
  }
  if (!chapters) {
    return;
  }
  const chpl = one(said, 'chpl');
  const listed = chpl ? listedChapters(await file.bytes(chpl.at, Math.min(chpl.end - chpl.at, TEXT_MOST * 2))) : [];
  facts.chapters = listed;
  facts.from = listed.length ? 'its list' : '';
  await trackChapters(file, inside, facts);
}

/**
 * An .m4b's tags.
 * @param file the file.
 * @param ilst their box.
 * @param facts the genre, the year and the picture go here.
 * @param tags the names here.
 */
async function readTags(file: Pages, ilst: Box, facts: AudioFacts, tags: Tags): Promise<void> {
  for (const tag of await file.boxes(ilst.at, ilst.end)) {
    // (the (c) sign that begins most is byte A9)
    const type = tag.type.charCodeAt(0) === 0xa9 ? '@' + tag.type.substring(1) : tag.type;
    const wanted = ['@nam', '@alb', '@ART', 'aART', '@wrt', '@nrt', '@gen', '@day', 'covr'].indexOf(type) >= 0;
    const data = wanted ? one(await file.boxes(tag.at, tag.end, 'data'), 'data') : undefined;
    if (!data || data.end - data.at <= 8) {
      continue;
    }
    if (type === 'covr') {
      facts.cover = facts.cover || {offset: data.at + 8, length: data.end - data.at - 8};
      continue;
    }
    if (data.end - data.at > TEXT_MOST) {
      continue;
    }
    const text = clean(textOf(await file.bytes(data.at + 8, data.end - data.at - 8)));
    switch (type) {
      case '@nam': tags.title = text; break;
      case '@alb': tags.album = text; break;
      case '@ART': tags.artist = text; break;
      case 'aART': tags.albumArtist = text; break;
      case '@wrt': tags.composer = text; break;
      case '@nrt': tags.narrator = text; break;
      case '@gen': facts.genre = text; break;
      default: facts.year = yearIn(text);
    }
  }
}

/**
 * Nero's list of chapters.
 * @param b its box's contents.
 * @returns the chapters.
 */
function listedChapters(b: Uint8Array): AudioChapter[] {
  const out: AudioChapter[] = [];
  // (version and flags; another version has four bytes more before the count)
  let at = b[0] ? 8 : 4;
  const count = at < b.length ? b[at] : 0;
  at++;
  while (out.length < count && at + 9 <= b.length) {
    const length = b[at + 8];
    out.push({
      start: (u32(b, at) * 0x100000000 + u32(b, at + 4)) / 10000000,
      title: clean(textOf(b.subarray(at + 9, at + 9 + length)))
    });
    at += 9 + length;
  }
  return out;
}

/**
 * The chapter track's chapters, when it has more than are known: their
 * starts now, where their names lie kept for readName.
 * @param file the file.
 * @param inside the moov's boxes.
 * @param facts they go here.
 */
async function trackChapters(file: Pages, inside: Box[], facts: AudioFacts): Promise<void> {
  const traks: {id: number; parts: Box[]}[] = [];
  const wanted: number[] = [];
  for (const trak of inside.filter((b) => b.type === 'trak')) {
    const parts = await file.boxes(trak.at, trak.end);
    const tkhd = one(parts, 'tkhd');
    if (!tkhd || tkhd.end - tkhd.at < 24) {
      continue;
    }
    const b = await file.bytes(tkhd.at, 24);
    traks.push({id: u32(b, b[0] === 1 ? 20 : 12), parts: parts});
    const tref = one(parts, 'tref');
    const chap = tref ? one(await file.boxes(tref.at, tref.end), 'chap') : undefined;
    if (chap && chap.end - chap.at <= 256) {
      const ids = await file.bytes(chap.at, chap.end - chap.at);
      for (let i = 0; i + 4 <= ids.length; i += 4) {
        wanted.push(u32(ids, i));
      }
    }
  }
  for (const trak of traks.filter((t) => wanted.indexOf(t.id) >= 0)) {
    const mdia = one(trak.parts, 'mdia');
    const media = mdia ? await file.boxes(mdia.at, mdia.end) : [];
    const hdlr = one(media, 'hdlr');
    const mdhd = one(media, 'mdhd');
    const minf = one(media, 'minf');
    if (!hdlr || !mdhd || !minf) {
      continue;
    }
    // (a track of the chapters' pictures has no names)
    const h = await file.bytes(hdlr.at, 12);
    const kind = String.fromCharCode(h[8], h[9], h[10], h[11]);
    const stbl = one(await file.boxes(minf.at, minf.end), 'stbl');
    if ((kind !== 'text' && kind !== 'sbtl') || !stbl) {
      continue;
    }
    const m = await file.bytes(mdhd.at, 24);
    const scale = u32(m, m[0] === 1 ? 20 : 12);
    const tables: Record<string, Uint8Array> = {};
    for (const t of await file.boxes(stbl.at, stbl.end)) {
      if (['stts', 'stsc', 'stsz', 'stco', 'co64'].indexOf(t.type) >= 0 && t.end - t.at <= CHAPTERS_MOST * 16) {
        tables[t.type] = await file.bytes(t.at, t.end - t.at);
      }
    }
    const samples = samplesOf(tables);
    if (!scale || samples.length <= facts.chapters.length) {
      continue;
    }
    facts.from = 'its chapter track';
    facts.names = [];
    facts.chapters = samples.map((s) => {
      const chapter = {title: '', start: s.time / scale};
      if (s.length > 2 && s.length <= TEXT_MOST && s.offset + s.length <= file.length) {
        facts.names.push({chapter: chapter, offset: s.offset, length: s.length});
      }
      return chapter;
    });
  }
}

/**
 * A small track's samples.
 * @param t its tables, by their types.
 * @returns each one's time (units), place and length.
 */
function samplesOf(t: Record<string, Uint8Array>): {time: number; offset: number; length: number}[] {
  const chunks = t.stco || t.co64;
  if (!t.stts || !t.stsc || !t.stsz || !chunks || t.stsz.length < 12 || t.stsc.length < 20 || t.stts.length < 16) {
    return [];
  }
  // An entry's number, 0 past the table's end.
  const get = (b: Uint8Array, at: number): number => at + 4 <= b.length ? u32(b, at) : 0;
  const width = t.stco ? 4 : 8;
  const count = Math.min(u32(t.stsz, 8), CHAPTERS_MOST);
  const same = u32(t.stsz, 4);
  const out: {time: number; offset: number; length: number}[] = [];
  let run = 0;
  let time = 0;
  let lasting = 0;
  let left = get(t.stts, 8);
  for (let chunk = 0; chunk < Math.min(u32(chunks, 4), CHAPTERS_MOST) && out.length < count; chunk++) {
    while (8 + (run + 2) * 12 <= t.stsc.length && get(t.stsc, 8 + (run + 1) * 12) <= chunk + 1) {
      run++;
    }
    const at = 8 + chunk * width;
    let offset = width === 4 ? get(chunks, at) : get(chunks, at) * 0x100000000 + get(chunks, at + 4);
    for (let i = 0; i < get(t.stsc, 8 + run * 12 + 4) && out.length < count; i++) {
      const length = same || get(t.stsz, 12 + out.length * 4);
      out.push({time: time, offset: offset, length: length});
      while (!left && 8 + (lasting + 2) * 8 <= t.stts.length) {
        lasting++;
        left = get(t.stts, 8 + lasting * 8);
      }
      left = Math.max(0, left - 1);
      time += get(t.stts, 8 + lasting * 8 + 4);
      offset += length;
    }
  }
  return out;
}

/**
 * Reads one of the chapters' names that lie in the sound (facts.names):
 * its chapter has it then, and it is no longer to be read.
 * @param file the file.
 * @param facts the facts.
 * @param n which.
 */
export async function readName(file: Pages, facts: AudioFacts, n: AudioFacts['names'][0]): Promise<void> {
  // (read by itself, not by pages: the sound around it is not wanted)
  const b = await file.read(n.offset, n.length);
  const length = Math.min(b.length - 2, b[0] * 256 + b[1]);
  n.chapter.title = clean(textOf(b.subarray(2, 2 + Math.max(0, length))));
  facts.names = facts.names.filter((other) => other !== n);
}

/**
 * A length as ID3 writes it: seven bits of each byte.
 * @param b the bytes.
 * @param at where.
 * @returns it.
 */
function seven(b: Uint8Array, at: number): number {
  return ((b[at] & 127) << 21) | ((b[at + 1] & 127) << 14) | ((b[at + 2] & 127) << 7) | (b[at + 3] & 127);
}

/**
 * A text frame's text: its first byte is its characters' code.
 * @param b the frame.
 * @returns the text (its parts apart by zeros).
 */
function frameText(b: Uint8Array): string {
  const rest = b.subarray(1);
  return b[0] === 1 ? textOf(rest) : decode(rest, b[0] === 2 ? 'utf-16be' : b[0] === 3 ? 'utf-8' : 'windows-1252');
}

/**
 * An .mp3's facts: its ID3 tag's, version 2.2 to 2.4 (none: nothing is said, the file's name is shown).
 * @param file the file.
 * @param facts they go here.
 * @param tags and its tags here.
 * @returns where its sound begins.
 */
async function readId3(file: Pages, facts: AudioFacts, tags: Tags): Promise<number> {
  const h = file.length > 20 ? await file.bytes(0, 10) : new Uint8Array(10);
  const version = h[3];
  const end = 10 + seven(h, 6);
  if (h[0] !== 0x49 || h[1] !== 0x44 || h[2] !== 0x33 || end > file.length) {
    return 0;
  }
  if (version < 2 || version > 4 || end > TAG_MOST) {
    return end;
  }
  // (2.4 may have a footer: ten bytes more)
  const sound = end + (version === 4 && (h[5] & 16) ? 10 : 0);
  let from = file;
  let at = 10;
  let to = end;
  const packed = !!(h[5] & 128) && version < 4;
  if (packed) {
    // each FF of the whole tag is written FF 00: put right first (the picture then lies nowhere in the file)
    if (end > WHOLE_MOST) {
      return sound;
    }
    const b = await file.read(10, end - 10);
    const out = new Uint8Array(b.length);
    let n = 0;
    for (let i = 0; i < b.length; i++) {
      out[n++] = b[i];
      if (b[i] === 255 && b[i + 1] === 0) {
        i++;
      }
    }
    from = new Pages((offset, length) => Promise.resolve(out.subarray(offset, offset + length)), n);
    at = 0;
    to = n;
  }
  if (version > 2 && (h[5] & 64) && at + 4 <= to) {
    const b = await from.bytes(at, 4);
    at += version === 4 ? seven(b, 0) : u32(b, 0) + 4;
  }
  await readFrames(from, at, to, version, facts, tags, !packed);
  return sound;
}

/** The rates of MPEG 1's layer III, kbit/s; of MPEG 2's and 2.5's. */
const RATES = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
  [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]];
/** MPEG 1's samples a second. */
const HERTZ = [44100, 48000, 32000, 0];

/**
 * An .mp3's length.
 * @param file the file.
 * @param from where its sound begins.
 * @returns the length, s (0 = no sound found there).
 */
async function mp3Length(file: Pages, from: number): Promise<number> {
  const b = await file.bytes(from, Math.min(8192, file.length - from));
  // A frame's head: its rate, samples and size - null when there is none.
  const frame = (p: number): {rate: number; hertz: number; samples: number; size: number; side: number} | null => {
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
      size: Math.floor((first ? 144000 : 72000) * rate / hertz) + ((b[p + 2] >> 1) & 1), side: first ? (mono ? 17 : 32) : (mono ? 9 : 17)
    };
  };
  for (let p = 0; p + 4 <= b.length; p++) {
    const f = frame(p);
    // (another one after it: two bytes alone are no proof)
    if (!f || (p + f.size + 4 <= b.length && !frame(p + f.size))) {
      continue;
    }
    const x = p + 4 + f.side;
    const word = x + 12 <= b.length ? String.fromCharCode(b[x], b[x + 1], b[x + 2], b[x + 3]) : '';
    let frames = (word === 'Xing' || word === 'Info') && (b[x + 7] & 1) ? u32(b, x + 8) : 0;
    if (!frames && p + 54 <= b.length && String.fromCharCode(b[p + 36], b[p + 37], b[p + 38], b[p + 39]) === 'VBRI') {
      frames = u32(b, p + 50);
    }
    return frames ? frames * f.samples / f.hertz : (file.length - from - p) / (f.rate * 125);
  }
  return 0;
}

/**
 * The frames of an ID3 tag.
 * @param file the file.
 * @param from the first frame's first byte.
 * @param to the byte after the last.
 * @param version the tag's version, 2 - 4.
 * @param facts the genre, year, picture and chapters go here.
 * @param tags the names here.
 * @param pictures whether a picture found lies in the file as it is.
 */
async function readFrames(file: Pages, from: number, to: number, version: number, facts: AudioFacts, tags: Tags,
    pictures: boolean): Promise<void> {
  const head = version === 2 ? 6 : 10;
  const marks: AudioChapter[] = [];
  let front = false;
  let at = from;
  while (at + head <= to) {
    const h = await file.bytes(at, head);
    const id = String.fromCharCode(...Array.from(h.subarray(0, version === 2 ? 3 : 4)));
    if (!/^[A-Z0-9]+$/.test(id)) {
      break;
    }
    let size = version === 2 ? h[3] * 65536 + h[4] * 256 + h[5] : version === 3 ? u32(h, 4) : seven(h, 4);
    if (version === 4 && u32(h, 4) > 127 && at + head + size + 4 <= to) {
      // (some programs write 2.4's lengths as 2.3's: told by what follows)
      const next = await file.bytes(at + head + size, 1);
      if (next[0] !== 0 && (next[0] < 65 || next[0] > 90)) {
        size = u32(h, 4);
      }
    }
    if (size <= 0 || at + head + size > to) {
      break;
    }
    // (2.4: packed or locked - passed over; its own length first - stepped over)
    const flags = version === 4 ? h[9] : 0;
    const skip = flags & 1 ? 4 : 0;
    const body = at + head + skip;
    const length = size - skip;
    at += head + size;
    if ((flags & 12) || length < 2) {
      continue;
    }
    if (id === 'APIC' || id === 'PIC') {
      const b = await file.bytes(body, Math.min(length, 1024));
      let p = 1;
      if (id === 'PIC') {
        p += 3;
      } else {
        while (p < b.length && b[p]) {
          p++;
        }
        p++;
      }
      const kind = b[p++];
      // its description, ended by one zero, or two of a wide text
      const wide = b[0] === 1 || b[0] === 2;
      while (p < b.length && (b[p] || (wide && b[p + 1]))) {
        p += wide ? 2 : 1;
      }
      p += wide ? 2 : 1;
      if (pictures && !(flags & 2) && p < b.length && p < length && (!facts.cover || (kind === 3 && !front))) {
        facts.cover = {offset: body + p, length: length - p};
        front = kind === 3;
      }
    } else if (id === 'CHAP' && marks.length < CHAPTERS_MOST) {
      // its id and a zero, start and end in ms, two byte offsets, its own frames
      const b = await file.bytes(body, Math.min(length, 512));
      let p = 0;
      while (p < b.length && b[p]) {
        p++;
      }
      p++;
      if (p + 16 <= b.length) {
        const own: Tags = {title: '', album: '', artist: '', albumArtist: '', composer: '', narrator: ''};
        await readFrames(file, body + p + 16, body + length, version, {...facts}, own, false);
        marks.push({title: own.title, start: u32(b, p) / 1000});
      }
    } else if (id.charAt(0) === 'T' && length <= TEXT_MOST) {
      const text = frameText(await file.bytes(body, length));
      if (id === 'TXXX' || id === 'TXX') {
        const zero = text.indexOf('\0');
        const what = text.substring(0, zero).trim().toLowerCase();
        const value = text.substring(zero + 1).replace(/^\ufeff/, '');
        if (what === 'narrator' || what === 'narratedby' || what === 'narrated by') {
          tags.narrator = clean(value);
        } else if (what === 'overdrive mediamarkers' && !facts.chapters.length) {
          facts.chapters = markers(value);
          facts.from = 'OverDrive\'s markers';
        }
      } else {
        takeText(id, clean(text), facts, tags);
      }
    }
  }
  if (marks.length) {
    facts.chapters = marks;
    facts.from = 'its CHAP frames';
  }
}

/**
 * A text frame's text put where it goes.
 * @param id the frame's id.
 * @param text its text.
 * @param facts the genre and the year go here.
 * @param tags the names here.
 */
function takeText(id: string, text: string, facts: AudioFacts, tags: Tags): void {
  switch (id) {
    case 'TIT2': case 'TT2': tags.title = text; break;
    case 'TALB': case 'TAL': tags.album = text; break;
    case 'TPE1': case 'TP1': tags.artist = text; break;
    case 'TPE2': case 'TP2': tags.albumArtist = text; break;
    case 'TCOM': case 'TCM': tags.composer = text; break;
    case 'TCON': case 'TCO': facts.genre = text.replace(/^\(\d+\)/, ''); break;
    case 'TYER': case 'TYE': case 'TDRC': case 'TDRL': facts.year = facts.year || yearIn(text); break;
    default:
  }
}

/**
 * OverDrive's markers: <Marker><Name>...</Name><Time>1:02:03.000</Time></Marker>.
 * @param text the markers.
 * @returns the chapters.
 */
function markers(text: string): AudioChapter[] {
  const out: AudioChapter[] = [];
  const find = /<Name>([^<]*)<\/Name>\s*<Time>([^<]*)<\/Time>/g;
  for (let m = find.exec(text); m && out.length < CHAPTERS_MOST; m = find.exec(text)) {
    const start = m[2].split(':').reduce((sum, part) => sum * 60 + (Number(part) || 0), 0);
    out.push({
      title: clean(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, '\'')
        .replace(/&amp;/g, '&')), start: start
    });
  }
  return out;
}
