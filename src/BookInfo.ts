// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// A BOOK'S DETAILS (zip 16; the owner, 2026-12-29 20:56: "a Book Details
// option to about this book that lists authour, title, publication year and
// sysnopsis - possibly genre + anything else that's available"; 21:10: "these
// go into Samsung Tizen as well"). The rows and the words are the Delphi
// reader's (its zips 863, 864; Epubunum's notes/ui-design-3.md 5).
//
// What the shelf knows shows at once; the rest is read out of the book when
// it is asked for, and kept nowhere. THE SYNOPSIS IS A FILE'S WORD: it is made
// plain text here - its paragraphs - and never put into the page as markup.
// Of it the log has the length only.

import {readFacts} from './AudioFile';
import {isAudiobook, isPart, readAt} from './Books';
import {Pages} from './Boxes';
import {EpubArchive, readPackage, smilSeconds} from './Epub';
import {log, tidy} from './Log';
import {available, Book, shownName} from './Servers';
import {copiesOf, Entry} from './Shelf';
import {Slicer} from './Slice';
import {decodeEntities, localName, readXml} from './Xml';

/** What is known of a book ('' = not said). */
export interface BookInfo {
  /** Its title. */
  title: string;
  /** Who wrote it. */
  author: string;
  /** Who reads it. */
  narrator: string;
  /** The year it was published. */
  year: string;
  /** Who published it. */
  publisher: string;
  /** Its subjects. */
  genre: string;
  /** The series it is in, and its number there. */
  series: string;
  /** Its sound's length. */
  length: string;
  /** Its language. */
  language: string;
  /** Its ISBN. */
  isbn: string;
  /** What it is about: paragraphs, a blank line between them. */
  synopsis: string;
  /** What is said for the synopsis when there is none. */
  note: string;
}

/** A book's details: what is known now, and the rest when it is read. */
export interface InfoAsked {
  /** What is known now. */
  now: BookInfo;
  /** The whole, once read (null = it can be read nowhere now). It never fails: its note says so. */
  read: Promise<BookInfo> | null;
}

/** The subjects shown (a shop's list can be long). */
const GENRES_MOST = 5;
/** The most characters kept of a synopsis. */
const SYNOPSIS_MOST = 20000;
/** The most characters kept of any other text. */
const TEXT_MOST = 1000;
/** The characters of a line of the text's box, fewer than it holds. */
const LINE = 80;
/** The lines its box has room for on the screen (17), fewer by one. */
const LINES_MOST = 16;
/** Languages in words, by their codes of two and of three letters. */
const LANGUAGES: Record<string, string> = {
  en: 'English', eng: 'English', fr: 'French', fre: 'French', de: 'German', ger: 'German', es: 'Spanish', spa: 'Spanish',
  it: 'Italian', ita: 'Italian', nl: 'Dutch', dut: 'Dutch', pt: 'Portuguese', por: 'Portuguese', sv: 'Swedish',
  swe: 'Swedish', da: 'Danish', dan: 'Danish', no: 'Norwegian', nor: 'Norwegian', fi: 'Finnish', fin: 'Finnish',
  pl: 'Polish', pol: 'Polish', ru: 'Russian', rus: 'Russian', ja: 'Japanese', jpn: 'Japanese', zh: 'Chinese',
  chi: 'Chinese', la: 'Latin', lat: 'Latin'
};

/**
 * Text that may hold a web page's markup as plain text.
 * @param text as written.
 * @returns its paragraphs, a blank line between them.
 */
export function plainParagraphs(text: string): string {
  // ('<' and a letter, '/' or '!': "a < b" stays)
  const bare = text.replace(/<[a-zA-Z\/!][^>]*>/g, (tag) =>
    /^<\/?(p|div|br|li|ul|ol|h[1-6]|blockquote|tr)\b/i.test(tag) ? '\n' : '');
  return decodeEntities(bare).split(/[\r\n]+/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => !!l).join('\n\n');
}

/**
 * A long text in pages, cut between paragraphs - a paragraph longer than a
 * page after a sentence, else after a word. Many short paragraphs fill a
 * page by their lines.
 * @param text paragraphs, a blank line between them.
 * @param most a page's characters.
 * @returns the pages.
 */
