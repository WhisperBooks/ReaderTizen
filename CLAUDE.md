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

## Where it stands (2026-12-29)

1.0.1 RAN ON HIS TV (UE24F6000, Tizen 8.0, Chromium 108; notes/Tizen.md's SEEN):
the Public library read, a PicoPanel of 117 paired and a book played from it,
the panel's plug pulled and Carry on. His Mac mini's and Pi 5's bookmanagerd are
0.0.74 and 0.0.81 - link 2, "needs updating" - and stay so for the LG until
ReaderWebOS has link 3. 1.0.3 RAN TOO: a 9 hour book 3.5 s from asking to sound
(Tizen.md 5). 1.0.4 RAN TOO: four hours of an audiobook, until the TV put itself off.
1.0.6 RAN TOO: the files joined, the sleep, the mark, the stick read.
1.0.8 RAN TOO: the library USB, 25 books, each kind played - an .m4b from the stick
"without issues" (his word, 2026-12-29 00:58).
1.0.9 RAN TOO: what was kept came back after an install (Tizen.md 9). In that log a PicoPanel
(2 bars of WiFi) was silent for 15 s or more, 22 s after the start, and came back by itself:
the log's lines went on reaching his PC meanwhile, so the TV's own network was there.
1.0.10 RAN TOO, a night of it: Tizen.md, "SEEN AGAIN". The PicoPanel was silent 11 s at that
start, then no more in 4 hours. Both silences came soon after an INSTALL, none at the
plain start of 08:29: a pattern, not a cause; its own log of 01:56:55 was asked for. The
bookmarks: not told of yet.
1.0.11 RAN TOO (09:41): after an install the open book was opened again, paused, 1.3 s after the
start; Bedtime by the menu; Right held on an .mp3 book through a file's end into the next.
"Cover titles are fine" (his word, 09:01).
1.0.18 RAN (2026-12-30 06:34): two servers paired, 46 covers from the kept ones. LOOK ON THIS NETWORK
found every server at the first go - two Zero 2 Ws and the Mac mini not yet updated - at 06:40. They had
been "missing": both paired servers answered, so no look had begun by itself.
1.0.19 RAN (07:01): Forget everything, all of it, "Restart was automatic"; the forgotten reader looked by itself and
found five servers in 11 s. A FAT32 stick, "fine" (his word, 06:54, by 1.0.18).
1.0.20 RAN (07:19): the refused book's log named its cause (zip 21); 27 .mp3 files fed before it.
1.0.21 RAN (07:30 - 07:58): that book fed, its first sound after 1.05 s; the NTFS stick read and played (Tizen.md 10).
1.0.22 RAN (10:26): it installs with a second program in it; the panel began its look by itself; a PicoPanel of 120 paired, its
15 books listed. The test of the home screen: "No luck" (his word, 10:34).

## Next

0. Zip 23's code, set by the arrows of a remote without number keys. A book played from a PicoPanel with 1.0.21 on.
1. Zip 15's Technical details: seen (07:55).
   Zip 13's /playing: the PicoPanel (its 120) took the call on the TV, 2026-12-29 14:06; what its screen
   showed is not told of.
   Zip 12's: OK held, many times, with both his remotes (the plain one the TV came with; a
   Smart Remote due 2026-12-29). A night with the USB stick: the book opened again, paused
   (after an install it was: 1.0.11). Zip 10's bookmarks. A stick pulled out while a book
   plays, one put in while the reader is open.
2. A time limit on "Starting the sound" (ReaderWebOS's "Next 1").
3. The store (Tizen.md 7): the application's ids, its icons and pictures.

## Open, the owner's

- THE READ-ALONG BOOKS' ADVANCED FEATURES ON AUDIOBOOKS (the owner, 2026-12-29 00:44:
  "Reading mode (Bedtime) etc [...] this does, however, need some thought"): Bedtime and Recall
  are there since zip 04 (Reading, Reading mode; Bedtime run on the TV, 1.0.11).
  Offered and not answered: a few seconds back after a pause, more after a night; the screen
  darker in Bedtime; from an audiobook to its read-along copy at the same place.
- BOOKMARKS (zip 10): that Add bookmark is in the menu, and that they stay on this TV, are mine:
  he said "Lets do 10" without answering either.
