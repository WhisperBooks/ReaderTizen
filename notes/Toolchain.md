# The toolchain - a computer and a Samsung TV, set up once

From nothing to `npm run tv` putting the reader on the TV and showing its
log. Written 2026-12-28 from Samsung's own pages (Sources, at the end);
SEEN on the owner's Windows PC and TV, 2026-12-28: signed, installed, started,
its log here, at the first try. A third party's word is marked so.

In short:

| | What | Section |
|---|---|---|
| 1 | Node.js, and this repository's packages | 1 |
| 2 | Samsung's Tizen SDK, by its VS Code extension | 2 |
| 3 | The TV in Developer Mode, and its DUID | 3 |
| 4 | A SAMSUNG certificate profile that names the TV | 4 |
| 5 | `npm run tv -- TV-ADDRESS` | 5 |

TIZEN STUDIO IS NOT INSTALLED. Samsung's page: "deprecated and no longer
supported". Most guides on the web still begin with it, and so do some of
Samsung's own TV pages.

## 1. Node.js

As for ReaderWebOS: Node.js 20 or later with npm. On Windows, where it is
not there already:

    winget install OpenJS.NodeJS.22

and a NEW terminal. "running scripts is disabled on this system" in
PowerShell: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, once.
Then, in this repository:

    npm install
    npm run check

It ends with "all right". Nothing of Samsung's is needed for that.

## 2. Samsung's SDK

It is three programs this repository calls: `tz` (signs, installs, starts),
`sdb` (reaches the TV), and the Certificate Manager (section 4). The VS
Code extension brings all of them. Windows 10 64-bit, macOS (Intel, by
Samsung's table), Ubuntu; 6 GB of disk.

1. Visual Studio Code, if it is not there: `winget install
   Microsoft.VisualStudioCode`.
2. In VS Code: Extensions, search **Tizen**, install **Tizen Extension**
   (Samsung's).
3. The **Tizen** icon in the bar at the left; it asks for a **Tizen SDK
   path**: **Use default path**. It then downloads - its progress is in the
   Output panel. The default path:

   | | |
   |---|---|
   | Windows | `C:\Users\NAME\.tizen-extension-platform` |
   | macOS | `/Users/NAME/.tizen-extension-platform` |
   | Linux | `/home/NAME/.tizen-extension-platform` |

VS Code is wanted for sections 2 and 4 only: the reader is built and put on
the TV from a terminal. `npm run ...` finds the SDK in that folder by
itself, and in a folder of your own choosing by the extension's own note of
it (`.tizen.path.config` in the home folder). Not found: say where, in the
same terminal -

    $env:TIZEN_SDK = "D:\TizenSDK"      (PowerShell)
    export TIZEN_SDK=/path/to/sdk       (macOS, Linux)

Without VS Code (a build machine): Samsung's command line installer, from
samsungtizenos.com/tools-download. Its folder is looked in too.

NOT NEEDED, as far as Samsung's pages tell: the TV emulator, the TV
simulator and the "TV" platform packages (Package Manager, Advanced SDK
Installation) - this repository makes its package itself.

## 3. The TV

The TV and the computer on the same network.

1. The computer's address: `ipconfig` (Windows), `ipconfig getifaddr en0`
   (macOS). The one of the network the TV is on.
2. On the TV: Home, **Apps**, down to **App Settings**. There type
   **1 2 3 4 5** - a remote without digits: its 123 key shows them on the
   screen. A box, **Developer mode**, opens.
3. **On**, the COMPUTER's address, OK.
4. Start the TV again: hold the remote's power key until it goes off and
   comes back (standby is not enough). Apps then says "Develop mode" at its top.
5. The TV's own address: Settings, All Settings, Connection, Network,
   Network Status, IP Settings.
6. The TV's DUID - the name its certificate must hold:

       npm run duid -- TV-ADDRESS

   (or on the TV: Settings, Support, About This TV / Contact Samsung,
   Unique Device ID). The address is remembered from here on.

THE TV LETS IN ONE COMPUTER, BY ITS ADDRESS. A computer given another
address by the router is refused until 2 - 4 are done again: give it a
fixed one in the router.

## 4. The certificate

A TV installs only what is signed with a SAMSUNG certificate that names
that TV. (A "Tizen" one is made just as easily, and refused.) It is a
PROFILE of two: the AUTHOR's - who made the app - and the DISTRIBUTOR's -
which TVs may have it, by DUID. A Samsung account is wanted.

1. VS Code, the Tizen icon, Baseline Tools, **Certificate Manager**,
   **Create a new Certificate**.
2. Profile name `epubunum`; type **Samsung** - and TV, where it asks for a
   kind of device.
3. Author: a new one; a name and a password; sign in with the Samsung
   account where it asks.
4. Distributor: a new one; privilege **Public** (the reader's four
   privileges are all public); the DUID of section 3 in its list.
5. The profile made the ACTIVE one.

KEEP THE AUTHOR CERTIFICATE AND ITS PASSWORD SOMEWHERE SAFE, outside this
repository. An update signed by another author is another app to Samsung: a
published reader could never be updated again. No certificate and no
password is ever put into the repository (.gitignore names their files).

ANOTHER TV: a new distributor certificate with every TV's DUID in it, THE
SAME author certificate.

## 5. The reader on the TV

    npm run tv -- TV-ADDRESS

builds, packages, signs, installs, starts the reader and shows its log
here; the log is in `reader.txt` too. After the first time: `npm run tv`. A
profile that is not the active one: `npm run tv -- TV-ADDRESS PROFILE`,
once. It ends when the reader is left by its menu's Exit, or by Ctrl+C.

WINDOWS ASKS ONCE whether Node.js may be reached from the network: yes, on
private networks - the TV sends the log to port 8099 here.

The package for the store, or for somebody else's TV (its DUID in the
certificate):

    npm run pack

`build/epubunum-1.0.N.wgt`. It sends no log anywhere.

WHAT IT SAYS WHEN ALL IS WELL (seen) includes two lines that look like
trouble: "Your data are to be sent over an unencrypted connection" (sdb's, at
each install) and "Failed open device: Operation not permitted" (tz run's, just
before "successfully launched").

AN INSTALL TAKES AWAY WHAT THE READER KEPT, as far as seen: Samsung's page says
that installing over an app uninstalls the old one, and the second start of
2026-12-28 had a new id and no servers. After `npm run tv` the servers are
paired again. (A start without an install keeps the pairing: 1.0.2, his word.)

SINCE ZIP 09 `npm run tv` KEEPS IT OVER AN INSTALL: the reader writes a copy to the TV's
"documents" (Tizen.md 9), its pairings enciphered by a key that `npm run tv` makes once,
keeps in build/tv.json (not tracked) and puts in the package. To begin anew: take
`"keep"` out of build/tv.json, or delete that file (then the TV's address is
given again). Another computer has another key, and begins anew too. The
package of `npm run pack` has no key and keeps no copy.

### Looking inside, while it runs

Chrome 77 or later on the computer is wanted. The TV's page in Chrome's own
tools, by the SDK's `tz` (in the SDK's folder, under `tools/tizen-core`):

    tz run -d -e TV-ADDRESS:26101 -p epubunumtv