export function textPages(text: string, most: number): string[] {
  const parts: string[] = [];
  for (const para of text.split('\n\n')) {
    let rest = para;
    while (rest.length > most) {
      const head = rest.substring(0, most);
      const ends = head.match(/^[\s\S]*[.!?] /);
      let at = ends && ends[0].length > most / 2 ? ends[0].length : head.lastIndexOf(' ') + 1;
      at = at || most;
      parts.push(rest.substring(0, at).trim());
      rest = rest.substring(at);
    }
    parts.push(rest);
  }
  const pages: string[] = [];
  let lines = 0;
  for (const part of parts) {
    const last = pages.length - 1;
    // (with the blank line before it)
    const more = 1 + Math.ceil(part.length / LINE);
    if (last >= 0 && pages[last].length + 2 + part.length <= most && lines + more <= LINES_MOST) {
      pages[last] += '\n\n' + part;
      lines += more;
    } else {
      pages.push(part);
      lines = more - 1;
    }
  }
  return pages;
}

/**
 * A length in words.
 * @param seconds it.
 * @returns "10 h 45 min" ('' = not known).
 */
function lengthWords(seconds: number): string {
  const m = Math.round(seconds / 60);
  return !(m > 0) ? '' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
}

/**
 * Details that say nothing yet.
 * @returns them.
 */
function nothing(): BookInfo {
  return {title: '', author: '', narrator: '', year: '', publisher: '', genre: '', series: '', length: '', language: '',
    isbn: '', synopsis: '', note: ''};
}

/** An element of the package's metadata. */
interface Said {
  /** Its local name. */
  name: string;
  /** Its attributes, by local name. */
  attrs: Record<string, string>;
  /** Its text, the markup inside it written as tags. */
  text: string;
}

/**
 * What an EPUB's package says of the book: EPUB 2's ways and EPUB 3's.
 * @param opf the package document.
 * @param slicer the work's clock.
 * @returns the details.
 */
export async function packageInfo(opf: string, slicer: Slicer): Promise<BookInfo> {
  const all: Said[] = [];
  let depth = 0;
  await readXml(opf, {
    start(name, attrs) {
      const local = localName(name);
      if (depth === 0) {
        depth = local === 'metadata' ? 1 : 0;
        return;
      }
      depth++;
      if (depth === 2) {
        const own: Record<string, string> = {};
        Object.keys(attrs).forEach((a) => {
          own[localName(a)] = attrs[a];
        });
        all.push({name: local, attrs: own, text: ''});
      } else if (all.length) {
        all[all.length - 1].text += '<' + local + '>';
      }
    },
    text(t) {
      const last = all[all.length - 1];
      if (depth >= 2 && last && last.text.length < SYNOPSIS_MOST) {
        last.text += t;
      }
    },
    end(name) {
      if (depth > 2 && all.length) {
        all[all.length - 1].text += '</' + localName(name) + '>';
      }
      depth = Math.max(0, depth - 1);
    }
  }, slicer);
  const out = nothing();
  // An element's text on one line.
  const line = (s: Said | undefined): string => s ? s.text.replace(/\s+/g, ' ').trim().substring(0, TEXT_MOST) : '';
  const named = (name: string): Said[] => all.filter((s) => s.name === name);
  const metas = named('meta');
  // What an EPUB 3 meta that refines an element says of it.
  const refined = (of: Said, property: string): string => of.attrs.id ?
    line(metas.filter((m) => m.attrs.refines === '#' + of.attrs.id && m.attrs.property === property)[0]) : '';
  // A list's texts, each once, a comma between them.
  const list = (texts: string[]): string => {
    const seen: Record<string, boolean> = {};
    return texts.filter((t) => {
      const key = '=' + t.toLowerCase();
      const fresh = !!t && !seen[key];
      seen[key] = true;
      return fresh;
    }).join(', ');
  };
  const reads = (s: Said): boolean => (s.attrs.role || refined(s, 'role')).toLowerCase() === 'nrt';
  const people = named('creator').concat(named('contributor'));
  out.title = line(named('title')[0]);
  out.author = list(named('creator').filter((s) => !reads(s)).map(line));
  out.narrator = list(people.filter(reads).concat(metas.filter((m) => m.attrs.property === 'media:narrator')).map(line));
  out.publisher = line(named('publisher')[0]);
  out.genre = list(named('subject').map(line).filter((t) => !!t).slice(0, GENRES_MOST));
  // the day it was published, not when the file was made (EPUB 2 says which; Calibre's "no date" is the year 101)
  const dates = named('date');
  const day = dates.filter((s) => /^(original-)?publication$/i.test(s.attrs.event || ''))[0] || dates[0];
  const year = /\d{4}/.exec(line(day));
  out.year = year && year[0] > '0999' ? year[0] : '';
  const code = line(named('language')[0]);
  out.language = LANGUAGES[code.toLowerCase().split('-')[0]] || code;
  for (const s of named('identifier')) {
    const id = line(s).toLowerCase().replace(/[- ]/g, '');
    const number = id.replace(/^(urn:)?isbn:/, '');
    if (!out.isbn && (number !== id || /^isbn$/i.test(s.attrs.scheme || '') || /^97[89]\d{10}$/.test(id)) &&
        /^(\d{9}[\dx]|\d{13})$/.test(number)) {
      out.isbn = number.toUpperCase();
    }
  }
  const content = (name: string): string => metas.filter((m) => m.attrs.name === name).map((m) => (m.attrs.content || '').trim())[0] || '';
  const group = metas.filter((m) => m.attrs.property === 'belongs-to-collection')[0];
  out.series = content('calibre:series') || line(group);
  const number = (content('calibre:series') ? content('calibre:series_index') : group ? refined(group, 'group-position') : '')
    .replace(/\.0+$/, '');
  if (out.series && number) {
    out.series += ', book ' + number;
  }
  const whole = metas.filter((m) => m.attrs.property === 'media:duration' && !m.attrs.refines)[0];
  out.length = whole ? lengthWords(smilSeconds(line(whole))) : '';
  const about = named('description')[0];
  out.synopsis = about ? plainParagraphs(about.text) : '';
  return out;
}

