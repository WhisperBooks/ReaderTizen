# Tizen on Samsung's TVs - what the reader stands on

Read 2026-12-28 on Samsung's pages unless a line says otherwise. TO SEE =
only the owner's TV can say. SEEN = his TV's log of 2026-12-28 (1.0.1): a
UE24F6000FKXXU, Tizen 8.0, Chromium 108.0.5359.1, firmware
T-RSSFDDEUC-1610.0, WiFi. The computer's side is notes/Toolchain.md.

## 1. The engine

An app is a web page in a package (.wgt), run by the TV's own Chromium,
which is never updated:

| Tizen | TVs of | Chromium |
|---|---|---|
| 10.0 | 2026 | 130 |
| 9.0 | 2025 | 120 |
| 8.0 | 2024 | 108 |
| 7.0 | 2023 | 94 |
| 6.5 | 2022 | 85 |
| 6.0 | 2021 | 76 |
| 5.5 | 2020 | 69 |

(Epubunum's OtherPlatforms 4, from Samsung's "Web Engine Specifications".
BY THE TV, NOT THE YEAR: his F6000, a 2025 set there, has Tizen 8.0. The page
is 1920 x 1080 on it, SEEN.
Third parties report older TVs given a newer Tizen: the log's "engine:" is
the truth.) The reader is built for Chromium 68, ReaderWebOS's floor, so
config.xml asks for Tizen 5.5.

## 2. config.xml

| Line | Why |
|---|---|
| `tizen:application` id, package | `epubunumtv.reader`, ours for now. Seller Office gives an app its own: changed once, before publishing |
| `required_version="5.5"` | 1 above |
| `access origin="*"` and `privilege/internet` | Without them the TV blocks every address. `*`: a server's address is not known beforehand |
| `privilege/tv.inputdevice` | The keys a page is not given by itself (3) |
| `privilege/network.public` | The TV's address: "Look on this network" starts from it |
| `privilege/productinfo` | The model, for the log and About |
| `background-support="disable"` | Left for another app, the reader stops: it pauses, and stays paused |

| `privilege/filesystem.read`, `filesystem.write`, `externalstorage` | A USB stick (8); `write` because Samsung's page wants it for hearing that a stick comes - nothing is written |

All seven privileges are PUBLIC ones (the last three: tizen.org/privilege, read
2026-12-28): no partner certificate. The version is
three numbers, 0 - 255, 0 - 255, 0 - 65535.

## 3. The remote

Given by themselves: the arrows 37 - 40, OK 13, Back 10009. Registered by
Tv.takeKeys (registering a key takes it from the TV while the reader is
open): MediaPlayPause 10252, MediaPlay 415, MediaPause 19, MediaStop 413,
ChannelUp 427, ChannelDown 428, the digits 48 - 57. The volume and Home stay
the TV's. Back HELD is the TV's Exit: it ends the app at once.

- Play / Pause: plays, pauses. Channel up / down: in the library two rows,
  on a page the chapter before / after.
- Back in the library asks "Exit epubunum?" - Samsung's Return key policy:
  from the home page it must show a popup, and only Yes ends the app.
- SEEN: all 16 keys registered; the arrows, OK and digits came; a held arrow
  repeats; Play / Pause and the channel key work (1.0.2, his word). OK held on
  a cover opens its menu, OK held in Bedtime the page's (1.0.11).
- OK HELD BOUNCES, once in a while (1.0.11, his word and the log: a cover's menu, and 0.54 s
  later its first row chosen): taken as one hold since zip 12 (Ui.ts, BOUNCE_MS). TO SEE:
  the log's "OK down again N ms after a hold", and whether 500 ms is enough.

## 4. The cross-origin rule - NOT HELD ON THE OWNER'S TV

SEEN: bookmanagerd 0.0.74 and 0.0.81 and a PicoPanel of 117, none of which
sends the headers, were found; the panel was paired and proved, its signed
calls (headers of their own) answered. No server needs a change. The rest of
this section is for a TV that says otherwise.

