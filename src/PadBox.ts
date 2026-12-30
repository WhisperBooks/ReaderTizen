// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// The box a pairing's code is set in: SIX CELLS ACROSS, as the Delphi reader's
// (zip 23 - the owner, 2026-12-30 10:34: "The code entry MAY cause issues on remotes
// with no numeric keys so accept numerics as well as Up/Down/Left/Right as done
// in other Readers / Panels"; Epubunum's notes/ui-design-3.md 5, "THE CELLS").
// Left / Right: the cell - the first and the last are ends. Up / Down: its number,
// 9 and 0 next to each other. OK: Pair. Back: the box closes. A number key types the
// cell's number and goes on to the next; Backspace goes a cell back. The pointer:
// a cell's upper half is a number up, its lower half one down; the wheel too.
//
// The readers' own box: no system keyboard, no system dialog (ui-design 5). The
// numbers are never logged.

import {log} from './Log';
import {closeLayer, KEY, Layer, make, openLayer} from './Ui';

/** How a code is asked for. */
export interface PadAsk {
  /** The box's title. */
  title: string;
  /** Its name in the log ("pair"). */
  name: string;
  /** What is wanted, a line or two. */
  hint: string;
  /** Given the code at OK: '' = done (the box closes), else why not (shown in the hint's place, the numbers kept). */
  submit(code: string): Promise<string>;
  /** Told when the box closes: true = done, false = cancelled. */
  closed(done: boolean): void;
}

/** How many numbers a code has. */
const CELLS = 6;

/**
 * Opens the box.
 * @param ask what is asked.
 * @returns the layer, for whoever must close it from outside.
 */
export function openPad(ask: PadAsk): Layer {
  const layer = new Layer('shade');
  const box = make('div', 'box');
  const hint = make('div', 'boxhint code', ask.hint);
  const line = make('div', 'codecells');
  const list = make('div', 'rows');
  const numbers: number[] = [];
  const cells: HTMLElement[] = [];
  let at = 0;
  let busy = false;
  // (none set yet: an OK too many is no code)
  let set = false;

  // Shows the numbers, and which cell is the one.
  const show = (): void => cells.forEach((cell, i) => {
    cell.className = 'codecell' + (i === at ? ' on' : '') + (i === CELLS / 2 ? ' apart' : '');
    (cell.children[1] as HTMLElement).textContent = String(numbers[i]);
  });

  // Goes to a cell, as far as there are any.
  const go = (to: number): void => {
    at = Math.max(0, Math.min(CELLS - 1, to));
    show();
  };

  // The cell's number is another (what was said of the last try is over with it).
  const put = (value: number): void => {
    numbers[at] = value;
    set = true;
    hint.textContent = ask.hint;
  };

  // The cell's number so many on.
  const turn = (by: number): void => {
    put((numbers[at] + by + 10) % 10);
    show();
  };

  // Closes the box and tells who asked.
  const close = (done: boolean): void => {
    if (!done) {
      log(ask.name + ': the code\'s box closed with nothing sent');
    }
    closeLayer(layer);
    ask.closed(done);
  };

  // Pair.
  const send = (): void => {
    if (busy) {
      return;
    }
    if (!set) {
      hint.textContent = 'Set the six numbers first: Up and Down change one, Left and Right go to the next.';
      return;
    }
    busy = true;
    void ask.submit(numbers.join('')).then((why) => {
      busy = false;
      if (!onScreen()) {
        // (left meanwhile)
        return;
      }
      if (!why) {
        close(true);
        return;
      }
      hint.textContent = why;
      log(ask.name + ': the code\'s box says "' + why + '"');
    });
  };

  // Whether the box is still there.
  const onScreen = (): boolean => document.body.contains(layer.root);

  for (let i = 0; i < CELLS; i++) {
    const cell = make('div', 'codecell');
    cell.appendChild(make('div', 'mark up'));
    cell.appendChild(make('div', 'number'));
    cell.appendChild(make('div', 'mark down'));
    cell.onclick = (e) => {
      if (!busy) {
        const room = cell.getBoundingClientRect();
        at = i;
        turn(e.clientY < room.top + room.height / 2 ? 1 : -1);
      }
    };
    numbers.push(0);
    cells.push(cell);
    line.appendChild(cell);
  }
  const pair = make('div', 'row', 'Pair');
  const back = make('div', 'row', 'Back');
  list.appendChild(pair);
  list.appendChild(back);
  box.appendChild(make('div', 'boxtitle', ask.title));
  box.appendChild(hint);
  box.appendChild(line);
  box.appendChild(list);
  box.appendChild(make('div', 'boxfoot', 'Left / Right: the number.  Up / Down: change it.  Number keys work too.  OK: Pair'));
  layer.root.appendChild(box);
  layer.onBack = () => close(false);
  layer.onWheel = (down) => {
    if (!busy) {
      turn(down ? -1 : 1);
    }
  };
  layer.onKey = (code: number, e: KeyboardEvent): boolean => {
    const digit = code >= 48 && code <= 57 ? code - 48 : code >= 96 && code <= 105 ? code - 96 : -1;
    if (digit < 0 && [KEY.UP, KEY.DOWN, KEY.LEFT, KEY.RIGHT, KEY.BACKSPACE].indexOf(code) < 0) {
      return false;
    }
    if (busy) {
      return true;
    }
    // (the pointer may have left Back chosen: the keys' OK is Pair)
    layer.chooseKey('pair');
    if (digit >= 0) {
      // (a number key held is one press)
      if (!e.repeat) {
        put(digit);
        go(at + 1);
      }
    } else if (code === KEY.BACKSPACE) {
      if (at === 0) {
        return false;
      }
      go(at - 1);
    } else if (code === KEY.LEFT || code === KEY.RIGHT) {
      go(at + (code === KEY.RIGHT ? 1 : -1));
    } else {
      turn(code === KEY.UP ? 1 : -1);
    }
    return true;
  };
  layer.setRows([[{key: 'pair', el: pair, run: send}], [{key: 'back', el: back, run: () => close(false)}]]);
  layer.chooseKey('pair');
  show();
  openLayer(layer);
  log(ask.name + ': the code\'s box is open - "' + ask.title + '"');
  return layer;
}
