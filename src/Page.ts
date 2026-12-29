// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// THE PAGE: an open book's text, as ReaderVega's Page has it (the model -
// Epubunum's notes/ui-design-2.md 3c, 3c0): the chapter shown as its
// blocks - headings, paragraphs, notes - one under the other; THE PAGE
// MOVES ONLY WITH THE READING: the lit word's line is kept 0.35 down the
// screen, else the cursor's block 0.2 down. The word at the place is lit,
// its sentence shaded, and while nothing plays the cursor's block has a
// bar at its left. The page's own dark colours (the readers' DARK_PAGE).
//
// THE REMOTE (3c's table, as far as there is something to do):
//   Up / Down      the paragraph before / the next one (held: it goes on);
//                  past a chapter's top or foot, the chapter before / after
//   Left / Right   the sentence before / the next one
//   OK             the page's menu - Play / Pause its first row, chosen
//                  : OK, OK plays or pauses, as the remote's own key does;
//                  then Contents, Reading, Highlighting, Settings ...
//   Back           the library the book was opened from
//   33 / 34        the chapter before / after (the remote's channel key;
//                  a keyboard's Page Up / Down)
//   Play, Pause, Stop, Play/Pause (415, 19, 413, 179) - should a remote,
//                  a keyboard or a headset ever send them (the owner's
//                  remote has none; his Bluetooth headset's button sent
//                  the page nothing - 0.0.11). The engine's MEDIA SESSION
//                  is asked for play and pause too: the other way such a
//                  button may come (NOT KNOWN to work on a TV).
//
// READING MODE (the menu's Reading > Reading mode; Epubunum's notes/
// ui-design-3.md 6b; never kept - a book opened is Normal). BEDTIME: the
// book plays as normal and EVERY BUTTON IS ONLY A "STILL AWAKE" MARK
// (Bedtime.ts) - an arrow, Back, a short OK, the pointer's click, a
// headset's Play / Pause: nothing pauses, nothing moves. OK HELD 0.7 s is
// the menu - Reading mode, About, Exit - and no mark; only a change of
// the mode there leaves Bedtime. Bedtime chosen starts the book when it
// is paused. RECALL lists the marks; one chosen is gone to and played.
// The top left says "Bedtime" and when the place was last marked - the
// only sign a press was taken (the page is not darkened: the owner).
//
// The pointer: a click does nothing on a page; its wheel moves the text by
// hand while the book is paused, until the next step.
//
// THE SOUND (Sound.ts, Book.ts): a book plays by itself when it is opened,
// from its place (ui-design-2 3a). While it plays the word being spoken
// is lit, the text moves AT ONCE to keep its line (no glide - 3c), the
// cursor's bar is off. WHAT IS LIT is the menu's Highlighting (reader-
// menu.md): Highlight - Word (the word alone), Phrase (the words between
// two commas, semicolons, colons or dashes), Sentence, or Off (nothing;
// the page still follows the reading); Highlight type - All, or Trailing
// (only up to the word); Highlight word - the word in its own colour or
// not. Kept. "Starting the sound" shows while the player has
// been asked and no sound has come (a long book's first sound took an LG
// TV up to 11 s). The reader left for another app (the
// page hidden) pauses, and stays paused. A sound the player cannot play
// pauses the book and says so.
//
// THE SERVER GONE WHILE IT PLAYS (Link-libraries 8 - the Delphi
// reader's zips 856 - 858): never changed for another by itself. The place
// standing still 3 s says "Waiting for <server>"; the sound is stopped once
// its library is known not to be readable there, or after 20 s; a sound
// that ends well before its file does (a connection closed) is not the end
// of the book. Then a box: "<server> has gone" - the place is kept -,
// Carry on (Play is the same): the same book from another server that has
// it, else from this one once it is back; else the box again.
//
// Over the text: the chapter's name at the top right; at the foot the
// book's title and authors at the left, how far through the book in the
// middle, the time at the right (3c0). What the book is doing ("Opening
// ...", "Reading ...") shows in a box once it has lasted 0.4 s
// (ui-design-1, "Opening shows what it is doing" - ReaderVega's way).

import {AudioBook, AudioPart} from './AudioBook';
import {AudioScreen, timeText} from './AudioScreen';
import {beginBedtime, marksOf, press} from './Bedtime';
import {Book, BookState, OpenBook} from './Book';
import {nowPlaying} from './Playing';
import {noteLeft, noteOpen} from './Resume';
import {addBookmark, Bookmark, bookmarksOf, removeBookmark} from './Bookmarks';
import {audioIdentity, fileKey, isAudiobook, isPart, readAt} from './Books';
import {coverOf} from './Covers';
import {startScreenOn} from './ScreenOn';
import {openBox} from './Box';
import {Block} from './Epub';
import {log} from './Log';
import {openPageMenu} from './MenuBox';
import {askAgain, available, Book as Copy, noNetwork, onServersChanged, readBook, shownName, sliceOf, sourceName} from './Servers';
import {Entry, keepUsed, theShelf} from './Shelf';
import {Sound} from './Sound';
import {codeOf} from './Tv';
import {closeLayer, closeOver, KEY, Layer, make, onTop, openLayer} from './Ui';

/** Where the lit word's line is kept on the screen: this far down the text's window. */
const READ_LINE = 0.35;
/** The speeds offered (Reading > Speed - the Delphi reader's 0.5 - 1.5 by 0.1; zip 30). */
const SPEEDS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5];
/** Storage key of the speed. */
const KEY_SPEED = 'readerSpeed';
/** Storage key of Follow reading: "Scroll" or "Page turns" (zip 30). */
const KEY_FOLLOW = 'readerFollow';
/** Page turns: where the reading's line is put when the page is turned, a part of the window from its top. */
const TURN_LINE = 0.04;
/** Where the cursor's block is kept when no word is lit in it. */
const BLOCK_LINE = 0.2;
/** What the book is doing is shown after this much waiting, ms. */
const WAIT_SHOWN_MS = 400;
/** The wheel moves the text this far, px. */
const WHEEL_PX = 138;
/** The paragraph's size at a text size of 1, px (ReaderVega's SIZE_PARA; the other sizes are the CSS's, in its ems). */
const PARA_PX = 32;
/** The paragraph sizes offered, px (ReaderVega's TEXT_PTS); headings and notes keep their proportion. */
const TEXT_PX = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48, 54, 60, 68];
/** The name the text size is kept under (the paragraph's px). */
const KEY_TEXT_SIZE = 'readerTextSize';
/** A new text size is drawn once Left / Right have rested this long, ms (every word is laid out again). */
const SIZE_WAIT_MS = 350;
/** The name the highlighting is kept under (a JSON object). */
const KEY_HIGHLIGHT = 'readerHighlight';
/** Highlight's values, in the menu's order. */
const HIGHLIGHTS = ['Word', 'Phrase', 'Sentence', 'Off'];
/** A word that ends a phrase: a comma, semicolon, colon or dash at its end (a closing quote or bracket may follow). */
const PHRASE_END = /[,;:\u2013\u2014][)\]"'\u2019\u201d]*\s*$/;

