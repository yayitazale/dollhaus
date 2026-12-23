import type { Site } from './types';

const rad = Math.PI / 180;

/** Azimuth (from geographic north, clockwise) and height of the sun, in degrees. Accurate to tenths of a degree. */
export function sunPosition(date: Date, latitude: number, longitude: number) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * n) * rad;
  const q = 280.459 + 0.98564736 * n;
  const l = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const e = (23.439 - 0.00000036 * n) * rad;
  const rightAscension = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l));
  const declination = Math.asin(Math.sin(e) * Math.sin(l));
  const clockwise = (280.46061837 + 360.98564736629 * n + longitude) * rad - rightAscension;
  const f = latitude * rad;
  const elevation = Math.asin(Math.sin(f) * Math.sin(declination) + Math.cos(f) * Math.cos(declination) * Math.cos(clockwise));
  const azimuth = Math.atan2(-Math.sin(clockwise), Math.tan(declination) * Math.cos(f) - Math.sin(f) * Math.cos(clockwise));
  return { azimuth: (azimuth / rad + 360) % 360, elevation: elevation / rad };
}

/** Unit vector towards the sun in the axes of the plan (x right, y up, z down) */
export function towardsSun(date: Date, e: Site): [number, number, number] {
  const { azimuth, elevation } = sunPosition(date, e.latitude, e.longitude);
  const a = (azimuth - e.planUpAzimuth) * rad;
  const h = Math.cos(elevation * rad);
  return [h * Math.sin(a), Math.sin(elevation * rad), -h * Math.cos(a)];
}

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
/** Date and time offset at the house that day */
export type Day = [string, string];
export const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min) % 60).padStart(2, '0')}`;
/** Instant of a day `min` minutes after midnight, in the house's time */
export const moment = ([date, offset]: Day, min: number) => new Date(`${date}T${clock(min)}:00${offset}`);

/** Without a time zone, the one that belongs to its longitude */
const zoneOf = (l: Site) => l.timeZone ?? `Etc/GMT${l.longitude < 0 ? '+' : '-'}${Math.abs(Math.round(l.longitude / 15))}`;
/** Day and time at the house, as `2026-06-21` and `14:30` */
const local = (l: Site, date: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: zoneOf(l), dateStyle: 'short', timeStyle: 'short' }).format(date).split(' ');
/** That day at the house, with its offset */
function dayOf(l: Site, date: string): Day {
  const noon = new Date(`${date}T12:00:00Z`);
  const [d, h] = local(l, noon);
  const min = (Date.parse(`${d}T${h}:00Z`) - noon.getTime()) / 60000;
  return [date, `${min < 0 ? '-' : '+'}${clock(Math.abs(min))}`];
}

/** Day that stands for each season. South of the equator they are the other way round. */
export function seasonDay(l: Site, season: Season): Day {
  const month = ({ spring: 3, summer: 6, autumn: 9, winter: 12 }[season] + (l.latitude < 0 ? 5 : -1)) % 12 + 1;
  return dayOf(l, `2026-${String(month).padStart(2, '0')}-21`);
}

/** Day and minutes since midnight at the house at that instant, wherever the viewer is */
export function inHouse(l: Site, now: Date): { day: Day; min: number } {
  const [date, hour] = local(l, now);
  const [h, m] = hour.split(':').map(Number);
  return { day: dayOf(l, date), min: h * 60 + m };
}

/** Minutes since midnight at which the sun rises and sets */
export function sunriseAndSunset(e: Day, l: Site): [number, number] {
  const byDay = (min: number) => sunPosition(moment(e, min), l.latitude, l.longitude).elevation > -0.833;
  let sunrise = 0;
  while (sunrise < 1439 && !byDay(sunrise)) sunrise++;
  let sunset = 1439;
  while (sunset > 0 && !byDay(sunset)) sunset--;
  return [sunrise, sunset];
}