/**
 * Reads what a book's file says of it.
 * @param book the copy to read.
 * @returns the details; it fails when the book cannot be read.
 */
async function readInfo(book: Book): Promise<BookInfo> {
  const read = (offset: number, length: number): Promise<Uint8Array> => readAt(book, offset, length);
  if (!isAudiobook(book)) {
    const slicer = new Slicer();
    const zip = await EpubArchive.open(book.size, read);
    const pkg = await readPackage(zip, slicer);
    return packageInfo(await zip.text(pkg.opfPath, slicer), slicer);
  }
  // (an .mp3's length is found with its chapters; a book of many files: its first is read, and says no length)
  const facts = await readFacts(new Pages(read, book.size), book.name, book.title, !book.parts && /\.mp3$/i.test(book.name),
    book.parts ? 'many' : isPart(book) ? 'part' : 'one');
  const out = nothing();
  out.title = facts.title;
  out.author = facts.author;
  out.narrator = facts.narrator;
  out.genre = facts.genre;
  out.year = facts.year ? String(facts.year) : '';
  out.length = book.parts ? '' : lengthWords(facts.duration);
  out.synopsis = plainParagraphs(facts.about);
  return out;
}

/**
 * Asks for a book's details.
 * @param entry the book.
 * @returns what is known now, and the rest to come.
 */
export function askInfo(entry: Entry): InfoAsked {
  const now = nothing();
  now.title = entry.title;
  now.author = entry.author;
  now.genre = entry.genre;
  now.year = entry.year > 0 ? String(entry.year) : '';
  const book = copiesOf(entry).filter((b) => available(b) && (!b.server.web || b.server.listed))[0];
  if (!book) {
    log('book details: "' + tidy(entry.title) + '" can be read nowhere now');
    now.note = 'when the book can be read';
    return {now: now, read: null};
  }
  now.note = 'reading...';
  const started = Date.now();
  // The log's line.
  const say = (words: string): void => log('book details: "' + tidy(book.name) + '" of "' + shownName(book.server) + '" - ' +
    words + ', ' + (Date.now() - started) + ' ms');
  const read = readInfo(book).then((out) => {
    say('narrator ' + (out.narrator ? 'yes' : 'no') + ', publisher ' + (out.publisher ? 'yes' : 'no') + ', series ' +
      (out.series ? 'yes' : 'no') + ', synopsis ' + out.synopsis.length + ' characters');
    out.title = out.title || now.title;
    out.author = out.author || now.author;
    out.genre = out.genre || now.genre;
    out.year = out.year || now.year;
    out.note = 'none in the book';
    return out;
  }, (e) => {
    say('not read: ' + tidy(e instanceof Error ? e.message : String(e)));
    return {...now, note: 'the book could not be read'};
  });
  return {now: now, read: read};
}