The page asks servers on the network, another origin each. bookmanagerd and
PicoPanel answer no cross-origin headers, and refuse the question a browser
asks first (OPTIONS). The owner's LG does not hold an app to the rule.
Samsung's pages do not say of a packaged app; third parties differ: one
measured none asked on a 2023 TV with `access origin="*"`, others give
their servers the headers.

THE READER FINDS OUT BY ITSELF: an address that gave a look nothing is
asked once more without reading the answer. "look: SOMETHING ANSWERS AT ...
AND THE READER MAY NOT READ IT" = the rule holds here, and the servers need
Epubunum's OtherPlatforms 6 (the headers, and OPTIONS answered) - a
delivery of fpcBookManager's and of PicoPanel's. "servers: found ..." = it
does not. The Public library sends the headers: it reads either way.

## 5. The sound and the screen

- One `<audio>` element plays plain http from /slice, SEEN. TO SEE: how finely
  its clock moves (LG's: 0.2 s steps - the reader reckons between them).
- THE FIRST SOUND OF A LONG BOOK IS SLOW, SEEN: Chamber of Secrets, one .m4b of
  493.6 MB and 9 hours, from a PicoPanel at two bars of WiFi, the TV on WiFi too:
  the index here after 11.3 s, the first sound after 13.4 s; after the panel
  had been away 16.0 and 16.8 s. The player fetches the whole index (a size for
  every 1/43 s of sound: 5.4 MB for 9 hours) before it plays.
- SO A LONG SOUND IS FED (zip 03; src/Feed.ts, src/Mp4.ts): an index of 256 KB or
  more is not left to the player. The reader reads the few KB of it that say where
  the wanted place lies, then the sound, and gives it by MediaSource, 300 s ahead.
  In Chrome over a link of 500 KB/s, a 9 hour book: 33.3 s to the first sound by its
  address, 0.6 s fed. A TV that refuses, says an error, or gives no sound in 8 s has
  the file's address as before ("this TV is not to be fed").
- FED, SEEN (1.0.3, 2026-12-28 15:24, the same book from the same panel): the first
  sound 3.5 s after the address (13.4 before), 2.6 s at the second opening. The
  index is 5.9 MB, at the file's END; looking at it took 2 s of them, each time -
  since zip 04 it is kept between openings. The first piece came after 1.0 and
  0.4 s. Sentences and paragraphs stepped: 0.05 to 0.4 s. 0.8x to 1.2x; over 13
  minutes on into the next chapter; the player never said that it is full. His word:
  very quick, the word in step with the voice.
- ONE .m4b REFUSED, SEEN (1.0.18, 2026-12-30): "The player did not take a piece", an index of 4.8 MB, 28703 s, 40 s after
  one of 7.9 MB was fed. THE CAUSE, by 1.0.20's log: its decoder's
  setup is 1212, a bit that promises 14 more which are not there; put right since zip 21 (Mp4.ts). By its address the TV plays it.
- AN AUDIOBOOK of 26 .mp3 files, SEEN (1.0.4, 2026-12-28 17:13 - 21:13, from a
  PicoPanel at two bars, each file by its address): the first sound after 2.0 s;
  four hours, ten files, no break within one. THE SILENCE between two files: 0.8 to
  3.1 s, 1.6 on average. TO SEE: the .m4b of an audiobook.
- SO THE FILES ARE FED, ONE BEHIND THE OTHER (zip 05; Feed.ts, Mp3.ts): MediaSource
  with audio/mpeg, whose pieces have no times of their own. In Chrome the clock
  stands still for 9 ms at a join, over a slow link too. SEEN (1.0.6, 2026-12-28
  23:28): the TV takes audio/mpeg so; three joins, "no noticeable gaps" (his word);
  the first sound after 2.1 s. An .m4b of 10 hours: 1.3 s.
- THE ELEMENT TAKES NO SEEK PAST ITS DURATION, and a source's grows only with what it
  is given: Right held in a file that had gone on behind another ran past that, the
  element said "ended", and the box said that the panel had gone (1.0.6, twice).
  Since zip 07 the duration is set to the file's own end at the join (Feed.reach).
- The second piece came too late once (1.0.6: a stop of 0.8 s at 4 s): pieces of 4, 8,
  16, then 20 s since zip 07.
- A place in an .mp3 is reckoned: true to 0.03 s at an even rate; at a changing one by
  its header's hundred marks (4 s out in a made file that changes as much as it can).
- THE TV FETCHES FAR AHEAD, SEEN: the panel's plug pulled with some 66 s played,
  the sound went on to 461 s - some 6.5 minutes, 6 MB. Then "stalled",
  "waiting", the clock still; no error. The box came 3 s later, the place kept,
  and Carry on read on from it once the panel was back.
- THE SPEED is the element's playbackRate, the pitch kept; Samsung's page
  "Playback Using Audio Elements" has it at 0.5 and 2. HEARD at other speeds
  on his TV (1.0.2, his word); the LG plays every speed but 1 silent.
- THE SCREEN SAVER is held off while a book plays
  (webapis.appcommon.setScreenSaver), given back 5 s after it stops. No
  privilege is wanted. SEEN: the TV took both. The TV's own setting is
  "after 2 hours with a still image" (his word), and a page being read is not still.
  Four hours of an audiobook: it did not come (its bar and times move, so that is
  no proof of the call).
- AUTO POWER OFF, SEEN (1.0.4): the TV went off 4 h 0 min 3 s after the last key, a
  book playing. Samsung's support page: off "if the TV buttons and remote control are
  not used for a set period"; the setting has Off, 4, 6 and 8 hours (his word).
  Holding off the screen saver does not stop it, and no call for it was found
  (looked for 2026-12-28).
- OFF AND ON AGAIN, SEEN: the page is told "hidden" and pauses, and is ALIVE when the
  app is opened again (its log runs on), the book there and paused. THE OK that opened
  it from the TV's own screen came to the reader too, 3.8 s before "shown again", and
  opened the menu: keys are not taken while hidden (zip 05, Ui.ts).
- SEEN AGAIN (1.0.10, 2026-12-29): off 3 h 59 min 59 s after the last key, a PicoPanel's
  27 .mp3 files played till then without a break; the place kept to the second. BUT THE
  READER WAS NOT ALIVE when the TV was put on 2 h 31 min later: a new start, its splash
  and all. (After 11.5 minutes off it was.) Nothing in the log says when the TV ended
  it, or why. So since zip 11 a new start opens the book that was open, paused (Resume.ts).
- WHAT A SERVER CAN COUNT ON when it is told what is heard (Playing.ts): the page does not
  play hidden (it pauses, and says so as it goes); once hidden or off nothing more may come,
  "stopped" least of all. So a server forgets a reader that has been silent. TO SEE: that
  the "paused" of a TV going off gets out.
- THE ELEMENT KEEPS AN OLD ADDRESS (the PicoPanel's log of the same evening): the
  session had lapsed (600 s without a call), the paused element asked for more by the
  old /slice address and was refused, 401. Since zip 05 a paused sound is given its
  new address at the same place (Sound.renew; SEEN: off for 11.5 minutes, back paused at
  the same place with no menu, Play went on); one that is fed asks by the
  reader's own calls and needs none.

## 6. The icon

SEEN: the app pinned to Home, its icon BLANK (1.0.1: 117 x 117, RGB - the size
Samsung's design Q&A has for an app being tried). Samsung's pages say no more of
it. Zip 02: 512 x 512, square, RGBA, as jellyfin-tizen's own icon.png is (looked
at); another app's notes say 117 x 117 without alpha did not show and the
launcher wants a square of 512 (edivad1999/nightjar-tizen pull 26). STILL BLANK
on Home with it (1.0.2); it starts the reader all the same. Another sideloaded
app's tile is blank from its first opening until the TV is restarted
(Moonfin-Client/Smart-TV issue 859). SEEN (1.0.3, his word): the icon is right IN
APPS, blank only when added to Home. Left so: a store app has its own, uploaded:
Samsung's "App Icons and Screenshots" has a 1920 x 1080 one (two layers) and a 512 x 423 one, both given in Seller Office. The
owner sees 16:9 ones on Home (2026-12-30). TRIED (zip 22): such a one as a second <icon> in the package - "No luck". So a
matter for the store.

## 7. The store - later

Seller Office wants: 1920 x 1080 and 512 x 423 icons (PNG, 300 KB),
screenshots 1920 x 1080 (JPG, 500 KB), a package signed by the author
certificate that will sign every update. The rest of its rules: TO READ.

## Sources

developer.samsung.com/smarttv: Configuring Web Applications; Remote
Control; User Interaction Q&A; Terminating Applications; Setting
Screensaver; AppCommon, Network and ProductInfo APIs; Networking and
Connectivity Q&A; Playback Using Audio Elements; App Icons and Screenshots.
The cross-origin rule, third parties: Artic0din/Auger-Tizen issue 6 (none
asked), nicklongmore86/jellypass pull 107 and others (headers given).

## 8. A USB stick in the TV

Read 2026-12-28: Samsung's "Handling USB Storages" and "Filesystem API";
docs.tizen.org's Filesystem API for TV 5.5.

- `tizen.filesystem.listStorages`: a stick is EXTERNAL, "removable_..."; its paths
  begin with that label. `listDirectory`, `isDirectory`, `openFile(path, "r")` with
  seek and read, `toURI`. `addStorageStateChangeListener` says when one comes or goes.
- externalstorage is a "privacy" privilege: the user may be asked (`tizen.ppm`).
- THE FORMAT: a Samsung manual for a newer set says FAT, exFAT and NTFS; an older support
  page says exFAT only for QLED and SUHD sets. The owner's stick is 64 GB, exFAT.
- SEEN (1.0.6, 2026-12-28 23:24, that stick; zip 06's look, taken out in 07): it is
  "removable_sda1", EXTERNAL, MOUNTED; exFAT is read; nobody is asked for leave (no
  `tizen.ppm`). 355 names in 25 folders listed in 0.3 s. toURI gives
  file:///opt/media/USBDriveA1/...
- HOW FAST: 16 pieces of 1 MB through a FileHandle 1.4 to 2.0 MB/s (a book wants 0.02);
  16 KB anywhere 11 to 52 ms - quicker than a panel's. A book opened in 0.1 to 0.2 s.
- BY ITS ADDRESS the player takes a file: a 623 MB .m4b after 6.0 s, a small .mp3 0.8 s.
  A page's own call with a Range gets just that: 1000 bytes in 9 to 31 ms.
- The stick is REMOVED and MOUNTED again when the TV has been off.
- So a stick's books can be read by the reader's own readers and fed as a panel's are.
- THE LIBRARY USB (zip 08; Stick.ts, Servers.ts): a folder's files with their sizes by the
  older call, `resolve(path)` then `listFiles` (deprecated since 5.0: the newer
  `listDirectory` gives names alone). SEEN (1.0.8, 2026-12-29): this TV has it; 322 book
  files among 355 names in 25 folders, with their sizes, in 2.6 s; 25 books read in 2.3 s;
  the first sound 0.5 to 2.0 s after it was asked for, .mp3 files joined, an .epub fed.
- Where a book's sound lies inside an .epub there is no address for it: it is fed, or -
  a kind the player takes no pieces of - read whole first.
- THE TV'S OWN USB BROWSER comes up when a new stick is put in (the owner, 2026-12-29
  00:24; not for one it has had). TO SEE: whether it comes over the reader too - which
  would then be hidden, and pause.

## 9. What outlasts an install

Read 2026-12-29: Samsung's "Managing File Operations".

- What is in the virtual root "documents" is kept when the application is uninstalled; "wgt-private"
  is taken away with it. (An install over the reader is an uninstall: Toolchain.md.) The page's
  localStorage and IndexedDB go: SEEN, a new id in each install's log.
- The privileges are filesystem.read and filesystem.write - in config.xml since zip 06.
- "documents" is INTERNAL, MOUNTED on the owner's TV (seen 2026-12-28).
- WHAT IS WRITTEN (zip 09, Keep.ts; `npm run tv`'s package alone): documents/epubunum-dev/
  state-0.json and state-1.json in turn, and covers/. Other applications may read
  "documents": the pairings are enciphered.
- SEEN (1.0.9, 2026-12-29 01:22): it is written there and is there after the next install; the
  reader came up paired, 82 covers from the copy, nothing scanned. 44 kB written in 18 ms.
- IT IS DELETED by Forget everything (zip 19): `deleteDirectory(path, recursive, ...)`, since Tizen 5.0, privilege
  filesystem.write, a path like "documents/foo_dir" (Samsung's Filesystem API page, read 2026-12-30). SEEN (1.0.19): deleted
  in 0.2 s, and `location.reload()` begins the page anew.
- TO SEE, for the store: whether a store's update takes what is kept away as well.

## 10. A stick's file system

- exFAT: SEEN (his 64 GB stick, since 1.0.6). FAT32: SEEN (1.0.18, 2026-12-30): 229 book files among 266 names in 29 folders
  listed in 2.0 s, 41 books read in 21 s, an .m4b's first sound after 2.3 s.
- NTFS: SEEN (1.0.21, 2026-12-30): 36.5 GB, "removable_sdb1": 522 book files among 569 names in 39 folders listed in 3.5 and
  4.7 s; 68 books read in 5.1 s; an .m4b of 14 hours after 1.9 s, stepped to 520 s; .mp3 files joined. So an application
  reads all three. Its covers found again from another stick's (zip 18's keys).
- Names are listed at some 8 ms each: 20,000 (Stick.ts NAMES_MOST; it stops there without a word) are some 3 minutes.
- What was read of NTFS before: Samsung's e-Manual (the S90D's, a 2024 TV, p. 188; read by a search on manualslib.com
  2026-12-29): "The TV supports the FAT, exFAT and NTFS file systems" - said of its own player;
  an application's files: TO SEE. The same page: 1,000 files to a folder in its list, and past
  8,000 files and folders some may not be reached.

## 11. The reader's own row on the home screen: tried, and not to be had now

TRIED (zip 22, 1.0.22, 2026-12-30; it is in that push): the owner's word is "No luck"; his log ends before a row was sent, so what the
TV answers is not known. Taken out in zip 23. To be tried again, perhaps, once the reader is in the store.

Read 2026-12-30: Samsung's "Smart Hub Preview", "Implementing Public Preview", "Implementing Personal Preview", their Q&A, the
Preview and Application API pages.

- Tiles over an application's icon in the launcher, each with a text of its own that the application is opened with. One page
  says 2016 to 2021's TVs, another all since 2016. THE OWNER'S TV shows such rows (his word, 2026-12-30).
- PERSONAL: a program in the background (config.xml's tizen:service, Node.js), started by the page and every ten minutes by the TV,
  calls webapis.preview.setPreviewData(JSON) and ends (5 minutes at most). Ten minutes between two.
- A TILE: title, subtitle, image_url, image_ratio (16by9, 4by3, 1by1, 2by3), action_data, is_playable. The picture PNG or JPG, 360 KB at
  most, 250 px high at least. A file of the TV's as image_url: not said - TO SEE.
- CHOSEN: getRequestedAppControl's data has PAYLOAD, a JSON whose "values" is action_data; "appcontrol" is the event while it runs.
- NOT for what was installed from a USB drive (2017 on). Installed over the network: not said. Jellyfin's users (its issue 318): it
  "seemed to work" on Tizen 8; on 9 for some. Another project: a 2025 TV took the row and showed nothing.
- "CONTINUE WATCHING" on Home: Samsung has no call for it that anyone found (dougiefresh49/comic-reader issue 979).
- The privilege application.launch, for starting the second program: not found on the pages read; Tizen's name for it.
