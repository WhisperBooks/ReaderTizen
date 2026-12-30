// ReaderTizen - from the sources to the TV in one command (notes/Toolchain.md
// sets the computer and the TV up, once).
//
//   npm run duid -- TV-ADDRESS            the TV's DUID, which its certificate must name
//   npm run tv -- TV-ADDRESS [PROFILE]    builds, packages, signs, installs, starts the reader
//                                         on the TV and shows its log here (tools/logcatch.js)
//                                         until it is left by its menu's Exit, or Ctrl+C.
//                                         The address and the profile are kept in build/ -
//                                         after the first time:  npm run tv
//   npm run pack [-- PROFILE]             builds, packages and signs only: the store's package
//                                         - no log address and no source map in it
//
// PROFILE is the certificate profile's name; none given: the SDK's active one (tz), or
// "epubunum" (the older tizen command, which must be told).
//
// THE SDK is looked for where Samsung's installers put it - the VS Code extension's folder,
// the command line installer's - or where TIZEN_SDK says. Its command tz is used when it is
// there, else the older one (tizen); sdb reaches the TV.

'use strict';

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const {spawn, spawnSync} = require('child_process');
const {build} = require('./build.js');
const logcatch = require('./logcatch.js');

/** The repository's root. */
const ROOT = path.join(__dirname, '..');
/** Where everything made goes (not tracked). */
const OUT = path.join(ROOT, 'build');
/** The address and the profile used last. */
const KEPT = path.join(OUT, 'tv.json');
/** The port a Samsung TV in Developer mode takes sdb on. */
const SDB_PORT = 26101;
/** What of app/ goes into the package (splash.png is inside index.html). */
const FILES = ['config.xml', 'icon.png', 'icon-wide.png', 'css/reader.css', 'js/reader.js', 'service/service.js'];

/**
 * The CRC-32 of some bytes (zlib's own came with Node 22).
 * @param {Buffer} bytes the bytes.
 * @returns {number} it.
 */
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c ^= bytes[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * A ZIP archive (what a .wgt is), every entry deflated.
 * @param {{name: string, bytes: Buffer}[]} entries its files.
 * @returns {Buffer} the archive.
 */
function zip(entries) {
  const parts = [];
  const directory = [];
  let at = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const packed = zlib.deflateRawSync(entry.bytes, {level: 9});
    // (the fields the local header and the directory share: version, flags, method, a date of 1980, CRC, sizes, name)
    const same = Buffer.alloc(26);
    same.writeUInt16LE(20, 0);
    same.writeUInt16LE(8, 4);
    same.writeUInt16LE(0x21, 8);
    same.writeUInt32LE(crc32(entry.bytes), 10);
    same.writeUInt32LE(packed.length, 14);
    same.writeUInt32LE(entry.bytes.length, 18);
    same.writeUInt16LE(name.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), same, name, packed);
    const tail = Buffer.alloc(14);
    tail.writeUInt32LE(at, 10);
    directory.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), same, tail, name]));
    at += 30 + name.length + packed.length;
  }
  const whole = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(whole.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat(parts.concat([whole, end]));
}

/**
 * The package's index.html: app/'s own - and, for `npm run tv`, where the
 * log goes, before the reader's script.
 * @param {string[]} logTo this computer's addresses, each with its port (none = the store's package).
 * @param {string} keep the key of what is kept past an install ('' = the store's package).
 * @returns {string} the page.
 */
function page(logTo, keep) {
  const html = fs.readFileSync(path.join(ROOT, 'app', 'index.html'), 'utf8');
  const parts = html.split('<script src="js/reader.js"></script>');
  if (parts.length !== 2) {
    throw new Error('app/index.html: the reader\'s script is not in it once');
  }
  return parts.join((logTo.length ? '<script>window.readerLogTo = ' + JSON.stringify(logTo.join(',')) + ';</script>\n' : '') +
    (keep ? '<script>window.readerKeep = ' + JSON.stringify(keep) + ';</script>\n' : '') +
    '<script src="js/reader.js"></script>');
}

/**
 * The package's files.
 * @param {string[]} logTo as page() takes it.
 * @param {string} keep as page() takes it.
 * @returns {{name: string, bytes: Buffer}[]} them.
 */
