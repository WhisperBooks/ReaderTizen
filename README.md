# ReaderTizen

epubunum's reader for Samsung TVs (Tizen): read-along books (EPUB 3 with
media overlays) streamed from a server on the home network - the headless
[fpcBookManager](https://github.com/WhisperBooks/fpcBookManager) (0.0.82 or
later) or a [PicoPanel](https://github.com/WhisperBooks/PicoPanel) (build
117 or later) -, from the Public library on the web, or read from a USB stick in
the TV; read aloud with each word lit as it is spoken. Audiobooks too (.m4b, .m4a, .mp3): their cover,
chapters and place on the screen.

It speaks LINK 3 (Epubunum's `notes/Link-protocol.md` and
`notes/Link-libraries.md`): a server is one thing, the libraries in it
another. A card moved to another panel takes its books there, their places
and covers kept, no pairing asked. A server below link 3 "needs updating".

Its code is [ReaderWebOS](https://github.com/WhisperBooks/ReaderWebOS)'s -
an LG TV's app is a web page too - with what is LG's taken out and what is
Samsung's put in (`src/Tv.ts`).

## Status

**Run on the owner's TV (2026-12-28, Tizen 8.0):** the Public library, a
PicoPanel paired, a book played from it, the panel gone and back; the speeds, the
play and channel keys, a 9 hour book 3 s after it is asked for. Audiobooks,
four hours of one at a stretch, its files joined without a silence. The library
USB: books of each kind played from a stick (zip 08).

## Putting it on a TV

Once: [notes/Toolchain.md](notes/Toolchain.md) - Samsung's SDK, the TV in
Developer Mode, the certificate. Then:

| Command | What it does |
|---|---|
| `npm run tv -- TV-ADDRESS` | builds, packages, signs, installs, starts it and shows its log; afterwards `npm run tv` alone |
| `npm run duid -- TV-ADDRESS` | the TV's DUID, for the certificate |
| `npm run pack` | the store's package: signed, and sending no log |
| `npm run check` | what is checked before a delivery |
| `npm run log` | takes the log of a reader already on the TV |

## The remote

| Key | In the library | On a page | On an audiobook |
|---|---|---|---|
| Up / Down | choose a book | paragraph before / after | the chapter before / after |
| Left / Right | choose a book | sentence before / after | 10 s back / on |
| OK | opens the book | the menu - Play / Pause chosen | the same |
| OK held | the book's menu | in Bedtime: the menu | the same |
| Play / Pause | - | plays, pauses | the same |
| Channel up / down | two rows | the chapter before / after | the same |
| Back | asks whether to leave | the library | the library |

The chosen cover shows the book's title and author, whatever its picture says.

The first start shows the Public library. A server of your own: Menu,
Select library, Private (it looks for servers as it opens); choose it, and set the six numbers it shows: Left / Right
the number, Up / Down to change it, or the remote's number keys; OK pairs.

## Audiobooks

An .m4b or .m4a is a book, its chapters the file's own. The .mp3 files of one
folder are one book, each a chapter, when their names begin with a number or
differ only in their numbers. An audiobook and a read-along book of the same
name both show: the audiobook has headphones on its cover.

## What a book is about

OK held on its cover, This book, Book details: what the book's file says of it - title, author,
narrator, year, publisher, genre, series, length, language, ISBN - and its synopsis: OK on that, or on
a value cut short, shows it in full. A book that cannot be read now shows what the library knows of it.

## Where a book is

OK held on its cover, This book, Technical details: the file's type, its size, and where it is - each
place with whether it can be read there now, whichever library is shown. A server's books are
known while it answers, or did since the reader started; a stick's once USB has been shown.

## The TV gone off in a book

The next start opens that book at its place, paused: OK twice plays on. A book left by Back, or the
reader left by Exit, starts at the library; so does a key pressed there before the book opens.

## Bookmarks

The open book's menu: Add bookmark marks the place where the menu was opened; Bookmarks lists
them in the book's order. OK goes there, OK held removes one; after going to one the
list begins with the way back. They are this TV's, and kept until removed. Bedtime's
marks are apart (Reading mode, Recall): OK held on one keeps it as a bookmark.

## Books on a USB stick

The menu's Select library, USB: .epub, .m4b and .m4a files anywhere on a stick in the
TV, and folders of .mp3 files. No server, no pairing, no network. The TV reads FAT32
and exFAT (the owner's: 64 GB, exFAT). Nothing is written on the stick.

## A TV that goes off by itself

A Samsung TV turns itself off some hours after the last key of its remote, a book
playing or not: Settings > All Settings > General & Privacy > Power and Energy
Saving > Auto Power Off (Off, 4, 6 or 8 hours). The reader has no way to stop
it; it keeps the place, and is paused there when the TV is on again.

## When a server goes while a book plays

"Waiting for ..." after 3 s; then the sound stops and a box says that the
server has gone. The place is kept. Carry on - or Play - reads on from
another server that has the book, or from the same one once it is back.
Never by itself.

## Forget everything

For testing. Menu, About, OK on Build 7 times turns developer mode on (7 more: off). The library's
Menu, Settings then ends with Forget everything: the pairings, places, bookmarks, covers and settings go,
the copy kept past an install and developer mode too, and the reader starts again as if just installed. A server keeps
the old pairing in its own list. Books on a stick are not touched.

## The files

| Folder | What it is |
|---|---|
| `src/` | the reader, in TypeScript: `main.ts` (the start), `Tv.ts` (all that is the TV's), `Servers.ts` (the servers and their libraries), `Link.ts` (the link), `Books.ts`, `Covers.ts`, `Shelf.ts` (the library's books), `Book.ts`, `Sound.ts`, `Feed.ts`, `Mp4.ts` and `Mp3.ts` (a sound given piece by piece), `Stick.ts` (a USB stick's books), `Bookmarks.ts` (the bookmarks), `Resume.ts` (the book the TV went off in), `Playing.ts` (the book's server told what is heard), `Details.ts` (where a book is), `Bedtime.ts` (Bedtime's marks), `Keep.ts` (what outlasts an install, `npm run tv` only), `Forget.ts` (developer mode, Forget everything), `Folders.ts`, `AudioFile.ts`, `AudioBook.ts`, `AudioScreen.ts` (audiobooks), `Boxes.ts` (a file read a little at a time), `Epub.ts`, `Zip.ts`, `Inflate.ts`, `Xml.ts` (an open book), `Library.ts`, `Page.ts`, `LinkPanel.ts`, `MenuBox.ts`, `Ui.ts` (the screens) |
| `app/` | what is packaged: `config.xml`, `index.html`, `css/reader.css`, `icon.png`; `js/reader.js` is built, not tracked |
| `tools/` | `build.js`, `tv.js` (packages and installs), `check.js`, `logcatch.js` (the log), `make_icons.py` |
| `notes/` | `Toolchain.md` - setting up; `Tizen.md` - the platform, and what only the TV can say |
