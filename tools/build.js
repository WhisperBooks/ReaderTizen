// ReaderTizen - builds the reader: src/main.ts and all it imports become ONE
// classic script, app/js/reader.js, written for Chromium 68 and later (a TV's
// engine is never updated; Tizen 5.5, Samsung's TVs of 2020, has 69 -
// notes/Tizen.md 1). Run by `npm run build`; tools/tv.js and tools/check.js
// call it. The version is app/config.xml's - its one place.

'use strict';

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

/** The repository's root. */
const ROOT = path.join(__dirname, '..');
/** The engines the bundle is written for. */
const TARGET = ['chrome68'];

/**
 * The reader's version: the <widget>'s in app/config.xml.
 * @returns {string} it.
 */
function versionOf() {
  const m = /<widget [^>]*\bversion="(\d+\.\d+\.\d+)"/.exec(fs.readFileSync(path.join(ROOT, 'app', 'config.xml'), 'utf8'));
  if (!m) {
    throw new Error('app/config.xml: <widget> has no version of three numbers');
  }
  return m[1];
}

/**
 * Builds app/js/reader.js (and its source map, for the inspector).
 * @returns {string} the version built.
 */
function build() {
  const version = versionOf();
  esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'src', 'main.ts')],
    outfile: path.join(ROOT, 'app', 'js', 'reader.js'),
    bundle: true,
    format: 'iife',
    target: TARGET,
    charset: 'ascii',
    sourcemap: true,
    legalComments: 'none',
    define: {__VERSION__: JSON.stringify(version)},
    logLevel: 'warning'
  });
  return version;
}

module.exports = {build, TARGET};

if (require.main === module) {
  const version = build();
  const size = fs.statSync(path.join(ROOT, 'app', 'js', 'reader.js')).size;
  console.log('built app/js/reader.js - ' + version + ', ' + size + ' bytes, for ' + TARGET.join(', '));
}