function contents(logTo, keep) {
  return [{name: 'index.html', bytes: Buffer.from(page(logTo, keep), 'utf8')}].concat(
    FILES.concat(logTo.length ? ['js/reader.js.map'] : []).map((name) => (
      {name: name, bytes: fs.readFileSync(path.join(ROOT, 'app', name))})));
}

/**
 * One value of app/config.xml's <tizen:application>.
 * @param {string} name 'id' or 'package'.
 * @returns {string} it.
 */
function idOf(name) {
  const m = new RegExp('<tizen:application [^>]*\\b' + name + '="([^"]+)"').exec(
    fs.readFileSync(path.join(ROOT, 'app', 'config.xml'), 'utf8'));
  if (!m) {
    throw new Error('app/config.xml: <tizen:application> has no ' + name);
  }
  return m[1];
}

/**
 * A program somewhere under a folder (the SDK's layout is its installer's:
 * looked for by the end of its path, seven folders deep at most).
 * @param {string} dir the folder.
 * @param {string[]} ends the ends of its path, '/' between.
 * @param {number} deep how much deeper to look.
 * @returns {string} its path ('' = not there).
 */
function under(dir, ends, deep) {
  let names;
  try {
    names = fs.readdirSync(dir, {withFileTypes: true});
  } catch (e) {
    return '';
  }
  for (const name of names) {
    const file = path.join(dir, name.name);
    if (!name.isDirectory() && ends.some((e) => file.split(path.sep).join('/').endsWith('/' + e))) {
      return file;
    }
  }
  for (const name of names) {
    // (never into the platforms and the emulators: thousands of files, no tool)
    if (deep > 0 && name.isDirectory() && !/^(platforms|emulator|node_modules|logs)$/.test(name.name)) {
      const found = under(path.join(dir, name.name), ends, deep - 1);
      if (found) {
        return found;
      }
    }
  }
  return '';
}

/**
 * The SDK's programs.
 * @returns {{tz: string, tizen: string, sdb: string, looked: string[]}} each one's path ('' = not found), and where was looked.
 */
function sdk() {
  const home = os.homedir();
  let told = '';
  try {
    // (the VS Code extension keeps where its SDK is, when it is not the default folder)
    const m = /"?url"?\s*[:=]\s*"?([^"\r\n]+)/.exec(fs.readFileSync(path.join(home, '.tizen.path.config'), 'utf8'));
    told = m ? m[1].trim().replace(/\\\\/g, '\\') : '';
  } catch (e) {
    // (none kept)
  }
  const roots = [process.env.TIZEN_SDK, told, path.join(home, '.tizen-extension-platform'), path.join(home, 'tizen-sdk'),
    path.join(home, 'tizen-studio'), 'C:\\tizen-studio'].filter((r, i, all) => !!r && all.indexOf(r) === i);
  const win = process.platform === 'win32';
  // The first folder's that has one.
  const find = (ends) => roots.reduce((found, root) => found || under(root, ends, 7), '');
  return {
    tz: find(win ? ['tizen-core/tz.exe'] : ['tizen-core/tz']),
    tizen: find(win ? ['ide/bin/tizen.bat'] : ['ide/bin/tizen']),
    sdb: find(win ? ['tools/sdb.exe'] : ['tools/sdb']),
    looked: roots
  };
}

/**
 * A command line's word, quoted for the shell where it must be.
 * @param {string} word the word.
 * @returns {string} it.
 */
function quoted(word) {
  return /[^\w.:\\/@-]/.test(word) ? '"' + word + '"' : word;
}

/**
 * Runs one of the SDK's programs, its output shown as it comes.
 * @param {string} tool its path.
 * @param {string[]} args its arguments.
 * @returns {Promise<boolean>} whether it ended well.
 */
function run(tool, args) {
  console.log('> ' + path.basename(tool) + ' ' + args.map(quoted).join(' '));
  return new Promise((resolve) => {
    // (through the shell: Tizen Studio's is a .bat on Windows; not waited for in a blocking way - the log's
    // listener must answer meanwhile)
    const child = spawn(quoted(tool), args.map(quoted), {cwd: ROOT, stdio: 'inherit', shell: true});
    child.on('error', (e) => {
      console.error(e.message);
      resolve(false);
    });
    child.on('exit', (code) => resolve(code === 0));
  });
}

