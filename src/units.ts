// The units of whoever looks: how measurements are shown and what the boxes where they are written say. Inside, everything is in metres.
import { feetInches, formats, INCH, pickUnits, readFeetInches, savedUnits } from '../server/units.mjs';
import { DATA, LANG } from './i18n';

const me = DATA.session?.me;
/** With a user, it is theirs on any device. Without one, it is remembered in this browser. */
export const UNITS = pickUnits(me ? me.units : savedUnits());
export const { imperial: IMPERIAL, bare, long, short, sizes, area } = formats(UNITS, LANG);

/** What the − and + buttons move, in inches, in a box that moves so many centimetres */
export const inchStep = (cm: number) => (cm < 1 ? 0.25 : cm <= 1 ? 1 : 2);

/** In a box of feet and inches, what is written can be moved to quarters of an inch */
const FINE = 0.25;

/** Boxes of lengths are for centimetres in the HTML. In feet and inches they hold text, such as 2′ 7½″. */
export function setUpLengthBoxes() {
  if (!IMPERIAL) return;
  for (const box of document.querySelectorAll<HTMLInputElement>('input[data-length]')) {
    box.type = 'text';
    box.inputMode = 'text';
    box.autocomplete = 'off';
    const unit = box.parentElement!.querySelector('span.unit');
    unit?.remove();
  }
}

/** Puts a length in a box. The box keeps the exact figure, so that nothing moves because it is shown rounded. `decimals`: of the centimetres. */
export function showLength(box: HTMLInputElement, metres: number, decimals = 0) {
  const grain = 10 ** decimals;
  box.value = IMPERIAL ? feetInches(metres, FINE) : String(Math.round(metres * 100 * grain) / grain);
  box.dataset.metres = String(metres);
  box.dataset.shown = box.value;
}

/** The length a box says, in metres. NaN if it says none. */
export function lengthIn(box: HTMLInputElement): number {
  if (!IMPERIAL) return box.value === '' ? NaN : Number(box.value) / 100;
  if (box.value === box.dataset.shown) return Number(box.dataset.metres);
  return readFeetInches(box.value) ?? NaN;
}

/** The length a box shows, in the inches it is written with */
export const inchesIn = (box: HTMLInputElement) => (readFeetInches(box.value) ?? NaN) / INCH;