(not tried; `npm run tv`'s log is the usual way).

## 6. When it does not go

| It says | It is |
|---|---|
| Samsung's SDK was not found | Section 2; the places looked in are listed under it |
| no TV answers at ...:26101 | Developer mode off, the TV not started again after it (3.4), another network, or the TV off |
| the TV answers but is "offline" / "unauthorized" | The address in the TV's Developer mode is not this computer's (3.3), or the TV not started again |
| Not signed | No profile is active, or its name is another (4.5) |
| install: error 1010, or a certificate in the words | A Tizen profile, not a Samsung one; or this TV's DUID is not in it (4.4) |
| install: "Author certificate not match" | The reader there was signed by another author: remove it on the TV (Apps, App Settings), install again. What it kept goes with it |
| Installed but not started | Start epubunum on the TV, in Apps |
| It runs, and no log comes | The firewall (section 5); or the computer has another address since: `npm run tv` again |
| No Private Server is found | Its log's lines "look:" - notes/Tizen.md 4 |

The VS Code extension's own logs: `server/logs` in the SDK's folder.

## Sources (read 2026-12-28)

- Samsung's tizen-docs (github.com/Samsung/tizen-docs, docs/sdk-tools):
  baseline-sdk/setup/install-sdk.md (Tizen Studio's end, the installers) and
  prerequisites.md; vscode-ext/Tizen/dotnet.md (the extension, the SDK's
  path), vscode-ext/tools/cert-create-profile.md, device-manager.md;
  baseline-sdk/tizen-core/tizen-core-cli.md (tz); tizen-extension-faq.md.
- developer.samsung.com/smarttv: TV Device (Developer mode, the install
  errors); Creating Certificates (author, distributor, DUID, the backup);
  Command Line Interface (the older `tizen`).
- Third parties: `sdb shell 0 getduid`, and that a Tizen-signed app is
  refused (tailscale/tailscale-tizen's README); "Author certificate not
  match" and holding the power key: common reports.

## A picture of the reader's screen

SEEN on the owner's PC and TV (2026-12-28). `sdb` lies under
`.tizen-extension-platform` in the home folder; the reader closed on the TV first:

    sdb connect <the TV>:26101
    sdb -s <the TV>:26101 shell 0 debug epubunumtv.reader

It starts the reader as it is installed, and ends with "port: N" - another each time
("Failed open device" before it does no harm). Then:

    sdb -s <the TV>:26101 forward tcp:N tcp:N

In Chrome: `chrome://inspect/#devices`, Configure..., `localhost:N`, Done; "inspect"
under the reader; Ctrl+Shift+P, "Capture screenshot": a PNG in Downloads. The store
wants JPG, 1920 x 1080, 500 kB at most. (Third parties: Samsung's developer forum,
topic 10309; Stack Overflow 45275774.)