/**
 * Says what is wrong and ends.
 * @param {string} words it.
 */
function fail(words) {
  console.error('\n' + words);
  process.exit(1);
}

/**
 * Signs a package.
 * @param {{tz: string, tizen: string}} tools the SDK's programs.
 * @param {string} from the package, not signed.
 * @param {string} to where the signed one goes.
 * @param {string} profile the certificate profile ('' = the active one).
 * @returns {Promise<boolean>} whether it was.
 */
async function sign(tools, from, to, profile) {
  if (fs.existsSync(to)) {
    fs.unlinkSync(to);
  }
  if (tools.tz && await run(tools.tz, ['pack', '-t', 'wgt', '-b', from, '-o', to].concat(profile ? ['-s', profile] : [])) &&
      fs.existsSync(to)) {
    return true;
  }
  if (!tools.tizen) {
    return false;
  }
  // (it signs a package where it lies)
  fs.copyFileSync(from, to);
  if (await run(tools.tizen, ['package', '-t', 'wgt', '-s', profile || 'epubunum', '--', to])) {
    return true;
  }
  fs.unlinkSync(to);
  return false;
}

/**
 * Asks the TV for its DUID (what a Samsung distributor certificate names the TV by).
 * @param {string} sdb its path.
 * @param {string} serial the TV, connected.
 * @returns {string} it ('' = it did not say).
 */
function duidOf(sdb, serial) {
  const said = spawnSync(sdb, ['-s', serial, 'shell', '0', 'getduid'], {encoding: 'utf8', timeout: 30000}).stdout || '';
  return (said.trim().split(/\s+/).filter((w) => /^[A-Z0-9]{10,}$/i.test(w))[0]) || '';
}

/**
 * Reaches the TV by sdb.
 * @param {string} sdb its path.
 * @param {string} address the TV's address.
 * @returns {string} '' when it is there, else why not.
 */
function connect(sdb, address) {
  const serial = address + ':' + SDB_PORT;
  console.log('> sdb connect ' + address);
  const said = spawnSync(sdb, ['connect', address], {encoding: 'utf8', timeout: 30000});
  process.stdout.write((said.stdout || '') + (said.stderr || ''));
  const devices = spawnSync(sdb, ['devices'], {encoding: 'utf8', timeout: 30000}).stdout || '';
  const line = devices.split('\n').filter((l) => l.indexOf(serial) === 0)[0] || '';
  if (/\bdevice\b/.test(line)) {
    return '';
  }
  return (line ? 'the TV answers but is "' + line.replace(serial, '').trim().split(/\s+/)[0] + '"' : 'no TV answers at ' + serial) +
    '.  On the TV: Apps, 1 2 3 4 5, Developer mode On, this computer\'s address (' + logcatch.addresses().join(' or ') +
    '), then the TV off and on by holding the power key.';
}

/**
 * Does what was asked.
 */
