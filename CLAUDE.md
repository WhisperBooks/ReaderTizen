# CLAUDE.md - working rules for this repository

Read README.md first, then this file, then notes/Tizen.md. Keep them up to
date with every change. The rules follow Epubunum's CLAUDE.md (same owner,
same conventions) and ReaderWebOS's; where this file is silent, those apply.

## What this is

ReaderTizen: epubunum's reader for Samsung TVs - a packaged WEB APP,
streaming only, link 3 (Epubunum's notes/Link-libraries.md) and nothing
older. Started 2026-12-28 (the owner, 08:25: "I've got a Samsung TV now so
lets make a Tizen version of Reader using link 3"; 08:48: this repository,
"include notes/Toolchain.md with toolchain setup instructions").

ITS CODE IS A COPY OF READERWEBOS'S after its zip 54, brought to link 3 and
Samsung's TVs (copies first, as ReaderTVOS and ReaderVega do - Epubunum's
OtherPlatforms 5). IN THE SOURCES' COMMENTS "zip N" and a numbered finding
of 2026-12-12 - 15 ARE READERWEBOS'S (its CLAUDE.md, its notes/webOS.md),
seen on the owner's LG. A fault mended in what both have is owed to the
other: say so under "Owed".

## Rules

- NEVER commit or push, and never offer to. The owner applies the zips,
  builds, installs on his TV and pushes.
