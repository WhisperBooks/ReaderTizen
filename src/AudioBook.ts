// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// AN OPEN AUDIOBOOK (zip 04; Epubunum's notes/ui-audio-only.md 4, its
// uMain's Audio... methods): sound and no words - one file, or the many
// .mp3 files of a folder, one after the other. Its place is a file and the
// seconds in it: how long the files before it are may not be known yet. The
// page has it in a Book's place (Book.OpenBook).
//
// - THE SOUND FIRST: asked for from the place kept before anything else is
//   read. What the file played says of itself comes beside it; the large
//   picture, the other files and the chapters' names that lie in the sound
//   only once the player has 30 s more.
// - 10 s back and on, over the join of two files too; a chapter back: to
//   this one's start, within 3 s of it to the one before. Playing, a step
//   plays on; paused, it moves the place.
// - KEYS HELD DOWN: the place shown moves at once, the player is sent there
//   at most every SEEK_REST_MS.
// - Played to its end it stops; Play, or opening it again, is from the start.

import {AudioFacts, readFacts, readName} from './AudioFile';
import {BookListener, BookState, CLOSED, ContentsItem, errorText, keepObject, keptObject, OpenBook} from './Book';
import {CallFailed} from './Books';
import {log} from './Log';
import {Sound, soundFile, SoundFile, SoundState} from './Sound';
import {ReadAt} from './Zip';

/** One of its files. */
export interface AudioPart {
  /** Its name. */
  name: string;
  /** Its size. */
  size: number;
  /** What it is (Books.fileKey). */
  fileKey: string;
  /** Reads its bytes. */
  readAt: ReadAt;
  /** Makes the address of its sound ('' = none now). */
  address: () => string;
}

/** What an audiobook is opened with. */
export interface AudioOpening {
  /** What its place is kept by (Books.audioIdentity). */
  identity: string;
  /** Its title as the library shows it. */
  title: string;
  /** Its author as the library shows it. */
  author: string;
  /** It goes by its own title: one of a folder's files that are not one book (Books.isPart). */
  alone: boolean;
  /** It is only opened: it does not play until asked (Resume.ts). */
  paused: boolean;
  /** Its files, in order. */
  parts: AudioPart[];
}

/** A file of the open book. */
interface OpenPart {
  /** As it was given. */
  what: AudioPart;
  /** How it is read. */
  file: SoundFile | null;
  /** Its address ('' = not made yet). */
  url: string;
  /** What it says of itself (null = not read yet). */
  facts: AudioFacts | null;
  /** Its length, s (0 = not known yet). */
  length: number;
}

/** A chapter of the open book. */
interface Chapter {
  /** Its name. */
  title: string;
  /** The file it is in. */
  part: number;
  /** Where it begins in it, s. */
  start: number;
}

/** Left / Right: this far, s. */
const STEP_S = 10;
/** A chapter back within this of the chapter's start is the one before, s. */
const CHAPTER_GRACE_S = 3;
/** This near its end a book is at its end, s. */
const END_S = 1;
/** An end this long before the file's is not the file's (the page looks into it), s. */
const CUT_SHORT_S = 5;
/** The player is sent to another place at most this often, ms. */
const SEEK_REST_MS = 350;
/** The place is kept at most this often while it plays, ms (and at once at a pause, a step, a close). */
const SAVE_EVERY_MS = 5000;
/** The picture, the other files and names wait until the player has this much more to play, s ... */
const AHEAD_S = 30;
/** ... or until this long after the opening, ms. */
const AHEAD_MOST_MS = 60000;
/** The most bytes of a picture shown large. */
const PICTURE_MOST = 6 * 1048576;
/** Storage key of the places: a JSON object, an audiobook's identity -> {file, at}. */
const KEY_PLACES = 'readerAudioPlaces';
/** What this many files say of themselves is kept for this run. */
const KNOWN_MOST = 500;

/** What the files looked at say of themselves, by what they are: not read again at the next opening of this run. */
const known = new Map<string, AudioFacts>();

/**
 * A text without its numbers and spaces, to tell whether two differ in more.
 * @param text the text.
 * @returns it.
 */
function plain(text: string): string {
  return text.toLowerCase().replace(/[\d\s]+/g, '');
}

