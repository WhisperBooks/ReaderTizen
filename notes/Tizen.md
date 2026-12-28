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

All four privileges are PUBLIC ones: no partner certificate. The version is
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
  repeats; Play / Pause and the channel key work (1.0.2, his word). TO SEE: OK
  held on a cover.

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
- AN AUDIOBOOK (zip 04). TO SEE on the TV: the .m4b's first sound (fed as above);
  whether an .mp3, given by its address, starts quickly and seeks truly; HOW LONG
  THE SILENCE between two .mp3 files is (one element: the next file is asked for
  when the last has ended; in Chrome 0.01 s from a near server, 2 - 6 s over a link
  slower than his panel's). If it is long: MediaSource takes audio/mpeg in Chrome, so
  the next file could be fed ahead.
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

## 6. The icon

SEEN: the app pinned to Home, its icon BLANK (1.0.1: 117 x 117, RGB - the size
Samsung's design Q&A has for an app being tried). Samsung's pages say no more of
it. Zip 02: 512 x 512, square, RGBA, as jellyfin-tizen's own icon.png is (looked
at); another app's notes say 117 x 117 without alpha did not show and the
launcher wants a square of 512 (edivad1999/nightjar-tizen pull 26). STILL BLANK
on Home with it (1.0.2); it starts the reader all the same. Another sideloaded
app's tile is blank from its first opening until the TV is restarted
(Moonfin-Client/Smart-TV issue 859). SEEN (1.0.3, his word): the icon is right IN
APPS, blank only when added to Home. Left so: a store app has its own, uploaded.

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