- Zips: ReaderTizen-NN-topic.zip, only the files changed since the one
  before, paths from the repository's root, each saying what it goes on top
  of. A number is never reused. No unzip commands. The summary begins "NO
  PACKAGE CHANGE" or with what changed in package.json (then: `npm
  install`). What is built is never in a zip.
- VERSIONS 1.0.N: every zip sets app/config.xml's version - its one place -
  and "Last number used" at the end of this file to its number. Major /
  minor only when the owner says.
- "NEXT" AFTER A ZIP MEANS IT RAN AND WAS RIGHT. Each zip says once what is
  not known until the TV has run it.
- THE LOG FIRST: no cause before the TV's log is read; its first line has
  the version that ran.
- NOTHING ABOUT TIZEN FROM MEMORY: Samsung's pages, named in notes/Tizen.md
  with the day; a third party's word marked so; what only the TV can say is
  TO SEE until a log says it - then the finding goes in, in the same zip.
- ALL THAT IS THE TV'S IS IN src/Tv.ts. No other file names `tizen` or
  `webapis`. Without them (a browser) the reader runs.
- THE SCREENS ARE THE OTHER READERS': Epubunum's notes/ui-design-*.md and
  reader-menu.md are read before a screen or a menu is made.
- A KEY'S DOING CHANGED in Library.ts or Page.ts is changed in MenuBox.ts's
  openControls and in README's table in the same zip.
- CHROMIUM 68 is the floor: nothing in src/ or the CSS that it lacks
  (tools/check.js looks). No framework, nothing in the bundle that is not
  ours, without the owner.
- ONE media element. ONE session per server. A /slice ADDRESS IS NEVER
  LOGGED (it holds a proof); a token is never logged, shown, or in an address.
- WHAT A SERVER OR A BOOK SAYS IS CHECKED before it is used.
- THE LOG LEAVES THE TV ONLY for the computer whose address `npm run tv`
  wrote into the package; `npm run pack`'s has none.
- NO CERTIFICATE, password, address or name of the owner's in a tracked file.
- ASCII-only sources; a comment on every declaration. `npm run check` says
  "all right" before a delivery.

## Trying it without a TV (as zip 01 was)

bookmanagerd built with FPC (fpcBookManager's CLAUDE.md), two at once, each
with its own --config: BOTH GIVEN THEIR SETTINGS BEFORE EITHER RUNS (the
command line changes a running server). The unsigned .wgt unzipped, its
index.html in headless Chrome (Playwright) with --disable-web-security,
--allow-file-access-from-files and --autoplay-policy=no-user-gesture-required;
`?bm=127.0.0.1:47841` names a server where there is no TV address. The TV:
window.tizen and window.webapis given by an init script, getIp 127.0.0.9
(every 127.0.0.x answers: a look finds the server). WITHOUT
--disable-web-security Chrome is a TV that holds the rule (Tizen.md 4). A
server gone: killed, then the <audio> element's currentTime set past what
the player had. Cards swapped: the two library folders renamed.

## Where it stands (2026-12-28)

Zip 01 delivered, nothing run on the TV. Its model and Tizen are not known
yet: the log's lines "tv:" and "engine:" say.

## Next

1. notes/Toolchain.md followed once; what differs mended there.
2. The first log: "look:" and "servers:" (Tizen.md 4) first of all; then the
   keys, the first sound's time, the clock's steps, the screen saver, the speed.
3. ReaderWebOS's "Next 1", for both: a time limit on "Starting the sound",
   the player's address before the page is drawn.
4. The store (Tizen.md 6): the application's ids, its icons and pictures.

## Open, the owner's

- The application's id, epubunumtv.reader, until Seller Office gives its own.
- Channel up / down as rows and chapters: mine (a Samsung remote has the key
  and an LG's sent the same).
- Carry on takes a copy of the same identifier and title only: another
  EDITION of the book has another place.

## Owed to other repositories

- ReaderWebOS: LINK 3. Its 1.0.53, with LG for QA, speaks link 2:
  bookmanagerd 0.0.82 answers its /books 400 "no library given". The same
  change as here is made and tried there as its zip 55, not delivered.
- Epubunum, notes/Link-libraries.md's table and notes/OtherPlatforms.md's
  map: Samsung TVs - WhisperBooks/ReaderTizen, link 3, built.
- fpcBookManager and PicoPanel: the cross-origin headers, ONLY if the TV's
  log asks for them.

## Zip 01 (on top of the empty repository): the reader

Files: everything.
- LINK 3 (Servers.ts, Link.ts): a server's libraries asked for after every
  proof, when /info's "changes" is another, and every 20 s; /books of a
  library new there or of another revision. A library its server says it has
  not goes from there once it can be read elsewhere, else its books stay,
  unavailable; a server only away: nothing taken off; 409: that source away
  at once. Covers, places and Recent's order are the library's, wherever its
  card is; a book's details are taken over, not read again.
- THE SERVER GONE WHILE IT PLAYS (Page.ts): README. Also when a chapter's
  text cannot be read, when the player says error and the server does not
  answer, when a sound ends 5 s or more before its file does.
- SAMSUNG'S (Tv.ts, ScreenOn.ts, tools/tv.js): Tizen.md 2 - 5.
- LEFT OUT of ReaderWebOS: the probe and developer mode, the screen
  refresh's video, Luna.
- NOT DONE: a private library's list is not kept between runs (it never was):
  a server off at the start shows no faint books until it has answered once.
- SEEN HERE (the package's own files in Chrome headless, two bookmanagerd
  0.0.82 built here, stand-ins for tizen and webapis): the look finds the
  server from the TV's address; paired by the code; two libraries in one
  server, one named; Play / Pause, the channel key, Back's question, Exit;
  the screen saver held off and given back; two servers' libraries swapped
  while running - within 21 s, no pairing asked, nothing read again; two
  books at one path in two libraries; a path with an accent, brackets and
  "&"; a server killed while playing - "has gone" 4 s later, Carry on from
  the other server at its place; both off, one back; the libraries swapped
  under a playing book (409); a server of link 2 asked for nothing but
  /info; the cross-origin rule on - the log names it. tools/tv.js with a
  stand-in SDK laid out as the extension's. `npm run check` all right.
- NOT KNOWN UNTIL THE TV: everything of notes/Tizen.md marked TO SEE;
  Samsung's real tz and sdb (only stand-ins ran here); a PicoPanel.

Last number used: 1