/** The sound's place must move this much to be moving, s (Delphi's SOUND_DRY_MOVE_S: a player's clock may jitter). */
const DRY_MOVE_S = 0.5;
/** Standing still this long while playing, the page says what it waits for, ms. */
const DRY_SAID_MS = 3000;
/** A server is given this long to say that it is there after something of it could not be read, ms. */
const THERE_MS = 4000;
/** Standing still this long, the sound is stopped whatever its server says, ms. */
const DRY_MOST_MS = 20000;
/** A sound ending this long before its file's end was cut short, s. */
const CUT_SHORT_S = 5;

/** The sound. */
const sound = new Sound();
/** The book with its words that is read. */
const wordsBook = new Book(sound);
/** The audiobook that is heard (zip 04). */
const audioBook = new AudioBook(sound);
/** The one of the two that is open, or was last. */
let book: OpenBook = wordsBook;
/** An audiobook's screen, in the page's place. */
const audioScreen = new AudioScreen();
/** The copy the open book is read from (null = none open). */
let copy: Copy | null = null;
/** The open book as the shelf knows it, for another copy of it. */
let opened: Entry | null = null;
/** The watch on the sound: its address, where it was seen to move last, when, whether it was ever heard from there. */
const dry = {url: '', time: 0, since: 0, heard: false, waiting: false};
/** Where a sound was cut short last, s (-1 = nowhere): ending there again is believed. */
let cutAt = -1;
/** The problem the page showed last ('' = none): each is looked into once. */
let problemSeen = '';
/** The box saying that the server has gone, while it is open. */
let goneBox: Layer | null = null;
/** The session of its server that the sound's addresses were made with. */
let session = '';
/** Some of the open book's sound was heard. */
let begun = false;
/** What the box over the page says now ('' = no box). */
let waitWords = '';
/** Where the book was before a bookmark was gone to, and of which book (null = none was). */
let cameFrom: {identity: string; mark: Bookmark} | null = null;
/** Words said at the top left for a moment ('' = none), and what takes them away. */
let said = '';
/** Its timer. */
let saidTimer = 0;
/** They stay this long, ms. */
const SAID_MS = 4000;
/** Bedtime is on (never kept: a book opened is Normal). */
let bedtime = false;
/** OK is down in Bedtime: where the reading was when it came down (null = it is not, or its hold was the menu). */
let okDown: {chapter: number; id: string; clip: number} | null = null;
/** The timer that makes OK down a hold (0 = none). */
let okTimer = 0;
/** OK held this long in Bedtime is the menu, ms (the Delphi reader's 700). */
const OK_HELD_MS = 700;
/** The reading mode and the last mark, top left. */
let modeEl: HTMLElement;
/** The page's layer. */
const layer = new Layer('page');

/** Whether the page is open. */
let isOpen = false;
/** Told when the page has closed. */
let whenClosed: () => void = () => undefined;
/** The TV's own words for itself, for the menu's About. */
let tvWords = '';

/** The chapter's name, top right. */
let whereEl: HTMLElement;
/** The text's window. */
let viewEl: HTMLElement;
/** The text: every block of the chapter. */
let textEl: HTMLElement;
/** Why the book cannot be read. */
let problemEl: HTMLElement;
/** What the book is doing. */
let waitEl: HTMLElement;
/** The foot: the book's title and authors. */
let footLeft: HTMLElement;
/** The foot: how far through the book. */
let footMiddle: HTMLElement;
/** The foot: the time. */
let footRight: HTMLElement;
/** How far through the book, as a line's filling. */
let fillEl: HTMLElement;

/** The blocks drawn (a chapter's are drawn once). */
let drawn: Block[] | null = null;
/** Each block's element. */
let blockEls: HTMLElement[] = [];
/** The parts of words each id is around. */
let partsOf: Record<string, HTMLElement[]> = {};
/** The words each id is in. */
let wordsOf: Record<string, HTMLElement[]> = {};
/** The parts lit now. */
let litParts: HTMLElement[] = [];
/** The words of the sentence shaded now. */
let unitWords: HTMLElement[] = [];
/** The block with the cursor's bar (null = none). */
let cursorEl: HTMLElement | null = null;
/** What the text was last moved for: the lit id and the cursor. */
let movedFor = '';
/** How far the text is moved, px. */
let scrolled = 0;
/** The timer of the box that says what the book is doing (0 = none). */
let waitTimer = 0;
/** The text size: the paragraph's px. */
let textPx = PARA_PX;
/** The timer of a new text size's drawing (0 = none). */
let sizeTimer = 0;
/** What is lit: Highlight (one of HIGHLIGHTS), Highlight type (true = Trailing), Highlight word (true = On). */
const high = {mode: 'Sentence', trailing: false, word: true};

/**
 * Keeps the highlighting and shows the page by it.
 */
function highChanged(): void {
  try {
    window.localStorage.setItem(KEY_HIGHLIGHT, JSON.stringify(high));
  } catch (e) {
    // (not kept: this run only)
  }
  log('page: highlight ' + high.mode + ', ' + (high.trailing ? 'Trailing' : 'All') + ', the word ' +
    (high.word ? 'On' : 'Off'));
  show(book.current);
}

/**
 * Steps Highlight (it stops at its ends).
 * @param by -1 or 1.
 * @returns its value now.
 */
function stepHighlight(by: number): string {
  const at = Math.max(0, Math.min(HIGHLIGHTS.indexOf(high.mode) + by, HIGHLIGHTS.length - 1));
  if (HIGHLIGHTS[at] !== high.mode) {
    high.mode = HIGHLIGHTS[at];
    highChanged();
  }
  return high.mode;
}

/**
 * The words shaded: the sentence's, cut to what Highlight and Highlight
 * type ask for.
 * @param sentence the sentence's words, in order.
 * @returns the words to shade.
 */