/**
 * The files' names as chapters': the number in front, or the words all begin
 * with and the number after them ("Clown Town [01] - "), and what all have in
 * common ("Terry Brooks - ") left out.
 * @param names the files' names.
 * @returns the names ('' = nothing but numbers in it).
 */
function namesOfFiles(names: string[]): string[] {
  const plainNames = names.map((n) => n.replace(/\.[^.]*$/, '').replace(/_+/g, ' '));
  const front = (/^\D*/.exec(plainNames[0]) as RegExpExecArray)[0];
  const alike = !!front && plainNames.every((n) => (/^\D*/.exec(n) as RegExpExecArray)[0] === front && n.length > front.length);
  const bare = plainNames.map((n) => (alike ? n.substring(front.length) : n).replace(/^[\d .)\]-]+/, '').trim());
  if (bare.every((n) => plain(n) === plain(bare[0]))) {
    // ("track1", "track2")
    return bare.map(() => '');
  }
  for (;;) {
    const at = bare[0].indexOf(' - ');
    const front = at > 0 ? bare[0].substring(0, at + 3) : '';
    if (!front || !bare.every((n) => n.length > front.length && n.substring(0, front.length) === front)) {
      return bare;
    }
    for (let i = 0; i < bare.length; i++) {
      bare[i] = bare[i].substring(front.length).trim();
    }
  }
}

/** The open audiobook. */
export class AudioBook implements OpenBook {
  /** The sound. */
  private readonly sound: Sound;
  /** Who is told. */
  private listeners: BookListener[] = [];
  /** The state. */
  private state: BookState = CLOSED;
  /** What is open (null = nothing). */
  private opened: AudioOpening | null = null;
  /** Its files. */
  private parts: OpenPart[] = [];
  /** Its files' names as chapters'. */
  private fileNames: string[] = [];
  /** Its chapters: at least one a file. */
  private chapters: Chapter[] = [];
  /** The file the place is in. */
  private part = 0;
  /** The place in it, s. */
  private at = 0;
  /** The address the player was last given: an older session's, while it plays on ('' = none). */
  private given = '';
  /** Every address made since it was opened, and the file it is of (an older session's sound may still play). */
  private partOf: Record<string, number> = {};
  /** It was played to its end: Play is from the start. */
  private atEnd = false;
  /** Where a file's sound was cut short last (its file, the second): ending there again is believed. */
  private cut = {part: -1, at: 0};
  /** The speed. */
  private rate = 1;
  /** Counts opens and closes: late answers of an earlier one are dropped. */
  private generation = 0;
  /** When it was opened, ms. */
  private openedAt = 0;
  /** When the place was last kept, ms. */
  private savedAt = 0;
  /** The timer of the player's rest between two places (0 = none). */
  private seekTimer = 0;
  /** The place moved on while the player rested. */
  private seekWanted = false;
  /** The player played at its last report. */
  private playerPlaying = false;
  /** The files are being read. */
  private reading = false;

  /**
   * Over the app's sound.
   * @param sound the sound.
   */
  constructor(sound: Sound) {
    this.sound = sound;
    sound.listen((s) => this.tick(s));
    sound.after = (url) => this.after(url);
  }

  /**
   * Listens.
   * @param listener told at every change.
   */
  listen(listener: BookListener): void {
    this.listeners.push(listener);
  }

  /** The state now. */
  get current(): BookState {
    return this.state;
  }

  /** What its place is kept by ('' = none open). */
  get identityNow(): string {
    return this.opened ? this.opened.identity : '';
  }

  /** Whether there is something of it to play: always, once open. */
  get isRead(): boolean {
    return !!this.opened;
  }

  /**
   * Changes the state and tells the listeners.
   * @param change what changes.
   */
  private set(change: Partial<BookState>): void {
    this.state = {...this.state, ...change};
    this.listeners.forEach((l) => l(this.state));
  }

