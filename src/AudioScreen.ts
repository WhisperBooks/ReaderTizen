// ReaderTizen - epubunum's reader for Samsung TVs (Tizen).
//
// AN AUDIOBOOK'S SCREEN (zip 04; Epubunum's notes/ui-audio-only.md 3, its
// uAudioScreen.pas), where a book's page would be: the cover at the left;
// at the right the name, the author, "Read by ..."; the chapter and "Chapter
// 3 of 24"; the chapter's bar with the time in it and the time left; five
// buttons; the place in the whole book. It shows and asks: what it shows is
// given to it, what the pointer presses goes to `onAction` and `onSeek`. The
// remote's keys are the page's (Page.ts).

import {BookState} from './Book';
import {make} from './Ui';

/** What a button asks for. */
export type AudioAction = 'chapterBack' | 'back' | 'play' | 'on' | 'chapterOn';

/** The play button's picture. */
const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4 L7 20 L20 12 Z"/></svg>';
/** ... while it plays. */
const PAUSE = '<svg viewBox="0 0 24 24"><path d="M6 4 H10 V20 H6 Z M14 4 H18 V20 H14 Z"/></svg>';
/** A chapter back. */
const CHAPTER_BACK = '<svg viewBox="0 0 24 24"><path d="M12 5 V19 L3 12 Z M21 5 V19 L12 12 Z"/></svg>';
/** A chapter on. */
const CHAPTER_ON = '<svg viewBox="0 0 24 24"><path d="M3 5 V19 L12 12 Z M12 5 V19 L21 12 Z"/></svg>';

/**
 * A time as an audiobook shows it: 12:40, 1:02:10.
 * @param seconds the time, s.
 * @returns the words.
 */
export function timeText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number): string => (n < 10 ? '0' : '') + n;
  const h = Math.floor(s / 3600);
  const m = Math.floor(s / 60) % 60;
  return (h ? h + ':' + two(m) : String(m)) + ':' + two(s % 60);
}

/** The screen. */
export class AudioScreen {
  /** Its element. */
  readonly root = make('div', 'audio');
  /** Told what a button asks for. */
  onAction: (action: AudioAction) => void = () => undefined;
  /** Told how far along the chapter's bar was pressed, 0 - 1. */
  onSeek: (share: number) => void = () => undefined;
  /** The cover's place. */
  private cover = make('div', 'audiocover');
  /** The book's name. */
  private title = make('div', 'audiotitle');
  /** Its author. */
  private author = make('div', 'audioauthor');
  /** Its reader. */
  private narrator = make('div', 'audionarrator');
  /** The chapter's name. */
  private chapter = make('div', 'audiochapter');
  /** "Chapter 3 of 24". */
  private number = make('div', 'audionumber');
  /** The chapter's bar. */
  private track = make('div', 'audiotrack');
  /** Its filling. */
  private fill = make('div', 'audiofill');
  /** The time in it. */
  private past = make('div', 'audiopast');
  /** The time left. */
  private left = make('div', 'audioleft');
  /** The buttons, by what they ask. */
  private buttons: Record<string, HTMLElement> = {};
  /** The place in the whole book. */
  private whole = make('div', 'audiowhole');
  /** The picture shown ('' = none, null = nothing yet). */
  private shown: string | null = null;
  /** Whether the play button shows Pause. */
  private playing: boolean | null = null;

  /** Makes it. */
  constructor() {
    const right = make('div', 'audioright');
    const times = make('div', 'audiotimes');
    const row = make('div', 'audiobuttons');
    this.track.appendChild(this.fill);
    times.appendChild(this.past);
    times.appendChild(this.left);
    for (const [action, inside] of [['chapterBack', CHAPTER_BACK], ['back', '-10'], ['play', PLAY], ['on', '+10'],
      ['chapterOn', CHAPTER_ON]] as [AudioAction, string][]) {
      const button = make('div', 'audiobutton' + (action === 'play' ? ' main' : ''));
      button.innerHTML = inside;
      button.addEventListener('click', () => this.onAction(action));
      this.buttons[action] = button;
      row.appendChild(button);
    }
    this.track.addEventListener('click', (e: MouseEvent) => {
      const box = this.track.getBoundingClientRect();
      this.onSeek((e.clientX - box.left) / Math.max(1, box.width));
    });
    for (const el of [this.title, this.author, this.narrator, this.chapter, this.number, this.track, times, row, this.whole]) {
      right.appendChild(el);
    }
    this.root.appendChild(this.cover);
    this.root.appendChild(right);
  }

  /**
   * Words put in a line, when they are others.
   * @param el the line.
   * @param words them ('' = the line is not there).
   */
  private say(el: HTMLElement, words: string): void {
    if (el.textContent !== words) {
      el.textContent = words;
    }
    el.style.display = words ? '' : 'none';
  }

  /**
   * Shows the book and its place.
   * @param s the state.
   * @param small the library's small picture of it ('' = none): shown until the large one is here.
   */
  show(s: BookState, small: string): void {
    const a = s.audio;
    if (!a) {
      return;
    }
    const picture = a.picture || small;
    if (picture !== this.shown) {
      this.shown = picture;
      this.cover.innerHTML = '';
      this.cover.classList.toggle('none', !picture);
      if (picture) {
        const img = document.createElement('img');
        img.src = picture;
        this.cover.appendChild(img);
      } else {
        this.cover.appendChild(make('div', 'audiocovertitle', s.title));
      }
    }
    this.say(this.title, s.title);
    this.say(this.author, s.author);
    this.say(this.narrator, a.narrator ? 'Read by ' + a.narrator : '');
    this.say(this.chapter, s.chapterTitle);
    this.say(this.number, s.chapters > 1 ? a.counted + ' ' + (s.chapter + 1) + ' of ' + s.chapters : '');
    const length = a.length;
    const within = a.within;
    this.fill.style.width = (length > 0 ? Math.min(100, within / length * 100) : 0).toFixed(2) + '%';
    this.past.textContent = timeText(within);
    this.left.textContent = length > 0 ? '-' + timeText(Math.max(0, length - within)) : '';
    this.say(this.whole, a.duration ? timeText(a.time) + ' of ' + timeText(a.duration) + ' (' +
      Math.floor(s.progress * 100) + ' %)' : '');
    if (this.playing !== s.playing) {
      this.playing = s.playing;
      this.buttons.play.innerHTML = s.playing ? PAUSE : PLAY;
    }
    this.buttons.chapterOn.classList.toggle('faint', s.chapter + 1 >= s.chapters);
  }
}