function shaded(sentence: HTMLElement[]): HTMLElement[] {
  if (high.mode === 'Word' || high.mode === 'Off' || !sentence.length) {
    return [];
  }
  const lit = litParts.length ? litParts[0].parentElement : null;
  const at = lit ? sentence.indexOf(lit as HTMLElement) : -1;
  let from = 0;
  let to = sentence.length - 1;
  if (high.mode === 'Phrase' && at >= 0) {
    from = at;
    while (from > 0 && !PHRASE_END.test(sentence[from - 1].textContent || '')) {
      from--;
    }
    to = at;
    while (to < sentence.length - 1 && !PHRASE_END.test(sentence[to].textContent || '')) {
      to++;
    }
  }
  if (high.trailing && at >= 0) {
    to = Math.min(to, at);
  }
  return sentence.slice(from, to + 1);
}

/** The speed (1 = as recorded). */
let speed = 1;
/** Follow reading: "Scroll" (the reading's line kept where it is read) or "Page turns" (zip 30). */
let followMode = 'Scroll';

/**
 * The speed's words.
 * @returns "1.0x" and the like.
 */
function speedWords(): string {
  return speed.toFixed(1) + 'x';
}

/**
 * Steps the speed (Reading > Speed): kept, set on the book at once.
 * @param by -1 slower, 1 faster.
 * @returns the speed's words now.
 */
function stepSpeed(by: number): string {
  let at = SPEEDS.indexOf(speed);
  at = at < 0 ? SPEEDS.indexOf(1) : at;
  const next = SPEEDS[Math.max(0, Math.min(at + (by > 0 ? 1 : -1), SPEEDS.length - 1))];
  if (next !== speed) {
    speed = next;
    try {
      window.localStorage.setItem(KEY_SPEED, String(speed));
    } catch (e) {
      // (not kept: this run only)
    }
    wordsBook.setRate(speed);
    audioBook.setRate(speed);
  }
  return speedWords();
}

/**
 * Steps Follow reading (Reading > Follow reading - zip 30): Scroll or Page turns.
 * @param by -1 or 1.
 * @returns the value now.
 */
function stepFollow(by: number): string {
  const next = by > 0 ? 'Page turns' : 'Scroll';
  if (next !== followMode) {
    followMode = next;
    try {
      window.localStorage.setItem(KEY_FOLLOW, followMode);
    } catch (e) {
      // (not kept: this run only)
    }
    log('page: follow reading - ' + followMode);
    movedFor = '';
    follow(book.current);
  }
  return followMode;
}

/**
 * Steps the text size (the page's menu's Reading > Text size): kept at
 * once, drawn when the stepping rests - the reading stays where it was
 * on the screen.
 * @param by -1 smaller, 1 larger.
 * @returns the size's words now.
 */
function stepTextSize(by: number): string {
  let at = 0;
  TEXT_PX.forEach((px, i) => {
    if (Math.abs(px - textPx) < Math.abs(TEXT_PX[at] - textPx)) {
      at = i;
    }
  });
  const next = TEXT_PX[Math.max(0, Math.min(at + by, TEXT_PX.length - 1))];
  if (next !== textPx) {
    textPx = next;
    try {
      window.localStorage.setItem(KEY_TEXT_SIZE, String(textPx));
    } catch (e) {
      // (not kept: this run only)
    }
    window.clearTimeout(sizeTimer);
    sizeTimer = window.setTimeout(() => {
      const started = Date.now();
      sizeTimer = 0;
      textEl.style.fontSize = textPx + 'px';
      movedFor = '';
      follow(book.current);
      log('page: text size ' + textPx + ' px - laid out again in ' + (Date.now() - started) + ' ms');
    }, SIZE_WAIT_MS);
  }
  return textPx + ' pt';
}

/**
 * Draws a chapter's blocks: each a block of words; a word is its parts
 * (the word's own text, the comma after it) up to and with its space - so
 * a sentence is shaded word by word and only the word's own part is lit.
 * @param blocks the chapter's blocks.
 */
function drawBlocks(blocks: Block[]): void {
  const started = Date.now();
  let count = 0;
  drawn = blocks;
  blockEls = [];
  partsOf = {};
  wordsOf = {};
  litParts = [];
  unitWords = [];
  cursorEl = null;
  movedFor = '';
  scrolled = 0;
  textEl.innerHTML = '';
  textEl.style.transform = 'translateY(0px)';
  const all = document.createDocumentFragment();
  for (const block of blocks) {
    const el = make('div', 'block ' + (block.kind === 'h' ? (block.level > 2 ? 'subheading' : 'heading') : block.kind === 'n' ?
      'note' : 'para'));
    let word: HTMLElement | null = null;
    // Ends the word being made.
    const close = (): void => {
      word = null;
    };
    // Adds a piece of text to the word being made, under the ids around it.
    const add = (text: string, ids: string[]): void => {
      if (!word) {
        word = make('span', 'w');
        el.appendChild(word);
        count++;
      }
      const part = make('span', '', text);
      word.appendChild(part);
      for (const id of ids) {
        const key = '$' + id;
        (partsOf[key] || (partsOf[key] = [])).push(part);
        const words = wordsOf[key] || (wordsOf[key] = []);
        if (words[words.length - 1] !== word) {
          words.push(word);
        }
      }
    };
    for (const seg of block.segments) {
      // (a br's line break may be joined to the text around it: every "\n" is a break of its own)
      const lines = seg.text.split('\n');
      for (let n = 0; n < lines.length; n++) {
        if (n > 0) {
          close();
          el.appendChild(document.createElement('br'));
        }
        for (const piece of lines[n].match(/[^ ]+ *| +/g) || []) {
          const m = /^(.*?)( *)$/.exec(piece) as RegExpExecArray;
          if (m[1]) {
            add(m[1], seg.ids);
          }
          if (m[2]) {
            // the space after a word is the word's, never lit: it ends the word
            if (word) {
              (word as HTMLElement).appendChild(document.createTextNode(m[2]));
            } else {
              el.appendChild(document.createTextNode(m[2]));
            }
            close();
          }
        }
      }
    }
    blockEls.push(el);
    all.appendChild(el);
  }
  textEl.appendChild(all);
  if (blocks.length) {
    log('page: ' + blocks.length + ' blocks, ' + count + ' words drawn in ' + (Date.now() - started) + ' ms');
  }
}

/**
 * Moves the text so the lit word's line - else the cursor's block - is
 * where the reading is kept on the screen.
 * @param s the book's state.
 */