  /**
   * Opens one and plays it from its kept place.
   * @param what what is opened.
   */
  async open(what: AudioOpening): Promise<void> {
    await this.close();
    this.opened = what;
    this.openedAt = Date.now();
    this.parts = what.parts.map((p): OpenPart => {
      const facts = known.get(p.fileKey) || null;
      return {what: p, file: null, url: '', facts: facts, length: facts ? facts.duration : 0};
    });
    this.fileNames = what.parts.length > 1 ? namesOfFiles(what.parts.map((p) => p.name)) : [''];
    const kept = keptObject(KEY_PLACES)[what.identity] as {file?: unknown; at?: unknown} | undefined;
    const part = kept && typeof kept === 'object' ? what.parts.map((p) => p.name).indexOf(String(kept.file)) : -1;
    const second = part >= 0 && kept ? kept.at : 0;
    this.part = Math.max(0, part);
    this.at = typeof second === 'number' && second > 0 && second < 1e7 ? second : 0;
    this.cut = {part: -1, at: 0};
    this.state = {...CLOSED, open: true, title: what.title, author: what.author,
      audio: {narrator: '', counted: what.parts.length > 1 ? 'Part' : 'Chapter', time: 0, duration: 0, within: this.at, length: 0, picture: ''}};
    log('audiobook: opened, ' + what.parts.length + ' file(s)' + (this.part || this.at ? ', its place kept - file ' +
      (this.part + 1) + ', ' + this.at.toFixed(0) + ' s' : ''));
    this.arrange();
    if (!this.address(this.part)) {
      this.set({problem: 'Its library cannot be read there now.  Back, and open it again.'});
      return;
    }
    if (what.paused) {
      this.show();
    } else {
      this.play();
    }
    void this.read();
  }

  /** Closes it: its place kept, the sound stopped. */
  async close(): Promise<void> {
    this.savePlace(true);
    this.generation++;
    window.clearTimeout(this.seekTimer);
    this.seekTimer = 0;
    this.seekWanted = false;
    const had = this.opened;
    const picture = this.state.audio ? this.state.audio.picture : '';
    this.opened = null;
    this.parts = [];
    this.partOf = {};
    this.chapters = [];
    this.given = '';
    this.atEnd = false;
    this.reading = false;
    this.playerPlaying = false;
    if (had) {
      this.set(CLOSED);
      this.sound.forget();
      await this.sound.stop();
    }
    if (picture) {
      URL.revokeObjectURL(picture);
    }
  }

  /**
   * How a file is read.
   * @param part the file.
   * @returns its pages' keeper.
   */
  private fileOf(part: OpenPart): SoundFile {
    part.file = part.file || soundFile(part.what.fileKey + ' 0', part.what.size, part.what.readAt,
      /\.mp3$/i.test(part.what.name));
    return part.file;
  }

  /**
   * A file's address, made when it is first wanted; the sound is told how the file is read.
   * @param n the file's number.
   * @returns the address ('' = none now).
   */
  private address(n: number): string {
    const part = this.parts[n];
    if (!part.url) {
      part.url = part.what.address();
      if (part.url) {
        this.partOf[part.url] = n;
        this.sound.know(part.url, this.fileOf(part));
      }
    }
    return part.url;
  }

  /**
   * The file that goes on behind one (Sound.after).
   * @param url the one's address.
   * @returns the next one, or null.
   */
  private after(url: string): {url: string; file: SoundFile} | null {
    const n = this.partOf[url];
    if (!this.opened || n === undefined || n + 1 >= this.parts.length || !this.address(n + 1)) {
      return null;
    }
    return {url: this.parts[n + 1].url, file: this.fileOf(this.parts[n + 1])};
  }

  /** The sound's addresses made anew (its server has given another session); what was not read yet read. */
  async renewAudio(): Promise<void> {
    this.parts.forEach((p, n) => {
      const was = p.url;
      p.url = '';
      if (was) {
        const now = this.address(n);
        this.sound.renew(was, now);
        if (this.given === was && this.sound.url === now) {
          this.given = now;
        }
      }
    });
    if (this.opened) {
      void this.read();
    }
  }

