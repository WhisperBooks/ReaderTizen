// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// AN AUDIOBOOK OF MANY .mp3 FILES (zip 04; Epubunum's notes/ui-audio-only.md
// 6, its uAudioBook.pas Mp3Parts): a server lists each file; here the files
// of one folder are put together as one book, a chapter each - as soon as
// they are listed, by their names alone: those that begin with a number
// ("01 - Arrakis.mp3"), else those alike but for their numbers ("Dune
// 01.mp3"), else those that begin alike up to a number written as a chapter's
// is ("Clown Town [01] - Opening Credits.mp3"; zip 08) - in brackets or with a 0
// in front, and no file as long as a book: "Slough House 1 - Slow Horses.mp3" is
// one. In the library's own folder, above all others, only the second:
// a "1984.mp3" there is a book.
//
// NOT DONE, as the Delphi reader does by the album's tag: files of a folder
// with no number in their names - each stays a book of its own.
//
// The book is its first file with the others in `parts`: known by that
// file's path and its folder's name.

import {Book} from './Servers';

/** A folder that is a part of a book, not its name: "Disc 1", "CD 2", "Part 3", "MP3". */
const DISC = /^(dis[ck]|cd|part)?[ ._-]*\d+$|^(mp3|audio)$/i;

/** A chapter's number in front: "1984.mp3" and "2001.mp3" are books, in a folder too. */
const LEADING = /^(\d{1,3}(?!\d)|0\d+)/;
/** A chapter's number after the words all begin with. */
const NUMBERED = /^(\D*[^\d\s[(])[ _.-]*([[(]\d+[\])]|0\d+)/;
/** A file larger than this is no chapter, bytes (over an hour at 128 kbit/s). */
const CHAPTER_MOST = 80 * 1048576;

/**
 * Two names compared, their numbers as numbers: 2 before 10.
 * @param a one.
 * @param b the other.
 * @returns below 0 when a is first.
 */
export function compareNatural(a: string, b: string): number {
  const x = a.toLowerCase().match(/\d+|\D+/g) || [];
  const y = b.toLowerCase().match(/\d+|\D+/g) || [];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (x[i] !== y[i]) {
      const n = Number(x[i]) - Number(y[i]);
      return n || (x[i] < y[i] ? -1 : 1);
    }
  }
  return x.length - y.length;
}

/**
 * A path's folders, the innermost last, without those that are only a disc's.
 * @param path the path.
 * @returns their names.
 */
function foldersOf(path: string): string[] {
  const folders = path.split('/').slice(0, -1).filter((f) => !!f);
  while (folders.length > 1 && DISC.test(folders[folders.length - 1])) {
    folders.pop();
  }
  return folders;
}

/**
 * What an audiobook is known by wherever it lies: its first file's name and
 * its folder's - with the one above a "CD 1".
 * @param path its first file's path.
 * @returns the key.
 */
export function audioKey(path: string): string {
  const parts = path.split('/').filter((f) => !!f);
  const kept = foldersOf(path).length;
  return parts.slice(Math.max(0, kept - 1)).join('/').toLowerCase();
}

/**
 * The listed files with those that are one book put together.
 * @param files the files as listed.
 * @returns the books.
 */
export function joinParts(files: Book[]): Book[] {
  const groups: Record<string, Book[]> = {};
  // What a folder's names begin with before such a number: 1 = its files are chapters, 2 = one is as long as a book.
  const begin: Record<string, number> = {};
  for (const file of files) {
    const m = /\.mp3$/i.test(file.name) ? NUMBERED.exec(file.name) : null;
    if (m) {
      const key = '$' + file.path.substring(0, file.path.length - file.name.length) + '\n' + m[1].toLowerCase();
      begin[key] = Math.max(begin[key] || 1, file.size > CHAPTER_MOST ? 2 : 1);
    }
  }
  const groupOf = files.map((file): string => {
    if (!/\.mp3$/i.test(file.name)) {
      return '';
    }
    const folder = file.path.substring(0, file.path.length - file.name.length);
    const alike = file.name.toLowerCase().replace(/\.mp3$/, '').replace(/ /g, '').replace(/\d+/g, '#');
    // (the $: a folder's name is kept apart from an object's own names)
    const inFolder = !!folder.replace(/\//g, '');
    const key = LEADING.test(file.name) && inFolder ? '$' + folder + '\n#' :
      alike.indexOf('#') >= 0 && alike !== '#' ? '$' + folder + '\n' + alike : '';
    const numbered = inFolder && !/^\d/.test(file.name) ? NUMBERED.exec(file.name) : null;
    if (numbered && begin['$' + folder + '\n' + numbered[1].toLowerCase()] === 1) {
      const by = '$' + folder + '\n' + numbered[1].toLowerCase() + '\n[#';
      (groups[by] || (groups[by] = [])).push(file);
      return by;
    }
    if (key) {
      (groups[key] || (groups[key] = [])).push(file);
    }
    return key;
  });
  const out: Book[] = [];
  files.forEach((file, i) => {
    const group = groupOf[i] ? groups[groupOf[i]] : [];
    if (group.length < 2) {
      out.push(file);
      return;
    }
    if (group[0] !== file) {
      return;
    }
    const parts = group.slice(0).sort((a, b) => compareNatural(a.name, b.name));
    const first = parts[0];
    const folders = foldersOf(first.path);
    // (one of them changed, come or gone: another book to read)
    let sum = 0;
    for (const c of parts.map((p) => p.path + p.size + p.modified).join('\n')) {
      sum = (sum * 31 + c.charCodeAt(0)) % 4294967291;
    }
    out.push({
      server: first.server, library: first.library, path: first.path, name: first.name, size: first.size,
      title: folders.length ? folders[folders.length - 1].replace(/_+/g, ' ').trim() :
        first.title.replace(/[\s\d.-]+$/, '') || first.title,
      modified: (first.modified + ' ' + parts.length + ' files ' + sum).trim(), parts: parts
    });
  });
  return out;
}