function follow(s: BookState): void {
  const key = s.litId + '\n' + s.litBlock + '\n' + s.cursor;
  if (key === movedFor) {
    return;
  }
  movedFor = key;
  const height = viewEl.clientHeight;
  // what is followed: the lit word's line, else the cursor's block
  const el = s.litBlock >= 0 && s.litBlock === s.cursor && litParts.length ? litParts[0] : blockEls[s.cursor] || null;
  if (followMode === 'Page turns') {
    // (zip 30) the page left still while the reading is on it, turned whole - the reading's line near its top -
    // when the reading leaves it, up or down
    if (el) {
      const lineH = el === litParts[0] ? el.offsetHeight : Math.min(el.offsetHeight, height * 0.1);
      if (el.offsetTop < scrolled || el.offsetTop + lineH > scrolled + height) {
        moveTo(el.offsetTop - height * TURN_LINE);
      }
    }
    return;
  }
  let to = 0;
  if (el && el === litParts[0]) {
    to = el.offsetTop - height * READ_LINE;
  } else if (el) {
    to = el.offsetTop - height * BLOCK_LINE;
  }
  moveTo(to);
}

/**
 * Moves the text (never above its top; at its end, 0.7 of the window may
 * be empty under it - ReaderVega's foot - so the last lines too come up
 * to where the reading is kept).
 * @param to how far, px.
 */
function moveTo(to: number): void {
  const most = Math.max(0, textEl.offsetHeight - viewEl.clientHeight * 0.3);
  scrolled = Math.round(Math.max(0, Math.min(to, most)));
  textEl.style.transform = 'translateY(' + (-scrolled) + 'px)';
}

/**
 * The box over the page: what the book is doing ("Opening ...", "Reading
 * ..."), "Starting the sound" while it is to play and no sound has come, or -
 * once some has - "Streaming audio..." (a step past what is here) - said once it has lasted WAIT_SHOWN_MS, gone at once.
 */
function wait(): void {
  const s = book.current;
  begun = isOpen && (begun || sound.current.moving);
  const words = !isOpen || s.problem ? '' : s.busy ? s.busy :
    s.playing && dry.waiting && copy ? 'Waiting for ' + shownName(copy.server) :
    s.playing && !sound.current.moving ? (begun ? 'Streaming audio...' : 'Starting the sound') : '';
  if (words === waitWords) {
    return;
  }
  waitWords = words;
  if (words) {
    waitEl.textContent = words;
    if (!waitTimer && waitEl.style.display !== 'block') {
      waitTimer = window.setTimeout(() => {
        waitTimer = 0;
        waitEl.style.display = 'block';
      }, WAIT_SHOWN_MS);
    }
  } else {
    window.clearTimeout(waitTimer);
    waitTimer = 0;
    waitEl.style.display = 'none';
  }
}

/**
 * Shows the book's state: the chapter drawn when it is a new one, the lit
 * word, its sentence, the cursor, the text moved to the reading, the foot.
 * @param s the state.
 */
function show(s: BookState): void {
  if (!isOpen || !s.open || s !== book.current) {
    return;
  }
  // (an audiobook's chapter is on its own screen)
  whereEl.textContent = s.audio ? '' : s.chapterTitle;
  footLeft.textContent = s.title + (s.author ? ' - ' + s.author : '');
  footMiddle.textContent = Math.floor(s.progress * 100) + '%';
  fillEl.style.width = (s.progress * 100).toFixed(2) + '%';
  problemEl.textContent = s.problem;
  problemEl.style.display = s.problem ? 'block' : 'none';
  viewEl.style.display = s.problem || s.audio ? 'none' : 'block';
  audioScreen.root.style.display = s.audio && !s.problem ? 'block' : 'none';
  if (s.problem !== problemSeen) {
    problemSeen = s.problem;
    if (s.problem) {
      askSource('"' + s.problem + '"', () => undefined);
    }
  }
  wait();
  tellPlaying(s);
  if (s.audio) {
    audioScreen.show(s, copy ? coverOf(copy) : '');
    return;
  }
  // while it plays the text moves at once; paused, it glides
  if (textEl.classList.contains('playing') !== s.playing) {
    textEl.classList.toggle('playing', s.playing);
  }
  if (s.blocks !== drawn) {
    drawBlocks(s.blocks);
  }
  // the lit word and its sentence: only what changes is touched
  const parts = s.litId ? partsOf['$' + s.litId] || [] : [];
  if (parts !== litParts) {
    litParts.forEach((el) => el.classList.remove('lit'));
    parts.forEach((el) => el.classList.add('lit'));
    litParts = parts;
  }
  // (the word in its own colour: always with Word, never with Off, else as Highlight word says)
  const colour = high.mode === 'Word' || (high.mode !== 'Off' && high.word);
  if (textEl.classList.contains('nolit') === colour) {
    textEl.classList.toggle('nolit', !colour);
  }
  const sentence: HTMLElement[] = [];
  if (s.litUnit) {
    for (const id of s.litUnit.split(' ')) {
      for (const el of wordsOf['$' + id] || []) {
        if (sentence[sentence.length - 1] !== el) {
          sentence.push(el);
        }
      }
    }
  }
  const words = shaded(sentence);
  if (words.length !== unitWords.length || words[0] !== unitWords[0] ||
      words[words.length - 1] !== unitWords[unitWords.length - 1]) {
    unitWords.forEach((el) => el.classList.remove('unit'));
    words.forEach((el) => el.classList.add('unit'));
    unitWords = words;
  }
  const cursor = s.playing ? null : blockEls[s.cursor] || null;
  if (cursor !== cursorEl) {
    if (cursorEl) {
      cursorEl.classList.remove('cursor');
    }
    if (cursor) {
      cursor.classList.add('cursor');
    }
    cursorEl = cursor;
  }
  follow(s);
}

/**
 * Two digits of a number.
 * @param n the number.
 * @returns it, with a 0 before a single digit.
 */
function two(n: number): string {
  return (n < 10 ? '0' : '') + n;
}

/**
 * A time as a bookmark shows it: HH:MM:SS, with its day before it when it
 * is not today.
 * @param at ms since 1970.
 * @returns the words.
 */
function whenWords(at: number): string {
  const d = new Date(at);
  const today = new Date();
  const time = two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds());
  if (d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth() && d.getDate() === today.getDate()) {
    return time;
  }
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' ' +
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ', ' + time;
}

/**
 * The top left: nothing in Normal; in Bedtime "Bedtime" and when the
 * place was last marked.
 */
function showMode(): void {
  const last = bedtime ? marksOf(book.identityNow)[0] : null;
  modeEl.textContent = said ? said : !bedtime ? '' : 'Bedtime' + (last ? ' - marked ' + whenWords(last.at) : '');
}

/**
 * Has the book's server told what is heard (Playing.ts).
 * @param s the state.
 */
function tellPlaying(s: BookState): void {
  if (!copy || (s.busy && !s.playing)) {
    // (a chapter on its way: as it was)
    return;
  }
  const parts = copy.parts || [copy];
  // (an audiobook's place is "file:second"; at its end it is as closed)
  const part = s.audio ? Number(book.placeNow().id.split(':')[0]) || 0 : 0;
  nowPlaying(s.problem || (s.audio && !s.playing && s.progress > 0.999) ? null : parts[part] || copy, s.playing);
}