  /** Reads what the files say of themselves: the one played first, the others and what is large when the sound is well ahead. */
  private async read(): Promise<void> {
    const mine = this.generation;
    const parts = this.parts;
    if (this.reading) {
      return;
    }
    this.reading = true;
    const started = Date.now();
    try {
      const now = parts[this.part];
      if (await this.readPart(now, mine)) {
        const facts = now.facts;
        log('audiobook: file ' + (parts.indexOf(now) + 1) + ' - ' + now.length.toFixed(0) + ' s' + (facts ? ', ' +
          facts.chapters.length + ' chapters' + (facts.from ? ' from ' + facts.from : '') + (facts.names.length ? ', ' +
          facts.names.length + ' names to come' : '') + (facts.narrator ? ', a reader named' : '') : '') + ', ' +
          (Date.now() - started) + ' ms');
        // (the name of the chapter being played before the picture, the picture before the rest)
        const chapter = facts && facts.chapters.filter((c) => c.start <= this.at + 0.05).pop();
        const name = facts && facts.names.filter((n) => n.chapter === chapter)[0];
        if (name && await this.soundAhead(mine)) {
          await this.readNameOf(now, name, mine);
        }
        await this.picture(now, mine);
      }
      let read = 0;
      for (const part of parts) {
        if (!part.facts && await this.soundAhead(mine) && await this.readPart(part, mine)) {
          read++;
        }
      }
      if (read && mine === this.generation) {
        log('audiobook: ' + read + ' other file(s) read, ' + (Date.now() - started) + ' ms after it was opened - ' +
          this.whole().toFixed(0) + ' s in all');
      }
      let names = 0;
      for (const part of parts) {
        while (part.facts && part.facts.names.length && await this.soundAhead(mine)) {
          await this.readNameOf(part, part.facts.names[0], mine);
          names++;
        }
      }
      if (names && mine === this.generation) {
        log('audiobook: ' + names + ' chapters\' names read, ' + (Date.now() - started) + ' ms after it was opened');
      }
    } catch (e) {
      // (its sound is another matter: the page looks after that; the rest is read when its server is back)
      if (mine === this.generation) {
        log('audiobook: what it says of itself not all read - ' + errorText(e));
      }
    } finally {
      if (mine === this.generation) {
        this.reading = false;
      }
    }
  }

  /**
   * Reads what one file says of itself, and shows what is new by it. A file that
   * cannot be understood is one that says nothing.
   * @param part the file.
   * @param mine the opening this is of.
   * @returns false when the book was closed meanwhile.
   */
  private async readPart(part: OpenPart, mine: number): Promise<boolean> {
    const what = this.opened;
    if (!what) {
      return false;
    }
    const many = this.parts.length > 1;
    if (!part.facts) {
      try {
        part.facts = await readFacts(this.fileOf(part).pages, part.what.name, what.title, true,
          many ? 'many' : what.alone ? 'part' : 'one');
      } catch (e) {
        if (e instanceof CallFailed) {
          throw e;
        }
        log('audiobook: file ' + (this.parts.indexOf(part) + 1) + ' says nothing of itself - ' + errorText(e));
        part.facts = {title: what.title, own: '', author: '', narrator: '', genre: '', year: 0, about: '', duration: 0, cover: null,
          chapters: [], from: '', names: []};
      }
      known.set(part.what.fileKey, part.facts);
      if (known.size > KNOWN_MOST) {
        known.delete(known.keys().next().value as string);
      }
    }
    if (mine !== this.generation) {
      return false;
    }
    const facts = part.facts;
    part.length = part.length || facts.duration;
    if (this.state.audio && (!this.state.audio.narrator || !many)) {
      this.set({title: many ? this.state.title : facts.title, author: this.state.author || facts.author,
        audio: {...this.state.audio, narrator: facts.narrator}});
    }
    this.arrange();
    return true;
  }

  /**
   * Waits until the sound can do without the server for a while: nothing
   * else is asked of a slow panel before that.
   * @param mine the opening this is of.
   * @returns false when the book was closed meanwhile.
   */
  private async soundAhead(mine: number): Promise<boolean> {
    // (a book that does not play has no sound to starve)
    while (mine === this.generation && this.state.playing && this.sound.ahead < AHEAD_S && Date.now() - this.openedAt < AHEAD_MOST_MS) {
      await new Promise<void>((resolve) => setTimeout(resolve, 250));
    }
    return mine === this.generation;
  }