async function main() {
  const what = process.argv[2];
  const rest = process.argv.slice(3);
  if (what !== 'pack' && what !== 'tv' && what !== 'duid') {
    fail('usage: node tools/tv.js pack [PROFILE] | tv [TV-ADDRESS] [PROFILE] | duid [TV-ADDRESS]');
  }
  // (a key of this computer's own, for `npm run tv` alone: what the reader kept is read by it after the next install - src/Keep.ts)
  let kept = {};
  try {
    kept = JSON.parse(fs.readFileSync(KEPT, 'utf8'));
  } catch (e) {
    // (the first time)
  }
  const isAddress = (text) => /^\d{1,3}(\.\d{1,3}){3}$/.test(text);
  const address = rest.filter(isAddress)[0] || kept.address || '';
  const profile = rest.filter((r) => !isAddress(r))[0] || kept.profile || '';
  if (what !== 'pack' && !address) {
    fail('The TV\'s address is wanted, once:  npm run ' + what + ' -- TV-ADDRESS\n' +
      '(on the TV: Settings, All Settings, Connection, Network, Network Status, IP Settings)');
  }
  const keep = /^[0-9a-f]{64}$/.test(kept.keep || '') ? kept.keep : crypto.randomBytes(32).toString('hex');
  const tools = sdk();
  const nowhere = 'Looked in:\n  ' + tools.looked.join('\n  ') + '\nElsewhere: set TIZEN_SDK to the SDK\'s folder.  ' +
    'notes/Toolchain.md 2.';
  const serial = address + ':' + SDB_PORT;
  if (what === 'duid') {
    const no = tools.sdb ? connect(tools.sdb, address) : 'sdb was not found.  ' + nowhere;
    if (no) {
      fail(no);
    }
    const duid = duidOf(tools.sdb, serial);
    console.log(duid ? '\nThis TV\'s DUID: ' + duid : '\nThe TV did not say its DUID: it is on its own screen, in Settings, Support, ' +
      'About This TV (or Contact Samsung), Unique Device ID.');
    fs.mkdirSync(OUT, {recursive: true});
    fs.writeFileSync(KEPT, JSON.stringify({address: address, profile: profile, keep: keep}) + '\n');
    return;
  }
  const version = build();
  const logTo = what === 'tv' ? logcatch.addresses().map((a) => a + ':' + logcatch.PORT) : [];
  fs.mkdirSync(OUT, {recursive: true});
  const name = 'epubunum-' + version + (what === 'tv' ? '-dev' : '');
  const bare = path.join(OUT, name + '-unsigned.wgt');
  const signed = path.join(OUT, name + '.wgt');
  fs.writeFileSync(bare, zip(contents(logTo, what === 'tv' ? keep : '')));
  console.log('packaged ' + idOf('id') + ' ' + version + ' - build/' + path.basename(bare));

  if (!tools.tz && !tools.tizen) {
    fail('Samsung\'s SDK was not found, so the package is not signed (a TV takes only a signed one).  ' + nowhere);
  }
  if (!await sign(tools, bare, signed, profile)) {
    fail('Not signed.  A SAMSUNG certificate profile is wanted, with this TV\'s DUID in it (notes/Toolchain.md 4).  ' +
      'Its name, when it is not the active one:  npm run ' + what + ' -- ' + (what === 'tv' ? address + ' ' : '') + 'PROFILE');
  }
  console.log('signed: build/' + path.basename(signed));
  fs.writeFileSync(KEPT, JSON.stringify({address: address, profile: profile, keep: keep}) + '\n');
  if (what === 'pack') {
    return;
  }

  if (!tools.sdb) {
    fail('sdb was not found in the SDK: the TV cannot be reached.');
  }
  const why = connect(tools.sdb, address);
  if (why) {
    fail('Not installed: ' + why);
  }
  // listening BEFORE the reader starts: its first lines come by themselves
  const listening = await new Promise((resolve) => logcatch.listen(logcatch.PORT, (no) => {
    if (no) {
      console.log('(the TV\'s log is not shown here: ' + no + ')');
    }
    resolve(!no);
  }, () => process.exit(0)));
  const installed = tools.tz ? await run(tools.tz, ['install', '-e', serial, '-p', signed]) :
    await run(tools.tizen, ['install', '-s', serial, '-n', path.basename(signed), '--', path.dirname(signed)]);
  if (!installed) {
    fail('Not installed.  "Author certificate not match": the reader there was signed by another profile - remove it on ' +
      'the TV (Apps, App Settings) first.  Another certificate error: this TV\'s DUID is not in the profile (npm run duid).');
  }
  const started = tools.tz ? await run(tools.tz, ['run', '-e', serial, '-p', idOf('package')]) :
    await run(tools.tizen, ['run', '-s', serial, '-p', idOf('id')]);
  if (!started && !await run(tools.sdb, ['-s', serial, 'shell', '0', 'was_execute', idOf('id')])) {
    console.log('It is installed but was not started from here: start epubunum on the TV (Apps).');
  }
  if (listening) {
    console.log('Listening for the TV\'s log on port ' + logcatch.PORT + ' -> reader.txt.  This ends when the reader is ' +
      'left by its menu\'s Exit, or by Ctrl+C.');
  } else {
    process.exit(0);
  }
}

module.exports = {contents, zip};

if (require.main === module) {
  main().catch((e) => fail(String(e && e.message || e)));
}