/**
 * Says something at the top left for a moment.
 * @param words the words.
 */
function say(words: string): void {
  said = words;
  window.clearTimeout(saidTimer);
  saidTimer = window.setTimeout(() => {
    said = '';
    showMode();
  }, SAID_MS);
  showMode();
}

/**
 * A place of the open book as a bookmark.
 * @param at the place, in the chapter that is open.
 * @returns the bookmark, made now.
 */
function placeMark(at: {chapter: number; id: string}): Bookmark {
  const s = book.current;
  const mark: Bookmark = {chapter: at.chapter, id: at.id, order: 0, at: Date.now(), where: s.chapterTitle, words: ''};
  if (s.audio) {
    // (an audiobook's chapters are long: the time in it too - ui-audio-only.md 5)
    mark.where = (s.chapterTitle ? s.chapterTitle + ', ' : '') + timeText(s.audio.within);
    const place = at.id.split(':');
    mark.order = Number(place[0]) * 1000000 + Number(place[1]) || 0;
    return mark;
  }
  // the block it is in, and the words from there on
  for (let b = 0; b < s.blocks.length; b++) {
    const segments = s.blocks[b].segments;
    // (lit, the sentence's first words, not those of the word being read)
    const ids = at.id === s.litId && s.litUnit ? s.litUnit.split(' ') : [at.id];
    const from = segments.findIndex((g) => g.ids.some((id) => ids.indexOf(id) >= 0));
    if (from >= 0) {
      const here = segments.findIndex((g) => g.ids.indexOf(at.id) >= 0);
      mark.order = b * 10000 + Math.max(from, here);
      mark.words = segments.slice(from).map((g) => g.text).join('').replace(/\s+/g, ' ').trim().substring(0, 120);
      break;
    }
  }
  return mark;
}

/**
 * Goes to a bookmark and plays.
 * @param to the bookmark.
 * @param what it is, for the log.
 */
function goToMark(to: Bookmark, what: string): void {
  closeOver(layer);
  void book.goTo({title: what, level: 0, chapter: to.chapter, fragment: to.id}).then(() => {
    if (isOpen && !book.current.playing && !book.current.busy) {
      book.togglePlay();
    }
  });
}

/**
 * A button pressed in Bedtime: the place marked (Bedtime.ts), nothing else.
 * @param by what was pressed, for the log.
 * @param place where the reading was at the press (not given: where it is now).
 */
function mark(by: string, place?: {chapter: number; id: string; clip: number}): void {
  const s = book.current;
  const at = place || book.placeNow();
  if (!isOpen || s.busy || s.problem || !book.identityNow) {
    return;
  }
  press(book.identityNow, placeMark(at), by, at.clip);
  showMode();
}

/**
 * Sets the reading mode (the menu's): every menu over the page closes.
 * Bedtime: its bookmarks begin anew, and the book plays.
 * @param mode 'Normal' or 'Bedtime'.
 */
function setMode(mode: string): void {
  closeOver(layer);
  window.clearTimeout(okTimer);
  okTimer = 0;
  okDown = null;
  if ((mode === 'Bedtime') === bedtime) {
    return;
  }
  bedtime = mode === 'Bedtime';
  log('page: reading mode ' + mode + (bedtime ? ' - every button only marks the place; OK held is the menu' : ''));
  if (bedtime) {
    beginBedtime(book.identityNow);
    if (!book.current.playing && !book.current.busy) {
      book.togglePlay();
    }
  }
  showMode();
}

/**
 * Recall: a bookmark gone to and played (Bedtime, when it is on, stays on).
 * @param index which, the newest 0.
 */
function recall(index: number): void {
  const found = marksOf(book.identityNow)[index];
  if (!found) {
    closeOver(layer);
    return;
  }
  goToMark({chapter: found.chapter, id: found.id, order: 0, at: found.at, where: '', words: ''},
    'the bookmark of ' + whenWords(found.at));
}

/**
 * Opens the page's menu (in Bedtime: its three rows).
 */
function menu(): void {
  const identity = book.identityNow;
  // (where the menu was opened: the book plays on under it)
  const s = book.current;
  const here = identity && !s.busy && !s.problem ? placeMark(book.placeNow()) : null;
  openPageMenu(book.current.title, tvWords, {
    audio: !!book.current.audio,
    mode: () => bedtime ? 'Bedtime' : 'Normal',
    setMode: setMode,
    marks: () => marksOf(book.identityNow).map((m) => ({when: whenWords(m.at), where: m.where})),
    recall: recall,
    keepMark: (index: number) => {
      const m = marksOf(identity)[index];
      closeOver(layer);
      if (m) {
        say(addBookmark(identity, {chapter: m.chapter, id: m.id, order: m.order || 0, at: m.at, where: m.where, words: m.words || ''}));
      }
    },
    addBookmark: () => {
      closeOver(layer);
      say(here ? addBookmark(identity, here) : 'No bookmark: the book is not here yet');
    },
    bookmarks: () => bookmarksOf(identity).map((m) => ({
      label: m.words || m.where || 'Chapter ' + (m.chapter + 1), value: m.words ? m.where : '', about: 'Made ' + whenWords(m.at) + '.'
    })),
    goToBookmark: (index: number) => {
      const to = bookmarksOf(identity)[index];
      if (to) {
        // (from bookmark to bookmark: the way back stays the one to where the reading was)
        if (here && (!cameFrom || cameFrom.identity !== identity)) {
          cameFrom = {identity: identity, mark: here};
        }
        goToMark(to, 'a bookmark');
      }
    },
    removeBookmark: (index: number) => {
      const gone = bookmarksOf(identity)[index];
      if (gone) {
        removeBookmark(identity, gone);
      }
    },
    cameFrom: () => cameFrom && cameFrom.identity === identity ? cameFrom.mark.where || 'Chapter ' + (cameFrom.mark.chapter + 1) : '',
    goBack: () => {
      const back = cameFrom;
      cameFrom = null;
      if (back) {
        goToMark(back.mark, 'where it was before a bookmark');
      }
    },
    playing: () => book.current.playing,
    togglePlay: playPause,
    contents: () => book.current.contents,
    entryNow: () => book.entryNow(),
    goTo: (index: number) => {
      const item = book.current.contents[index];
      if (item) {
        void book.goTo(item);
      }
    },
    textSize: () => textPx + ' pt',
    stepTextSize: stepTextSize,
    speed: speedWords,
    stepSpeed: stepSpeed,
    follow: () => followMode,
    stepFollow: stepFollow,
    highlight: () => high.mode,
    stepHighlight: stepHighlight,
    highlightType: () => high.trailing ? 'Trailing' : 'All',
    stepHighlightType: (by: number) => {
      if (high.trailing !== by > 0) {
        high.trailing = by > 0;
        highChanged();
      }
      return high.trailing ? 'Trailing' : 'All';
    },
    highlightWord: () => high.word ? 'On' : 'Off',
    stepHighlightWord: (by: number) => {
      if (high.word !== by > 0) {
        high.word = by > 0;
        highChanged();
      }
      return high.word ? 'On' : 'Off';
    }
  });
}