  /**
   * Reads a chapter's name that lies in the sound, and shows it.
   * @param part the file.
   * @param name which.
   * @param mine the opening this is of.
   */
  private async readNameOf(part: OpenPart, name: AudioFacts['names'][0], mine: number): Promise<void> {
    if (part.facts) {
      await readName(this.fileOf(part).pages, part.facts, name);
      if (mine === this.generation) {
        this.arrange();
      }
    }
  }

  /**
   * Reads the picture as it lies in a file and shows it (the library's small one until then).
   * @param part the file.
   * @param mine the opening this is of.
   */
  private async picture(part: OpenPart, mine: number): Promise<void> {
    const cover = part.facts && part.facts.cover;
    if (!cover || cover.length > PICTURE_MOST || (this.state.audio && this.state.audio.picture) ||
        !(await this.soundAhead(mine))) {
      return;
    }
    const bytes = await part.what.readAt(cover.offset, cover.length);
    if (mine === this.generation && this.state.audio) {
      const from = bytes.byteOffset;
      this.set({audio: {...this.state.audio,
        picture: URL.createObjectURL(new Blob([bytes.buffer.slice(from, from + bytes.byteLength) as ArrayBuffer]))}});
    }
  }

  /** Makes the chapters and the contents of what is known of the files, and shows the place. */
  private arrange(): void {
    const many = this.parts.length > 1;
    // (every file named alike - the book's name on each - says nothing)
    const own = this.parts.filter((p) => !!p.facts).map((p) => p.facts ? plain(p.facts.own) : '');
    const same = own.length > 1 && own.every((o) => o === own[0]);
    const book = plain(this.state.title);
    this.chapters = [];
    this.parts.forEach((p, n) => {
      const inside = p.facts ? p.facts.chapters : [];
      if (inside.length > 1 || (inside.length && !many)) {
        inside.forEach((c) => this.chapters.push({title: c.title, part: n, start: c.start}));
        return;
      }
      const said = p.facts && !same && plain(p.facts.own) !== book ? p.facts.own : '';
      this.chapters.push({title: said || this.fileNames[n], part: n, start: 0});
    });
    this.chapters.forEach((c, i) => {
      c.title = c.title || 'Chapter ' + (i + 1);
    });
    this.set({chapters: this.chapters.length, contents: this.chapters.length < 2 ? [] : this.chapters.map((c, i): ContentsItem =>
      ({title: c.title, level: 0, chapter: i, fragment: ''}))});
    this.show(true);
  }

  /**
   * The whole book's length.
   * @returns it, s (0 = not every file's is known yet).
   */
  private whole(): number {
    return this.parts.every((p) => p.length > 0) ? this.parts.reduce((sum, p) => sum + p.length, 0) : 0;
  }

  /**
   * The chapter the place is in.
   * @returns its number, from 0.
   */
  private chapterNow(): number {
    let n = this.chapters.length - 1;
    // (a hair's breadth: a place sought is the chapter's own start)
    while (n > 0 && (this.chapters[n].part > this.part ||
        (this.chapters[n].part === this.part && this.chapters[n].start > this.at + 0.05))) {
      n--;
    }
    return Math.max(0, n);
  }

  /**
   * Shows the place, when what is shown of it changes (its whole seconds).
   * @param all show it whatever it is.
   */
  private show(all = false): void {
    const before = this.state.audio;
    const n = this.chapterNow();
    const chapter = this.chapters[n];
    if (!before || !chapter) {
      return;
    }
    const next = this.chapters[n + 1];
    const end = next && next.part === chapter.part ? next.start : this.parts[chapter.part].length;
    const within = Math.max(0, this.at - chapter.start);
    const length = Math.max(0, end - chapter.start);
    if (!all && Math.floor(before.within) === Math.floor(within) && before.length === length && n === this.state.chapter) {
      return;
    }
    const whole = this.whole();
    const time = whole ? this.parts.slice(0, this.part).reduce((sum, p) => sum + p.length, 0) + this.at : 0;
    // (until every length is known: by the files' sizes)
    const sizes = this.parts.reduce((sum, p) => sum + p.what.size, 0);
    const size = this.parts.slice(0, this.part).reduce((sum, p) => sum + p.what.size, 0);
    this.set({
      chapter: n, chapterTitle: this.chapters.length > 1 ? chapter.title : '',
      progress: Math.min(1, whole ? time / whole : size / Math.max(1, sizes)),
      audio: {...before, time: time, duration: whole, within: within, length: length}
    });
  }

