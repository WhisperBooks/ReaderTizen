// ReaderTizen - the reader's second program (zip 22, A TEST): it gives the TV the reader's own row on the home
// screen (Samsung's "Smart Hub Preview", the personal kind; notes/Tizen.md 11). Samsung has that done by a program in
// the background, not by the page: it runs in the TV's Node.js, is started by the page (src/HomeRow.ts) with
// the row as a text, hands it to the TV, tells the page how it went, and ends.
//
// Plain ES5: it is not built, and a TV's Node.js may be old. It keeps nothing, asks nobody anything, and logs nothing of its
// own: what it has to say goes back to the page.

'use strict';

/* global tizen, webapis */

/** What the page asks with. */
var OPERATION = 'http://tizen.org/appcontrol/operation/pick';
/** Ends this long after its answer, ms: the answer is on its way. */
var END_MS = 1000;

/** The program begins. */
module.exports.onStart = function () {
  // (all is done when it is asked)
};

/** The page asks - or the TV itself, every ten minutes: then there is nothing to give, and what the TV has stays. */
module.exports.onRequest = function () {
  var asked = null;
  var row = '';
  // Says how it went, and ends.
  function answer(words) {
    try {
      asked.replyResult([new tizen.ApplicationControlData('said', [String(words)])]);
    } catch (e) {
      // (nobody waits for it)
    }
    setTimeout(function () {
      tizen.application.getCurrentApplication().exit();
    }, END_MS);
  }
  try {
    asked = tizen.application.getCurrentApplication().getRequestedAppControl();
    var control = asked && asked.appControl;
    var data = control && control.operation === OPERATION && control.data || [];
    for (var i = 0; i < data.length; i++) {
      if (data[i].key === 'row') {
        row = String(data[i].value[0]);
      }
    }
    if (!row) {
      answer('nothing was asked');
      return;
    }
    if (typeof webapis === 'undefined' || !webapis.preview) {
      answer('NO webapis.preview in the service');
      return;
    }
    webapis.preview.setPreviewData(row, function () {
      answer('the TV took it');
    }, function (e) {
      answer('THE TV REFUSED IT - ' + (e && (e.name || '') + ' ' + (e.message || '')));
    });
  } catch (e) {
    answer('FAILED - ' + (e && (e.name || '') + ' ' + (e.message || '')));
  }
};

/** It ends. */
module.exports.onExit = function () {
  // (nothing is kept)
};