/**
 * Plays, or pauses. Play with the book's source not there now, or with
 * nothing of it read (it went while it was read): as Carry on.
 */
function playPause(): void {
  const s = book.current;
  if (!s.playing && !s.busy && copy && (!available(copy) || !!s.problem || !book.isRead)) {
    carryOn();
    return;
  }
  book.togglePlay();
}

/**
 * Opens a copy of the open book, at its kept place; it plays by itself.
 * @param from the copy.
 * @param title the book's title.
 * @param paused it does not.
 */
function readFrom(from: Copy, title: string, paused = false): void {
  copy = from;
  session = from.server.session;
  begun = false;
  dry.url = '';
  dry.waiting = false;
  cutAt = -1;
  keepUsed(from);
  // Reads the copy's bytes.
  const read = (offset: number, length: number): Promise<Uint8Array> => readAt(from, offset, length);
  // The address of a sound that lies in it: a signed /slice of the copy's server.
  const slice = (offset: number, length: number, type: string): string => sliceOf(from, offset, length, type);
  if (isAudiobook(from)) {
    const identity = audioIdentity(from);
    book = audioBook;
    wordsBook.noteOpened(identity);
    void audioBook.open({identity: identity, title: title, author: opened ? opened.author : '', alone: isPart(from), paused: paused,
      parts: (from.parts || [from]).map((part): AudioPart => ({
        name: part.name, size: part.size, fileKey: fileKey(part), readAt: (offset, length) => readAt(part, offset, length),
        address: () => sliceOf(part, 0, part.size, /\.mp3$/i.test(part.name) ? 'audio/mpeg' : 'audio/mp4')
      }))});
    return;
  }
  book = wordsBook;
  wordsBook.autoplay = !paused;
  void wordsBook.open(title, from.size, read, slice, fileKey(from));
}

/**
 * The server the open book was read from has gone: the sound stopped, the
 * place kept, and said in a box - Carry on, or Close.
 * @param why for the log.
 */
function soundGone(why: string): void {
  if (!isOpen || !copy || goneBox) {
    return;
  }
  const name = shownName(copy.server);
  log('page: "' + name + '" has gone - ' + why + '; the place is kept');
  if (book.current.playing) {
    book.togglePlay();
  }
  // (asked at once whether it is there: Carry on goes by what it says)
  askAgain(copy.server);
  // (let go of: Play begins from a new address, never waits on the old one)
  void sound.stop();
  dry.url = '';
  dry.waiting = false;
  wait();
  closeOver(layer);
  goneBox = openBox(copy.server.usb ? 'The USB stick is not in the TV' : noNetwork() ? 'No network' : name + ' has gone',
    'Your place in the book is kept.  Carry on reads it ' + (copy.server.usb ? 'when the stick is back.' :
      'from another server that has it, or from ' + name + ' when it is back.'),
    [{label: 'Carry on', run: carryOn}, {label: 'Close'}]);
  goneBox.onClosed = () => {
    goneBox = null;
  };
}

/**
 * Carry on: the open book played on from its place - from its own server
 * when it can be read there, else from another copy of the same book.
 */
function carryOn(): void {
  if (!isOpen || !copy || !opened || book.current.busy) {
    return;
  }
  const identity = opened.identity;
  const title = opened.title;
  const mine = copy;
  if (!available(mine)) {
    // (the source may be a new one of the same card, or another server's: the shelf knows)
    const entry = theShelf().filter((e) => e.identity === identity)[0];
    const other = entry && entry.available ? entry.book : null;
    if (other) {
      log('page: "' + title + '" read on from "' + sourceName(other.server, other.library) + '"');
      readFrom(other, title);
      return;
    }
    soundGone('no other server has the book now');
    return;
  }
  if (!book.isRead || book.current.problem) {
    // (it went while a chapter was read)
    readFrom(mine, title);
    return;
  }
  void book.renewAudio().then(() => {
    if (isOpen && copy === mine && !book.current.playing && !book.current.busy) {
      book.togglePlay();
    }
  });
}

/**
 * Something could not be read, or played: is the book's server there at
 * all? Asked for the book's first bytes; no answer, or a refusal - it has
 * gone.
 * @param what what went wrong, for the log.
 * @param there called when the server gives the book.
 */
function askSource(what: string, there: () => void): void {
  const mine = copy;
  if (!mine) {
    there();
    return;
  }
  void readBook(mine, 0, 16, THERE_MS).then((answer) => {
    if (!isOpen || copy !== mine) {
      return;
    }
    if (answer.status === 200) {
      there();
    } else {
      soundGone(what + ', and the server: ' + (answer.status ? 'HTTP ' + answer.status : answer.why));
    }
  });
}

/**
 * Looks at the sound twice a second while it plays: standing still, cut
 * short, its server gone.
 */
function watchSound(): void {
  const s = sound.current;
  if (!isOpen || !copy || !book.current.playing || book.current.busy || !s.loaded) {
    dry.url = '';
    if (dry.waiting) {
      dry.waiting = false;
      wait();
    }
    return;
  }
  const now = Date.now();
  if (dry.url !== sound.url) {
    dry.url = sound.url;
    dry.time = s.time;
    dry.since = now;
    dry.heard = false;
  } else if (Math.abs(s.time - dry.time) >= DRY_MOVE_S) {
    dry.time = s.time;
    dry.since = now;
    dry.heard = dry.heard || s.moving;
  }
  const still = now - dry.since;
  // (before its first sound a player may take 20 s of a long book: then only its server's going ends it)
  const waiting = dry.heard && still >= DRY_SAID_MS;
  if (waiting !== dry.waiting) {
    dry.waiting = waiting;
    if (waiting) {
      log('page: the sound stands still at ' + s.time.toFixed(2) + ' s - waiting for "' + shownName(copy.server) + '"');
    }
    wait();
  }
  if (still >= DRY_SAID_MS && !available(copy)) {
    soundGone('its library cannot be read there now');
  } else if (dry.heard && still >= DRY_MOST_MS) {
    soundGone('no sound for ' + Math.round(still / 1000) + ' s');
  }
}