  /** Has the player play from the place. */
  private send(): void {
    const url = this.address(this.part);
    if (url !== this.given) {
      this.playerPlaying = false;
      this.given = url;
    }
    void this.sound.playFrom(url, this.at, this.rate);
  }

  /** Plays from the place. */
  private play(): void {
    const last = this.parts.length - 1;
    const length = this.parts[last].length;
    if (this.atEnd || (this.part === last && length && this.at > length - END_S)) {
      this.part = 0;
      this.at = 0;
      this.atEnd = false;
    }
    this.set({playing: true});
    this.show();
    this.send();
  }

  /** Plays, or pauses. */
  togglePlay(): void {
    if (!this.opened) {
      return;
    }
    if (this.state.playing) {
      this.sound.pause();
      this.set({playing: false});
      this.savePlace(true);
      log('sound: paused (the reader)');
    } else if (this.address(this.part)) {
      this.play();
    }
  }

  /**
   * Goes to a place: shown at once; playing, the player follows - and rests
   * between two places, a key held down being many.
   * @param part the file.
   * @param at the place in it, s: before its start or past its end is in the file before or after.
   */
  private to(part: number, at: number): void {
    while (at < 0 && part > 0 && this.parts[part - 1].length) {
      part--;
      at += this.parts[part].length;
    }
    while (part + 1 < this.parts.length && this.parts[part].length && at >= this.parts[part].length) {
      at -= this.parts[part].length;
      part++;
    }
    const length = this.parts[part].length;
    this.part = part;
    this.at = Math.max(0, length ? Math.min(at, length - 0.5) : at);
    this.atEnd = false;
    this.show();
    if (this.state.playing) {
      if (this.seekTimer) {
        this.seekWanted = true;
      } else {
        this.seek();
      }
    }
    this.savePlace(!this.state.playing);
  }

  /** Sends the player to the place, and has it rest. */
  private seek(): void {
    this.seekWanted = false;
    this.seekTimer = window.setTimeout(() => {
      this.seekTimer = 0;
      if (this.seekWanted && this.state.playing) {
        this.seek();
      }
    }, SEEK_REST_MS);
    this.send();
  }

  /**
   * 10 s back or on.
   * @param step -1 or 1.
   */
  sentence(step: number): void {
    if (this.opened) {
      this.to(this.part, this.at + step * STEP_S);
    }
  }

  /**
   * A chapter back or on (Up / Down).
   * @param step -1 or 1.
   */
  move(step: number): void {
    void this.go(step);
  }

  /**
   * A chapter back or on.
   * @param step -1 or 1.
   */
  async go(step: number): Promise<void> {
    if (!this.opened) {
      return;
    }
    const now = this.chapterNow();
    const within = this.at - this.chapters[now].start;
    const next = step > 0 ? now + 1 : within > CHAPTER_GRACE_S ? now : Math.max(0, now - 1);
    if (next < this.chapters.length) {
      log('audiobook: to chapter ' + (next + 1) + ' of ' + this.chapters.length);
      this.to(this.chapters[next].part, this.chapters[next].start);
    }
  }

  /**
   * Goes to a chapter of the contents, or to a bookmark (its "file:second").
   * @param item the entry.
   */
  async goTo(item: ContentsItem): Promise<void> {
    const mark = /^(\d+):(\d+)$/.exec(item.fragment);
    const chapter = this.chapters[item.chapter];
    if (mark && Number(mark[1]) < this.parts.length) {
      this.to(Number(mark[1]), Number(mark[2]));
    } else if (chapter) {
      this.to(chapter.part, chapter.start);
    }
  }

  /**
   * Goes to a part of the chapter (its bar pressed).
   * @param share how far along it, 0 - 1.
   */
  toShare(share: number): void {
    const audio = this.state.audio;
    const chapter = this.chapters[this.chapterNow()];
    if (audio && chapter && audio.length > 0) {
      this.to(chapter.part, chapter.start + audio.length * Math.max(0, Math.min(share, 0.999)));
    }
  }

