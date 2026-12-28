# Tizen on Samsung's TVs - what the reader stands on

Read 2026-12-28 on Samsung's pages unless a line says otherwise. TO SEE =
only the owner's TV can say. NO TV HAS RUN THE READER YET. The computer's
side is notes/Toolchain.md.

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
- TO SEE: what this remote sends (the log says each key once); whether a
  held OK repeats, and its "up" comes.

## 4. The cross-origin rule - THE FIRST THING TO LOOK FOR IN THE LOG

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

- One `<audio>` element. TO SEE: that it plays plain http from /slice, how
  long to the first sound, how finely its clock moves (LG's: 0.2 s steps -
  the reader reckons between them).
- THE SPEED is the element's playbackRate, the pitch kept; Samsung's page
  "Playback Using Audio Elements" has it at 0.5 and 2. TO HEAR: the LG plays
  every speed but 1 silent.
- THE SCREEN SAVER is held off while a book plays
  (webapis.appcommon.setScreenSaver), given back 5 s after it stops. No
  privilege is wanted.

## 6. The store - later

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