/**
 * The sound ended: well before its file's end, it was cut short (a
 * connection closed reads as an end) - unless it ends there again.
 * @param time where it ended, s.
 * @param duration its file's length, s.
 */
function soundEnded(time: number, duration: number): void {
  if (!isOpen || !(duration > 0) || time >= duration - CUT_SHORT_S || Math.abs(time - cutAt) < 1) {
    return;
  }
  cutAt = time;
  soundGone('its sound ended at ' + time.toFixed(1) + ' s of ' + duration.toFixed(1));
}

/**
 * Play or pause asked for from outside the menu: a key of a remote, a
 * keyboard or a headset, or the engine's media session. Said in the log
 * (which way it came is a finding), done when it is not so already.
 * @param what 'play' or 'pause'.
 * @param by how it came.
 */
function asked(what: 'play' | 'pause', by: string): void {
  if (isOpen && bedtime) {
    // in Bedtime a headset's button is a mark like any other: nothing pauses
    mark('a headset\'s or a remote\'s ' + what + ' (' + by + ')');
    return;
  }
  log('page: ' + what + ' asked for by ' + by + (isOpen ? '' : ' - no book is open'));
  if (isOpen && !book.current.busy && book.current.playing !== (what === 'play')) {
    playPause();
  }
}

/**
 * Asks the engine's media session for play and pause (a headset's button,
 * a keyboard's key - where the engine hands them to the page this way),
 * and says in the log whether there is one.
 */
function takeMediaSession(): void {
  const session = (navigator as unknown as {
    mediaSession?: {setActionHandler?: (action: string, handler: (() => void) | null) => void};
  }).mediaSession;
  if (!session || typeof session.setActionHandler !== 'function') {
    log('page: this engine has no media session - a headset\'s Play / Pause can only come as a key');
    return;
  }
  const taken: string[] = [];
  for (const action of ['play', 'pause', 'stop']) {
    try {
      session.setActionHandler(action, () => asked(action === 'play' ? 'play' : 'pause', 'the media session ("' +
        action + '")'));
      taken.push(action);
    } catch (e) {
      // (an action this engine does not know: left out)
    }
  }
  log('page: the engine\'s media session is asked for ' + taken.join(', ') +
    ' - whether a headset\'s button comes by it: the log says when one does');
}

/**
 * Closes the book and the page: the place is kept, the library shows.
 */
function close(): void {
  if (!isOpen) {
    return;
  }
  const s = book.current;
  log('page: closed - "' + s.title + '" at ' + Math.floor(s.progress * 100) + '%');
  noteLeft();
  nowPlaying(null, false);
  isOpen = false;
  copy = null;
  opened = null;
  bedtime = false;
  window.clearTimeout(okTimer);
  okTimer = 0;
  okDown = null;
  showMode();
  wait();
  void book.close();
  closeLayer(layer);
  drawn = null;
  textEl.innerHTML = '';
  whenClosed();
}

/**
 * Whether a book is open on its page.
 * @returns the answer.
 */
export function pageOpen(): boolean {
  return isOpen;
}

/**
 * Opens a book on its page, at its kept place.
 * @param entry the book (the copy it shows is read).
 * @param closed told when the page has closed (the library's to show itself).
 * @param paused opened by itself at the start (Resume.ts): it does not play until asked.
 */
export function openBook(entry: Entry, closed: () => void, paused = false): void {
  if (isOpen) {
    return;
  }
  const from = entry.book;
  log('page: opening "' + entry.title + '" from "' + sourceName(from.server, from.library) + '"');
  opened = entry;
  isOpen = true;
  bedtime = false;
  showMode();
  whenClosed = closed;
  whereEl.textContent = '';
  footLeft.textContent = entry.title + (entry.author ? ' - ' + entry.author : '');
  footMiddle.textContent = '';
  fillEl.style.width = '0';
  openLayer(layer);
  noteOpen(entry.identity, paused);
  readFrom(from, entry.title, paused);
}

/** Whether "when each book was last opened" has been read (the library may ask before startPage). */
let openedRead = false;

/**
 * When a book was last opened here (the library's Recent - zip 29).
 * @param identity the book's identity (Shelf's Entry.identity, as Book.open makes it).
 * @returns ms since 1970 (0 = never).
 */
export function lastOpened(identity: string): number {
  if (!openedRead) {
    wordsBook.loadOpened();
    openedRead = true;
  }
  return wordsBook.openedAt(identity);
}

/**
 * Makes the page (once, at the reader's start).
 * @param tv the TV's own words for itself, for About.
 */