  /**
   * The contents' entry the place is in.
   * @returns its number.
   */
  entryNow(): number {
    return this.chapterNow();
  }

  /**
   * Where it is, for a bookmark: a whole second of a file.
   * @returns the chapter, and "file:second".
   */
  placeNow(): {chapter: number; id: string; clip: number} {
    return {chapter: this.chapterNow(), id: this.part + ':' + Math.floor(this.at), clip: 0};
  }

  /**
   * The speed.
   * @param rate the speed.
   */
  setRate(rate: number): void {
    this.rate = rate;
    if (this.opened) {
      this.sound.setRate(rate);
    }
  }

  /**
   * The sound's state: the place follows it.
   * @param s the state.
   */
  private tick(s: SoundState): void {
    const heard = this.partOf[this.sound.url];
    if (!this.opened || !s.loaded || !this.given || heard === undefined) {
      this.playerPlaying = false;
      return;
    }
    if (this.sound.url !== this.given) {
      // the player went on into the next file by itself
      this.given = this.sound.url;
      if (this.state.playing && !this.seekWanted) {
        log('audiobook: file ' + (this.part + 1) + '\'s end - on into ' + (heard + 1) + ' of ' + this.parts.length);
        this.part = heard;
        this.at = Math.max(0, s.time);
        this.show();
        this.savePlace(true);
      }
    }
    if (s.ended && this.state.playing) {
      this.fileEnded(s);
      return;
    }
    const was = this.playerPlaying;
    this.playerPlaying = s.playing;
    // played or paused by the system, not by the reader: followed
    if (s.playing !== was && s.settled && !s.ended && !this.seekTimer) {
      if (s.playing && !this.state.playing) {
        log('sound: played by the system - the reader follows');
        this.set({playing: true});
      } else if (!s.playing && this.state.playing) {
        log('sound: paused by the system - the reader follows');
        this.set({playing: false});
        this.savePlace(true);
      }
    }
    if (this.state.playing && s.settled && s.moving && !this.seekWanted) {
      const part = this.parts[this.part];
      // (an .mp3's length is often only reckoned: the player's word is the better)
      const better = isFinite(s.duration) && s.duration > 0 && Math.abs(s.duration - part.length) >= 0.5;
      if (better) {
        part.length = s.duration;
      }
      this.at = s.time;
      this.show(better);
      this.savePlace(false);
    }
  }

  /**
   * The file played came to its end: the next one, or the book's end - or its sound was cut short.
   * @param s the sound's state.
   */
  private fileEnded(s: SoundState): void {
    const length = s.duration || this.parts[this.part].length;
    this.at = s.time;
    if (length && s.time < length - CUT_SHORT_S && !(this.cut.part === this.part && Math.abs(this.cut.at - s.time) < 1)) {
      this.cut = {part: this.part, at: s.time};
      log('audiobook: file ' + (this.part + 1) + '\'s sound ended early');
      this.set({playing: false});
      this.savePlace(true);
      return;
    }
    if (this.part + 1 < this.parts.length) {
      this.part++;
      this.at = 0;
      if (!this.address(this.part)) {
        // (its server is known to be away: the page looks into a problem, and says so)
        this.set({playing: false, problem: 'The next file cannot be read there now.'});
        this.savePlace(true);
        return;
      }
      log('audiobook: file ' + this.part + '\'s end - on with ' + (this.part + 1) + ' of ' + this.parts.length);
      this.show();
      this.send();
    } else {
      this.atEnd = true;
      log('audiobook: its end');
      this.set({playing: false});
      this.show();
    }
    this.savePlace(true);
  }

  /**
   * Keeps the place (at its end: the start).
   * @param force now, else at most every SAVE_EVERY_MS.
   */
  private savePlace(force: boolean): void {
    const now = Date.now();
    if (!this.opened || (!force && now - this.savedAt < SAVE_EVERY_MS)) {
      return;
    }
    this.savedAt = now;
    const places = keptObject(KEY_PLACES);
    places[this.opened.identity] = this.atEnd ? {file: this.parts[0].what.name, at: 0} :
      {file: this.parts[this.part].what.name, at: Math.round(this.at * 10) / 10};
    keepObject(KEY_PLACES, places, 'the place');
  }
}
