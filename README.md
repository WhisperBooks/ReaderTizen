# ReaderTizen

epubunum's reader for Samsung TVs (Tizen): read-along books (EPUB 3 with
media overlays) streamed from a server on the home network - the headless
[fpcBookManager](https://github.com/WhisperBooks/fpcBookManager) (0.0.82 or
later) or a [PicoPanel](https://github.com/WhisperBooks/PicoPanel) (build
117 or later) - and from the Public library on the web, read aloud with
each word lit as it is spoken.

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
play and channel keys. A long book's sound (a file of hours) is given to the
player piece by piece since zip 03, not on the TV yet. An audiobook
(.m4b) is listed and not played yet.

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

| Key | In the library | On a page |
|---|---|---|
| Arrows | choose a book | paragraph before / after; sentence before / after |
| OK | opens the book | the menu - Play / Pause chosen |
| OK held | the book's menu | in Bedtime: the menu |
| Play / Pause | - | plays, pauses |
| Channel up / down | two rows | the chapter before / after |
| Back | asks whether to leave | the library |

The first start shows the Public library. A server of your own: Menu,
Select library, Private; choose it, and type the six digits it shows.

## When a server goes while a book plays

"Waiting for ..." after 3 s; then the sound stops and a box says that the
server has gone. The place is kept. Carry on - or Play - reads on from
another server that has the book, or from the same one once it is back.
Never by itself.

## The files

| Folder | What it is |
|---|---|
| `src/` | the reader, in TypeScript: `main.ts` (the start), `Tv.ts` (all that is the TV's), `Servers.ts` (the servers and their libraries), `Link.ts` (the link), `Books.ts`, `Covers.ts`, `Shelf.ts` (the library's books), `Book.ts`, `Sound.ts`, `Feed.ts` and `Mp4.ts` (a long sound given piece by piece), `Epub.ts`, `Zip.ts`, `Inflate.ts`, `Xml.ts` (an open book), `Library.ts`, `Page.ts`, `LinkPanel.ts`, `MenuBox.ts`, `Ui.ts` (the screens) |
| `app/` | what is packaged: `config.xml`, `index.html`, `css/reader.css`, `icon.png`; `js/reader.js` is built, not tracked |
| `tools/` | `build.js`, `tv.js` (packages and installs), `check.js`, `logcatch.js` (the log), `make_icons.py` |
| `notes/` | `Toolchain.md` - setting up; `Tizen.md` - the platform, and what only the TV can say |