- The application's id, epubunumtv.reader, until Seller Office gives its own.
- Channel up / down as rows and chapters: mine (a Samsung remote has the key
  and an LG's sent the same).
- AUDIOBOOKS: the 10 s and the chapters on the arrows are Epubunum's
  ui-audio-only.md's. The mark on the cover (zip 05, his "mark"): headphones, bottom right.
- Carry on takes a copy of the same identifier and title only: another
  EDITION of the book has another place.

## Owed to other repositories

- ReaderWebOS: LINK 3. Its 1.0.53, with LG for QA, speaks link 2:
  bookmanagerd 0.0.82 answers its /books 400 "no library given". The same
  change as here is made and tried there as its zip 55, not delivered.
- ReaderWebOS, from zip 03: a long sound fed (Feed.ts, Mp4.ts, Sound.ts) - once this
  TV has run it, and the LG's MediaSource is looked at. The TV has (1.0.3).
- ReaderWebOS, from zip 04: audiobooks. From zip 05: Sound.renew (the old address).
- Epubunum, notes/reader-menu.md and ui-design-1.md: the library USB under Public.
- Epubunum, notes/ui-audio-only.md 10: the mark on an audiobook's cover, answered here.
- Epubunum, notes/ui-audio-only.md 8 - 9: this reader's column; that bookmanagerd and
  the PicoPanel list .m4b and .mp3 files now (its 9.4 says none does).
- ReaderWebOS, from zip 02: the player first, a server known to be away not waited
  for, an audiobook named as one.
- Epubunum, notes/Link-libraries.md's table and notes/OtherPlatforms.md's
  map: Samsung TVs - WhisperBooks/ReaderTizen, link 3, built.
- fpcBookManager and PicoPanel: the cross-origin headers, ONLY if the TV's
  log asks for them.
- READERWEBOS (1.0.53), READERVEGA, READERTVOS: servers from bookmanagerd 82 on, link 3, answer them "no
  library given": their Private is gone with each server updated. The owner told 2026-12-29 16:21: "Later perhaps".
- READERWEBOS, READERVEGA, READERTVOS: This book, Technical details (zip 15; the Delphi reader's zip 861).
- READERWEBOS and READERVEGA start slowly (his word, 16:20): the sound fed (Feed.ts, Mp4.ts) - each TV's
  makers say it has MediaSource; not tried.
- EPUBUNUM, notes/Link-protocol.md: POST /playing (zip 13) - the PicoPanel's session means to add it.
- READERWEBOS and Epubunum's ui-design-1.md: the chosen cover's title and author (zip 09; he likes them);
  the bounce of a held OK (zip 12), if its remote has it.
- READERWEBOS: Covers.ts openDb, one opening for all (zip 09 here).
- READERWEBOS: the look begun by the panel (zip 20); once it is fed, a refusal for that file alone,
  and Mp4.ts's setup put right (zip 21).
- READERWEBOS: the code's six cells, if its pad is still this one's old (zip 23).
- EPUBUNUM, notes/ui-design-3.md 6 and reader-menu.md: developer mode and Forget everything are here too (zip 19).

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

## Zip 02 (on top of zip 01): the first run's findings; the player first; no wait for a server known to be away

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, app/icon.png,
notes/Tizen.md, notes/Toolchain.md, src/Book.ts, Books.ts, Library.ts, Page.ts,
Servers.ts, tools/make_icons.py.
- THE OWNER 2026-12-28: the logs of 09:58 and 10:06; 10:13 "taking a long time to
  dry up"; 10:18 "13 seconds to start". Written up in both notes.
- Book.soundFirst: the player is given the sound's address when the chapter's
  clips are known, before the page is drawn - 1.1 s sooner by his log (126.6 s
  instead of 127.7). The index's own 11 - 16 s stay.
- Book.sayIndex: after the first sound of a file the log says its index's size and
  whether it lies at the start or the END - what Next 2 hangs on.
- Servers.knownAway: a server that has not answered twice running is not waited 15 s
  for; and Page.askSource gives it 4 s, not 15: going to a chapter with the server
  gone took up to 30 s to say so.
- Books.isAudiobook: a .m4b, .m4a or .mp3 is not read as a book (the log called The
  Hobbit "not a ZIP", and OK on it said that the server had not the whole of it).
- THE ICON (10:29 "I tried pinning the app but the icon turned up blank"): 512 x 512
  with an alpha channel, 117 x 117 without one before. The cause is not known;
  Tizen.md 6.
- SEEN HERE (as zip 01): the sound prepared before the page is drawn; the index's
  line; an audiobook's box; the next chapter asked for with the server killed -
  "has gone" after 0.3 s; zip 01's playing test again.
- NOT KNOWN UNTIL THE TV: what the 1.1 s come to there; the icon.

## Zip 03 (on top of zip 02): a long book's sound without its whole index

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md,
notes/Toolchain.md, src/Book.ts, Sound.ts; NEW: src/Feed.ts, src/Mp4.ts.
- THE OWNER 2026-12-28: 10:18 "13 seconds to start"; 10:44 "Everything worked
  although it did read public yet again"; 10:53 the icon still blank on Home;
  14:50 "next".
- Mp4.ts: finds a time in an .m4a's tables by reading 16 KB pages of them, and writes
  its AAC frames as fragments. One plain AAC track, one plain edit entry; anything
  else, and any index under 256 KB, is played by its address as before.
- Feed.ts: the fragments given through MediaSource: 4 s first, then 20 s each, 300 s
  ahead, 30 s behind; a seek is read for first; a failed read is asked again every
  2 s; a full player is kept less ahead.
- Sound.ts: chooses, and goes back to the address (for the rest of the run) when the
  TV refuses, errs or stays silent 8 s. The index looked at is kept while the book is
  open: Carry on does not read it again.
- The sound now comes by signed /book calls, not by /slice, when it is fed: a session
  that ends does not end the sound.
- Book.sayIndex (02) is gone: Sound says the index's size and place.
- SEEN HERE: a made 9 hour .m4b (5.4 MB of index, at the start and at the end): the
  frames of the fragments against ffprobe's of the file - times, sizes and bytes the
  same, at 0, 459, 31000 and 32570 s. In Chrome, bookmanagerd behind a link of
  500 KB/s: the first sound 0.6 s after the address (33.3 s without), chapter 20
  0.8 s after it was asked for, sentences and paragraphs stepped quickly, the chapter
  before and after, the server killed and Carry on (0.3 s), a refusing player, a full
  one, the file's end and back from it, a short book by its address. Zips 01's and
  02's tests again.
- NOT KNOWN UNTIL THE TV: Tizen.md 5.

## Zip 04 (on top of zip 03): audiobooks

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, app/css/reader.css,
notes/Tizen.md, src/Book.ts, Books.ts, Library.ts, MenuBox.ts, Mp4.ts, Page.ts,
Servers.ts, Shelf.ts, Sound.ts; NEW: src/AudioBook.ts, AudioFile.ts, AudioScreen.ts,
Boxes.ts, Folders.ts.
- THE OWNER 2026-12-28: "Audiobook - visible, won't play, no cover"; 15:45 "yes 04";
  16:15, of 1.0.3 with five of Terry Brooks's books on the panel: "I just added some
  chapterised mp3 audiobooks - each chapter is listed as a book".
- THE RULES are Epubunum's notes/ui-audio-only.md: the screen (3), the keys (4),
  Bedtime (5), what is read out of the files (6), known by the first file's name and
  its folder's (6), never an edition of an EPUB (7).
- Folders.ts: the .mp3 files of a folder put together as the list comes, by names
  alone (a number in front, or alike but for numbers). NOT AS THE DELPHI READER: not
  by the album's tag - files with no numbers in one folder stay books of their own;
  the order is the names', not the track tags'. "Disc 1" and "Disc 2" are two books
  (its own 9.6 too).
- AudioFile.ts: tags, picture and chapters of an .m4b (moov) and an .mp3 (ID3), an
  .mp3's length. AudioBook.ts: a place is a file and the seconds in it.
  AudioScreen.ts: the screen. Page.ts has a Book or an AudioBook as its OpenBook.
- THE SOUND FIRST: the other files, the picture and names that lie in the sound are
  read once the player has 30 s more (a minute at most): asked for at once they made
  a slow link's sound stand still.
- Left out of an audiobook's menu: Highlighting, Text size, Follow reading.
- Sound.soundFile: a file's index is kept between openings (four files), read-along
  books' too: 2 s less at the second opening, by his log of 1.0.3.
- SEEN HERE (Chrome headless, bookmanagerd 0.0.82; made files): .m4b with a list, with
  300 chapters in a track only, 9 hours; .mp3 with CHAP frames; 13 files in a folder
  with tags, without, "CD 1", a folder with no numbers, "1984.mp3" beside "2001.mp3";
  all keys, a key held, the bar and the buttons by the pointer, Contents, Bedtime and
  Recall, the speed, the end, over the join of two files; the server killed in a file
  and at a join, Carry on from it and from another; another session; a slow link; an
  unfinished copy. Zips 01's to 03's tests again.
- NOT KNOWN UNTIL THE TV: Tizen.md 5.

## Zip 05 (on top of zip 04): no silence between an audiobook's files

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, app/css/reader.css,
notes/Tizen.md, notes/Toolchain.md, src/AudioBook.ts, AudioFile.ts, Book.ts, Feed.ts,
Library.ts, Mp4.ts, Page.ts, Sound.ts, Ui.ts; NEW: src/Mp3.ts.
- THE OWNER 2026-12-28: 21:30 the log of four hours of 1.0.4, "Slept after 4 hours";
  21:40 "Yes, the menu opened"; 21:42 "yes 05 mark"; 21:59 the PicoPanel session's note
  on the old address.
- Mp3.ts: an .mp3's frames: its length, a time's place, pieces of whole frames.
- Feed.ts: takes any FedSound (Mp4's or Mp3's). A file given to its end, `follow` finds
  the next, which goes on behind it; `heard` says which file a time is in. A seek
  outside what the player has empties it and begins there. A next file of another
  rate or number of channels is given when the last has ended, as in 04.
- Sound.ts: address, time and length told are the heard file's; `after` is the book's
  word on the next file; a refusal is for that kind of sound alone (an .mp3 refused,
  an .m4b is still fed); `renew`: Tizen.md 5.
- A paused book's sound that goes wrong is let go of and asked for at Play: no box.
- Feed.ts, a fault of zip 03: a seek to the very start after the end was not followed.
- Ui.ts: keys while the reader is hidden, and the rest of such a press, are not taken.
- SEEN HERE (as zip 04): 13 files joined, the clock's longest stand 9 ms, steps over
  the joins, chapters at once where given already; the server gone, the join crossed
  from what was given; a new session paused and playing, for an .mp3, an .m4b and a
  book with words, fed and by address: no 401, the same place; a player that takes no
  audio/mpeg; a mono file before a stereo one; the slow link; the tests of 01 - 04.
- NOT KNOWN UNTIL THE TV: Tizen.md 5.

## Zip 06 (on top of zip 05): a look at a USB stick

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, notes/Tizen.md, src/Tv.ts,
src/main.ts; NEW: src/UsbLook.ts.
- THE OWNER 2026-12-28 22:54: "We can try the 64G stick - it's got a few books on it".
- 15 s after the start, and when a stick is put in: the stick's books counted, one of
  each kind opened and timed, the player and a call tried on its address. In the log
  alone: nothing on the screen, nothing written on the stick.
- Tv.ts has the calls (openStickFile and its like), to be kept if the books are.
- SEEN HERE: against a stand-in for the TV's files, in Chrome: a stick there, one put in
  later, leave refused, a broken file.
- NOT KNOWN UNTIL THE TV: Tizen.md 8.

## Zip 07 (on top of zip 06): Right held past what the player has

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, notes/Tizen.md, src/Feed.ts,
src/Page.ts, src/main.ts; GONE: src/UsbLook.ts (to be deleted by hand).
- THE OWNER 2026-12-28 23:50, of 1.0.6: no gaps; Right held: "it says PicoPanel has gone
  away (it hasn't)"; "Starting the sound" while it reads more is "not accurate"; the
  sleep, The Hobbit and the headphones fine.
- Feed.reach, and the pieces' lengths: Tizen.md 5.
- "Getting more of the sound" once some of the open book was heard.
- SEEN HERE: over a slow link, Right held 8 s in a book's second file: 1.0.6 stuck at 49 s
  of it, 1.0.7 at 13:26 and playing (Chrome does not say "ended" there, the TV did).
  The tests of 02, 04 and 05.
- NOT KNOWN UNTIL THE TV: the same with its remote.

## Zip 08 (on top of zip 07): the library USB

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md,
src/AudioBook.ts, Book.ts, Books.ts, Covers.ts, Feed.ts, Folders.ts, Library.ts,
MenuBox.ts, Page.ts, Servers.ts, Sound.ts, Tv.ts; NEW: src/Stick.ts.
- THE OWNER 2026-12-29 00:16: "USB can be it's own Library type below public. If there is no
  USB or no books then shown it anyway [...] selecting it with nothing present should
  tell the user to plug in a USB stick with epub, m4b or folders of mp3 files"; "Getting
  more of the sound" - "Streaming audio..." is better.
- Servers.ts: USB is one more Server (`usb`), each stick a Library in it, so that the
  books, covers, shelf and page read it as they do a panel. Asked for only while it is
  shown; the TV tells when a stick comes or goes.
- Feed.NO_ADDRESS: a part of a file has no address; Sound.giveFile reads it whole when it
  cannot be fed.
- Folders.ts: "Clown Town [01] - Opening Credits.mp3" and its like are one book; a year in
  front ("1984.mp3", "2001.mp3") is no chapter's number, in a folder too.
- SEEN HERE, against a stand-in for the TV's files in Chrome: no stick, one put in, taken
  out, out and in again in one breath; taken out while a book plays, Carry on; leave
  refused; no older call; a player that takes no pieces; each kind of book; the
  tests of 02, 04 and 05.
- NOT KNOWN UNTIL THE TV: Tizen.md 8.

## Zip 09 (on top of zip 08): what is kept outlasts an install; titles on covers

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, app/css/reader.css,
notes/Tizen.md, notes/Toolchain.md, src/AudioBook.ts, Covers.ts, Folders.ts, Library.ts,
MenuBox.ts, Tv.ts, main.ts, tools/check.js, tools/tv.js; NEW: src/Keep.ts.
- THE OWNER 2026-12-29 00:40: "Can we save state between installs?" - he scanned Public and
  paired after every one. Keep.ts: all of the page's storage and the small covers, copied to
  the TV's "documents". ONLY IN `npm run tv`'S PACKAGE: the key that enciphers the pairings
  is made by tools/tv.js, is in build/tv.json, and is never logged. check.js looks that the
  store's package has none.
- "Some books had no title on the cover": the chosen cover, when it is a picture, has its title and
  author at its foot. On every such cover: that a picture lacks a title cannot be told.
  Owed to the other readers if he likes it.
- 1.0.8's log: "Clown Town [01]" to "[21]" was two books, 9 files and 12 - the opening
  bracket was taken into the name for 01 to 09 (Folders.ts NUMBERED).
- NO COVERS UNTIL THE NEXT START, now and then (found here, 4 runs in 12; not seen on the TV): two
  askers opened the covers' database at once and the second was never answered. One opening
  for all (Covers.ts openDb). OWED TO READERWEBOS: the code came from it.
- 1.0.8's log: "other file(s) read" was said of a book already shut (AudioBook.ts).
- SEEN HERE, against a stand-in for "documents" in Chrome: a new, empty reader with the
  copy there is paired, with its places and covers; the token not in the file; the newest
  file cut short - the other is taken; another key, or none - it begins anew.
- NOT KNOWN UNTIL THE TV: Tizen.md 9.

## Zip 10 (on top of zip 09): bookmarks

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md, src/Bedtime.ts,
MenuBox.ts, Page.ts, Servers.ts; NEW: src/Bookmarks.ts.
- THE OWNER 2026-12-29 01:18: "Bookmarks is one I had thought of as well, Bedtime are a special
  case". Bookmarks.ts: made on purpose, kept until removed; a book's, by its identity.
- The menu, after Contents: Add bookmark (the place where the menu was OPENED: the book plays
  on under it), Bookmarks (the book's order; the words there and the chapter, or an
  audiobook's chapter and time). OK goes there and plays; OK held: Go there, Remove.
  "Back to where I was" first, once one was gone to - until used, or the reader ends.
- Recall: OK held on one of Bedtime's keeps it as a bookmark. Bedtime's own menu is as it was.
- 200 to a book, then refused; none is ever thrown away.
- Servers.ts: the log says the first asking a server did not answer, and how long it was silent.
- OWED TO EPUBUNUM'S NOTES if he likes it: reader-menu.md, ui-design-3.md 6b.
- SEEN HERE in Chrome: all of it on a read-along book and an .m4b, a start later too; a
  server stopped for 22 s.

## Zip 11 (on top of zip 10): the book the TV went off in

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md, src/AudioBook.ts,
Library.ts, MenuBox.ts, Page.ts, main.ts; NEW: src/Resume.ts.
- THE OWNER 2026-12-29 08:44: "open that book at its place, paused, instead of stopping at the
  library". Resume.ts: the open book's identity is kept while it is open, crossed out by Back and
  by Exit. A start waits for it on the shelf (its server, or the stick, may take a while); a
  key pressed in the library first and it is let go.
- Opened by itself, it is written down again only after 10 s: a book that ended the reader
  would else be opened at every start.
- An install over an open book is the same to it: the book opens again.
- SEEN HERE in Chrome: read-along, .m4b, .mp3 files, from a server and from a stand-in stick; a
  server that answers late.
- Bedtime is not taken up again: a book opened is Normal (ui-design-3.md 6b, a).

## Zip 12 (on top of zip 11): a held OK that bounces

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, notes/Tizen.md, src/Ui.ts.
- THE OWNER 2026-12-29 09:45: "On HOLDING OK on cover the menu opens but once in a while it will
  bounce causing the book to open (the first menu option) - this [...] seems to happen on any
  menu once in a while". OK down within 500 ms of a HELD OK (500 ms or more) coming up is the
  same hold: not taken, and the log says how long the gap was.
- SEEN HERE in Chrome: gaps of 30, 150 and 350 ms opened the book in 1.0.8 and do not now; two
  quick presses are still two.
- NOT CURED: a bounce BEFORE the 0.6 s is a short press, and opens the book. Told of, then looked at.

## Zip 13 (on top of zip 12): the server is told what is heard

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md, src/MenuBox.ts,
Page.ts, Servers.ts; NEW: src/Playing.ts.
- WHY: the sound is fetched by /book pieces, minutes ahead; the PicoPanel (its 119) works out from
  them that a book plays, and cannot see a pause, a stop or a book's last minutes. THE OWNER
  2026-12-29 09:59: "Maybe we could send that info back to PicoPanel (or others)?"
- THE CALL, agreed with the PicoPanel's session through him: POST
  /playing?library=L&path=P&state=playing|paused|stopped, signed as the others (12b), no body. At a
  change and every 30 s while a book is open, playing or paused; `path` the file heard; "stopped" at
  Back, Exit, and an audiobook's end. One at a time, the newest word. Nothing waits for it.
- An error but 401, 409, 429, 503 or a 404 "no such book": the server does not know it - not asked
  again in that session. No answer: said again at the next 30 s.
- Never to the Public library, nor for a stick.
- SEEN HERE in Chrome: bookmanagerd 0.0.82 answers 404 and is asked once; a stand-in that takes it was
  told each step, each proof good.

## Zip 14 (on top of zip 13): the log does not give up

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, src/LogSend.ts, tools/logcatch.js.
- 2026-12-29, his 4 hours from the USB stick (1.0.13): the log stopped at 15:27:44 while the book played on
  into a later file. LogSend.ts gave up for good at the first 4 s without an answer. Why the computer did
  not answer is not known (text selected in PowerShell's window holds a program still: a guess).
- Now asked again every 30 s, and what was missed goes then; logcatch.js writes no line twice.
- SEEN HERE: the listener stopped for 40 s - the computer's file the same as the TV's log, line for line.

## Zip 15 (on top of zip 14): This book, and its Technical details

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md, src/Library.ts,
MenuBox.ts, Shelf.ts; NEW: src/Details.ts.
- THE OWNER 2026-12-29 20:28: "This Book -> Technical Details... It will list the filesize,
  filetype and location"; 20:38: "Add this to Tizen as well - in a while it will have options that
  use this". So a book's menu has This book >, a submenu, and that its one row for now.
- The page and its words are the Delphi reader's (its zip 861; Epubunum's ui-design-3.md 5):
  File type, File size, Location and Status - or Locations >, those that can be read now first.
- Shelf.copiesOf looks in every library, not only the one shown.
- HERE TWO EDITIONS ARE ONE BOOK, as on the shelf; the Delphi reader's page goes by the
  book's identity alone.
- NOT THERE: after a start with a server off, its books are on no shelf (the lists are not kept),
  so none can be asked where it is. The Delphi reader keeps them. His to say.
- SEEN HERE in Chrome: a book on two servers and a stick, one server off.

## Zip 16 (on top of zip 15): This book > Book details

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, app/css/reader.css, src/AudioBook.ts,
AudioFile.ts, Library.ts, MenuBox.ts; NEW: src/BookInfo.ts.
- THE OWNER 2026-12-29 20:56: "a Book Details option to about this book that lists authour, title,
  publication year and sysnopsis - possibly genre + anything else that's available"; 21:10: "these
  go into Samsung Tizen as well". The rows and words are the Delphi reader's (its zips 863, 864).
- BookInfo.ts: what the shelf knows at once, the rest read when the page opens, and kept nowhere.
  An EPUB: its package read again (packageInfo); an .m4b: its tags (AudioFile's `about`: ldes, else
  desc, else the comment). THE SYNOPSIS IS MADE PLAIN TEXT, never put in the page as markup; the log
  has its length only.
- LIMITS: an .mp3 book has no synopsis; one of many files no Length.
- SEEN HERE in Chrome, bookmanagerd 0.0.82: EPUB 3 and EPUB 2 packages, one that says nothing, an
  .m4b, a folder of .mp3; a synopsis of four pages, one of forty short lines; markup in it not run;
  the details coming while a value's text is open, and after the page is left; the server off.
- TO SEE on the TV: a real book's synopsis, how much of a page it fills.

## Zip 17 (on top of zip 16): the foot of a long text's pages stands still

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, app/css/reader.css, src/MenuBox.ts.
- THE OWNER 2026-12-29 21:30, of the Delphi reader's synopsis: "The footer keeps changine height +
  position - make them all same layout as 1st" (its zip 866). Here the whole box changed its height.
- With several pages the text's room is 16 lines on each (.boxtext.paged); a page holds 1200
  characters, not 1000. SEEN HERE in Chrome: the box and Next page at one place on every page.

## Zip 18 (on top of zip 17): a stick's books stay known when the TV renames the stick

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, src/Books.ts, Covers.ts, Servers.ts.
- THE LONG TEST, 1.0.14, 2026-12-29: a book from the stick played from 16:51 without a key; the TV
  went off 4 h after the last one. Its place kept: file 10 at 1466 s = 14419.6 s of the log (the
  whole of what was heard, 3:59:59). On again 23:13, the reader opened by hand (the TV does not):
  the book opened at that place, paused (zip 11 SEEN); play: sound after 1.5 s.
- THE STICK WAS removable_sda1 AND CAME BACK AS removable_sdb1. The details, the covers and when a
  book came were kept under that name: 24 books read again (10.9 s), 23 covers made again.
  Servers.ts keyId: "stick-any" for every stick; Books.ts adds the size and date. Once more they are
  read at the first start of this version. Places and bookmarks were never under that name.
- ALSO THERE: missed checks of "Pi5" and "PicoPanel-c91c" in the same minutes, the computer's log
  with them (3944 - 3945 s, 13040 - 13045 s) - three machines at once; the cause NOT KNOWN.

## Zip 19 (on top of zip 18): developer mode, and Forget everything

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md, src/Covers.ts, Keep.ts,
MenuBox.ts, Tv.ts, main.ts; NEW: src/Forget.ts.
- THE OWNER 2026-12-30 06:40: "There's no debug menu yet - we need a Forget Everything for testing via
  Debug"; 06:41: "Debug mode must be enabled to show Forget Everything - Enable Debug by 7x OK in About".
- The Delphi reader's (Epubunum's ui-design-3.md 6): About's Build, 7 times, on; 7 more, off; the foot counts from
  the 3rd. Kept ("readerDebug"). With it on, the LIBRARY'S Settings end with Forget everything; Cancel is chosen first.
- Forget.ts: a mark is written, the page begins anew, and that start forgets before anything is read: Keep.ts's copy
  in "documents", the covers' database, the storage - the mark with it, last. That start takes nothing back
  from the copy, even when it could not be deleted. Developer mode goes too, as in the Delphi reader.
- NOT AS THERE: the reader is not ended, its page is loaded again; one that is not in 8 s ends the reader.
- A NEW THING KEPT ANYWHERE ELSE must be added to Forget.ts.
- A server is told nothing: this reader's old pairing stays in its list (no call for it: fpcBookManager's notes/unpair.md).
- SEEN HERE in Chrome, against a stand-in for the TV's files: a pairing, bookmarks, theme and covers gone, a new
  id, Public shown; an install after it brings the new id and no old pairing; the store's package; a TV that
  refuses to delete the folder, has not the call, or refuses the writing.
- NOT KNOWN UNTIL THE TV: that the page loads again there; deleteDirectory on "documents" (Tizen.md 9).

## Zip 20 (on top of zip 19): the panel looks by itself; one file refused is that file alone

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, notes/Tizen.md, src/Feed.ts, LinkPanel.ts,
Mp3.ts, Mp4.ts, Servers.ts, Sound.ts.
- THE OWNER 2026-12-30 07:06: "Do 20", of what was offered: the two Zeros were missing at 06:36, for no look
  begins by itself while the known servers answer.
- THE LOOK: Private library opened begins one, unless one began in the last minute (Servers.lookForPanel).
- 1.0.18's LOG, 06:49 (933.006): "The Colour of Magic", an .m4b on the stick, "the player did not take a piece", 40 s after
  another was fed. WHY IS NOT KNOWN. No "its index is here" came before it, as it did for the other: so
  probably the description was refused, not the sound - a guess. EVERY LATER .m4b was then played by its address, its whole
  index fetched first (11 - 16 s from a panel).
- NOW (Sound.ts): the file refused is marked, and the one behind which it was given; its kind only after three
  files of it with none ever heard. The log says what the sound is, what the player was given, and the
  element's own reason, whole (it was lost: the address was taken away before it was read - Feed's WHY_MS).
- FOUND HERE: refused after the first seek, the file was given by its address and STAYED PAUSED: an element in error says
  that it is paused. Sound.asked.
- SEEN HERE in Chrome, its own player refusing broken pieces: at the description, at a piece, while prepared and
  paused; the next book fed; a player that takes none; three .mp3 files joined; the panel's look with a known server
  answering and a new one there; opened again at once, no second look; zip 19's tests.
- NOT KNOWN UNTIL THE TV: the reason it gives.

## Zip 21 (on top of zip 20): an .m4b whose decoder's setup says more than it holds

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, notes/Tizen.md, src/Mp4.ts.
- 1.0.20's LOG, 2026-12-30 07:21, "The Colour of Magic": "CHUNK_DEMUXER_ERROR_APPEND_FAILED ... stream parsing failed", given the
  description; its setup is 1212, a usual one 1210. The bit more says that a core coder's delay, 14 bits, follows: the
  setup ends there. The engine reads past its end and gives up.
- Mp4.kindOf clears that bit in the description given, when the 14 bits are not there. A file with them is left as it is.
- SEEN HERE in Chrome: a made .m4b with that one bit changed, the setup 2 bytes long: refused by 1.0.20 with the same words
  and the same 596 bytes; fed now, at its place too. 1210, and 5-byte setups with and without the bit: as before.
- Which other books have it is not known: the log says "put right as" of each when it is opened.
- NOT KNOWN UNTIL THE TV: that book fed there.

## Zip 22 (on top of zip 21): a test - the reader's own row on the TV's home screen, and a 16:9 icon

NO PACKAGE CHANGE. Files: CLAUDE.md, app/config.xml, notes/Tizen.md, src/MenuBox.ts, Tv.ts, main.ts, tools/check.js,
make_icons.py, tv.js; NEW: src/HomeRow.ts, app/service/service.js, app/icon-wide.png.
- THE OWNER 2026-12-30 08:30: "Tizen has something like Apple's TopShelf"; 09:11: "if you're on the home screen you get your
  own row(s) - not been able to put our icon on the home screen properly though"; 09:20: 16:9 icons "used for recents and
  other lists"; 09:22 "yes" to this test. Tizen.md 6 and 11.
- THE ICON: icon.png first, as it was; icon-wide.png, 1920 x 1080, opaque, second. A guess that the TV looks for one.
- THE ROW, in developer mode alone: Settings, Home screen row - the web's picture, the TV's own, or both (a picture that
  cannot be had may spoil the row). Nothing is sent by itself. A tile chosen: a box says which.
- service.js is the package's second program: started by the page with the row, it gives it to the TV, answers how it went, ends.
  Samsung starts it every ten minutes too: it then does nothing.
- SEEN HERE: service.js under Node with stand-ins; the page in Chrome with it: taken, refused, no such call, not started; a tile
  that starts the reader, and one while it runs; the tests of 19 to 21.
- NOT KNOWN UNTIL THE TV: whether a package with a second program and two icons installs, and all of the row.
- IF IT STAYS A TEST: config.xml's last part, service.js, HomeRow.ts and its row in Settings come out again.

## Zip 23 (on top of zip 22): a pairing's code by the arrows; the home screen's test taken out

NO PACKAGE CHANGE. Files: CLAUDE.md, README.md, app/config.xml, app/css/reader.css, notes/Tizen.md, src/LinkPanel.ts, MenuBox.ts,
PadBox.ts, Tv.ts, main.ts, tools/check.js, make_icons.py, tv.js; GONE (to be deleted by hand): app/icon-wide.png,
app/service/, src/HomeRow.ts.
- THE OWNER 2026-12-30 10:34: "No luck - remove the test. The code entry MAY cause issues on remotes with no numeric keys so accept
  numerics as well as Up/Down/Left/Right as done in other Readers / Panels".
- THE TEST IS OUT, all of it: those files are zip 21's again but for the version. What was learnt: Tizen.md 6 and 11.
- THE CODE (PadBox.ts): the Delphi reader's six cells (Epubunum's ui-design-3.md 5) in place of a pad of keys on the screen:
  Left / Right the cell, Up / Down its number, OK Pair, Back leaves; number keys type and go on. A wrong code:
  said in the hint's place, the numbers kept. OK is Pair, as there; the panels' OK goes on to the next, for they have four buttons.
- NOT AS THERE: OK before any number was changed sends nothing (a wrong code counts: five end it).
- "Turn on "Pair by code" on its panel": the row's name since fpcBookManager 84; its admin program is gone since 83.
- SEEN HERE in Chrome: a code by the four arrows alone, by number keys, wrong and put right, five wrong, the pointer, the wheel.
- NOT KNOWN UNTIL THE TV: a remote without number keys.

Last number used: 23