export function startPage(tv: string): void {
  tvWords = tv;
  const top = make('div', 'pagetop');
  const foot = make('div', 'pagefoot');
  const track = make('div', 'pagetrack');
  whereEl = make('div', 'pagewhere');
  viewEl = make('div', 'pageview');
  textEl = make('div', 'pagetext');
  problemEl = make('div', 'pageproblem');
  waitEl = make('div', 'pagewait');
  footLeft = make('div', 'footleft');
  footMiddle = make('div', 'footmiddle');
  footRight = make('div', 'footright');
  fillEl = make('div', 'pagefill');
  modeEl = make('div', 'pagemode');
  top.appendChild(modeEl);
  top.appendChild(whereEl);
  viewEl.appendChild(textEl);
  track.appendChild(fillEl);
  foot.appendChild(footLeft);
  foot.appendChild(footRight);
  foot.appendChild(footMiddle);
  layer.root.appendChild(top);
  layer.root.appendChild(viewEl);
  layer.root.appendChild(audioScreen.root);
  layer.root.appendChild(problemEl);
  layer.root.appendChild(track);
  layer.root.appendChild(foot);
  layer.root.appendChild(waitEl);
  // the pointer on an audiobook's buttons and its bar (in Bedtime the click is the layer's: a mark)
  audioScreen.onAction = (action) => {
    if (bedtime) {
      return;
    }
    switch (action) {
      case 'chapterBack': void book.go(-1); break;
      case 'back': book.sentence(-1); break;
      case 'play': playPause(); break;
      case 'on': book.sentence(1); break;
      default: void book.go(1);
    }
  };
  audioScreen.onSeek = (share) => {
    if (!bedtime) {
      audioBook.toShare(share);
    }
  };
  layer.onBack = close;
  startScreenOn(() => isOpen && book.current.playing && sound.current.playing);
  layer.onKey = (code: number, e: KeyboardEvent): boolean => {
    if (bedtime) {
      // EVERY KEY IS ONLY A MARK - Back too; OK waits for its coming up (held: the menu, no mark); a Play /
      // Pause key is the listener's below (one mark, not two)
      if (code === KEY.OK) {
        if (!e.repeat && !okTimer) {
          okDown = book.placeNow();
          okTimer = window.setTimeout(() => {
            okTimer = 0;
            okDown = null;
            log('page: OK held ' + OK_HELD_MS + ' ms in Bedtime - the menu, no bookmark');
            menu();
          }, OK_HELD_MS);
        }
      } else if (!e.repeat && code !== KEY.PLAY && code !== KEY.PAUSE && code !== KEY.STOP &&
          code !== KEY.PLAY_PAUSE) {
        mark('key ' + code);
      }
      return true;
    }
    switch (code) {
      case KEY.UP:
        book.move(-1);
        return true;
      case KEY.DOWN:
        book.move(1);
        return true;
      case KEY.LEFT:
        book.sentence(-1);
        return true;
      case KEY.RIGHT:
        book.sentence(1);
        return true;
      case KEY.PAGE_UP:
        void book.go(-1);
        return true;
      case KEY.PAGE_DOWN:
        void book.go(1);
        return true;
      case KEY.OK:
        // (a held OK is one press)
        if (!e.repeat) {
          menu();
        }
        return true;
      default:
        return false;
    }
  };
  // the wheel moves the text by hand while paused; the next step brings it back
  layer.onWheel = (down: boolean) => {
    if (!book.current.playing && !book.current.busy && !book.current.audio) {
      moveTo(scrolled + (down ? WHEEL_PX : -WHEEL_PX));
      movedFor = '';
    }
  };
  // the time, where the library shows it
  const tick = (): void => {
    const now = new Date();
    const two = (n: number): string => (n < 10 ? '0' : '') + n;
    footRight.textContent = two(now.getHours()) + ':' + two(now.getMinutes()) + ':' + two(now.getSeconds());
  };
  setInterval(tick, 1000);
  tick();
  // the text size kept (one of those offered, else the page's own)
  try {
    const kept = Number(window.localStorage.getItem(KEY_TEXT_SIZE));
    if (TEXT_PX.indexOf(kept) >= 0) {
      textPx = kept;
    }
  } catch (e) {
    // (no storage: the page's own size)
  }
  textEl.style.fontSize = textPx + 'px';
  // the speed and Follow reading kept (zip 30)
  try {
    const kept = Number(window.localStorage.getItem(KEY_SPEED));
    if (SPEEDS.indexOf(kept) >= 0 && kept !== 1) {
      speed = kept;
      wordsBook.setRate(speed);
      audioBook.setRate(speed);
      log('page: the speed kept - ' + speedWords());
    }
    if (window.localStorage.getItem(KEY_FOLLOW) === 'Page turns') {
      followMode = 'Page turns';
    }
  } catch (e) {
    // (no storage: 1x, Scroll)
  }
  // the highlighting kept (what is not one of its values is left as the page's own)
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(KEY_HIGHLIGHT) || '{}');
    if (kept && typeof kept === 'object') {
      const k = kept as {mode?: unknown; trailing?: unknown; word?: unknown};
      if (typeof k.mode === 'string' && HIGHLIGHTS.indexOf(k.mode) >= 0) {
        high.mode = k.mode;
      }
      if (typeof k.trailing === 'boolean') {
        high.trailing = k.trailing;
      }
      if (typeof k.word === 'boolean') {
        high.word = k.word;
      }
    }
  } catch (e) {
    // (no storage, or not JSON: the page's own)
  }
  wordsBook.loadOpened();
  wordsBook.listen(show);
  audioBook.listen(show);
  // the sound's own changes: only the box follows them here (the book follows the rest)
  sound.listen(wait);
  // (its end told once: the state says "ended" until the next play)
  let ended = false;
  sound.listen((s) => {
    const was = ended;
    ended = s.ended;
    if (s.ended && !was) {
      soundEnded(s.time, s.duration);
    }
  });
  setInterval(watchSound, 500);
  // a sound the player cannot play: the book paused, its addresses made anew (an old session's address is
  // the likeliest - Play then asks by the new one), and said
  sound.onError = (words: string) => {
    if (!isOpen) {
      return;
    }
    if (!book.current.playing) {
      // (paused, and asked for by an address that had ended, most likely: let go of - Play asks by a new one, and
      // says so if that is no good either)
      log('page: a paused book\'s sound went wrong - asked for anew at Play');
      void sound.stop();
      void book.renewAudio();
      return;
    }
    book.togglePlay();
    // is its server there at all? (a player says only that it could not read on)
    askSource('the player could not read on (' + words + ')', () => badSound(words));
  };
  // The player's own trouble with a sound its server gives.
  const badSound = (words: string): void => {
    void book.renewAudio();
    openBox('The sound stopped', 'The TV\'s player could not play this book\'s sound (' + words +
      ').  The book is paused: Play is the first row of its menu (OK).', [{label: 'Close'}]);
  };
  // its server has proved anew: another session - the sound's addresses made with the old one are made anew
  onServersChanged(() => {
    if (isOpen && copy && available(copy) && copy.server.session && copy.server.session !== session) {
      session = copy.server.session;
      log('page: "' + shownName(copy.server) + '" has given another session - the sound\'s addresses made anew');
      void book.renewAudio();
    }
  });
  takeMediaSession();
  // OK come up in Bedtime before its hold: a mark, at the place it came down
  document.addEventListener('keyup', (e: KeyboardEvent) => {
    if (codeOf(e) === KEY.OK && okTimer) {
      window.clearTimeout(okTimer);
      okTimer = 0;
      if (bedtime && okDown && onTop(layer)) {
        mark('OK', okDown);
      }
      okDown = null;
    }
  });
  // the pointer's click on a page in Bedtime: a mark
  layer.root.addEventListener('click', () => {
    if (bedtime) {
      mark('the pointer\'s click');
    }
  });
  // a Play / Pause key, whatever is on top of the page (its menu too)
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    const code = codeOf(e);
    if (!isOpen || e.repeat) {
      return;
    }
    if (code === KEY.PLAY) {
      asked('play', 'key 415');
    } else if (code === KEY.PAUSE || code === KEY.STOP) {
      asked('pause', 'key ' + code);
    } else if (code === KEY.PLAY_PAUSE) {
      asked(book.current.playing ? 'pause' : 'play', 'key 10252');
    }
  });
  // left for another app: paused, and it stays paused on coming back (ui-design-2 3c)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isOpen && book.current.playing) {
      log('page: hidden while playing - paused');
      book.togglePlay();
    }
  });
}
