import { canIntegrate, FACES, hasFace } from './appliances';
import { bringable, type Bringing } from './bring';
import { chosenPane, hungOn, isTaken, onGlass } from './curtains';
import { LANG, t, inEnglish, SEARCH_WORDS } from './i18n';
import { searcher } from './search';
import { finishOf } from './finish';
import { openStore, type Filed, type Saved, type Stamp, type Store, Gone, Locked, Moved, NotAllowed, Overtaken, withLock } from './storage';
import { notify as say } from './notices';
import { colorsOf, withHerringbone, withPiece, currentPiece, FROM_HOUSE, sizeLabel, turnList, MATERIAL, MATERIALS, materialsFor, COVERINGS, isJoinery, type Covering } from './material-catalog';
import { deliver, forFile } from './downloads';
import { fromFile, keepImages, Unreadable, withImages } from './own-images';
import { withLoad, driving, heldOnes, isLocked, isPoint, problems, setOf, underCeiling, wallMissing } from './fitting';
import { canSwap, swapped } from './sides';
import { firstPlace, isModule, joinedTo, sofaOf, unitOf } from './modules';
import { asWork, joinPlans, withFixed } from './fixture-changes';
import { LEVELS, WHITES } from './glow';
import { icon } from './icons';
import { ledFor, ledForFixture, UNDERSIDE } from './leds';
import { isLamp } from './lights';
import { DATA, DECORATES, DEMO, NO_SAVE, SEES_DRAFTS, VIEW_ONLY } from './data';
import { ALL, FLOORS, SPACES, type Space, type SpaceId } from './spaces';
import { drawnSwatch, swatchOf } from './materials';
import { LOOK, thumbnailOf, isVisible } from './thumbnails';
import { combinable, incompatible, zonesOf } from './proposals';
import { zoneAt } from './walk';
import type { LightLook, MaterialDef, DerivedLayout, Home, Material, Furniture, CatalogPiece, Opening, Placed, PlanChanges, Rect, Side, SkirtingLook, Style, Surface, OpeningChange, DoorAction, DoorDesign, RailingDesign, RailingLook, Layout, Point, PointPlace, Wall, Zone, MicrowaveFace } from './types';
import { agreeing, type Doing, follow, joinVariant, type Parts, partsIn, STEPS, toggleWhole, wholeOnes } from './whole';
import { changesPlan, wholeFiles } from '../server/floors.mjs';
import { isPlan, type KnownPlan, layoutFile, needsAdjusting, overtakenWorks, nowPlan, planFile, readPlans, sameWorks, withWorks, worksOf } from './works';
import { type RoomLook, type Setting, WHOLE, untouched, savedUnder, type HouseVariant, builtIn, currentId, layoutOf, sameDesign, inOrder, startOf, range, wooden, toggleProposal, apply, PICTURE_CATALOG, FURNITURE_CATALOG, COLORS, defOf, spaceOf, SHEET, mount, type Lost, type New, asToday, oldLook, sanitize, withPieces, clashes, type Variant } from './variant';
import { builtInOf } from './as-pieces';
import { pieceOf } from './existing';
import { MAY_KEEP, setUpLibrary } from './library';
import { setUpSteppers } from './steppers';
import type { Viewer, Way } from './viewer';
import { isExtendable, isItOpen, extend } from './extendable';
import { diagonal, screenSize } from './media';
import { isRadiator, radiatorDesign, radiatorDesigns, type RadiatorDesign, type RadiatorLook } from './radiators';
import { RAILING_DESIGNS, railingColor, railingDesign, withRailing } from './railings';
import { blindsOf, changeOf, isPart, isWork, NAME, newOpening, partLimits, openingOf, partsOf, pointChange, spotlightAt, tryDoor, tryMeasure, tryPart, tryType, tryWalls, wallParts, type Part, type WallTrial } from './parts';
import { tryOut } from './move';
import { bringable as bringableRooms, bringRooms, differingRooms } from './bring-room';
import { dragToClose, LOW } from './sheets';
import { fingerprint, keptOn, preview, RECIPE } from './previews';
import { bringBack, placeOf, removeFixture, setAside, sets, wait, waitFixture, waitingFixtures, waitingFurniture } from './to-place';
import { behindMeasure, fixedWall, heldEnds, limitsOf, newIn, onlyWayIn, openedUp, roomFor, whyFixed, withBack, withLimit, without, withWalls } from './walls';
import { drawnWith, farFrom, firstDepth, inTwo, NEW_WALL, OUTER_WALL, roomBeside } from './draw';
import { CEILINGS, DRAWS, saveDrawing } from './drawing';
import { inside } from './geometry';
import { heartOfWall, setUpWallTools, type Tool } from './wall-tools';
import type { Measured } from './dimensions';
import { bordersOf, FRAME, isPicture, MOUNT, PICTURE_LIMITS } from './pictures';
import { joineryDef, joineryOf, SKIRTING, SKIRTING_LIMITS, skirtingOf, suits, wallSides, type WallSide } from './surfaces';
import { skylightsOf } from './roofs';
import { BARS, otherSide, typeOf, typesFor, WINDOW_TYPES } from './window-types';
import { isGlazed } from './windows';
import { actionOf, actionsFor, designOf as leafDesign, DOOR_DESIGNS } from './doors';
import { builtInLimits, doorLimits, doorsOf, fillGap, isBuiltIn, toCeiling } from './built-in';
import { caughtUp, CORRECTS, outerWalls, putRight, reasonOf, stamped, tryOutside } from './outside';
import { measuresOf, resize } from './resize';
import { findSpot } from './wall';
import { canBeLikeWall, canWash } from './sanitary';
import { isEnclosure } from './wet-room';
import { area, IMPERIAL, lengthIn, long, short, showLength } from './units';

/** `crypto.randomUUID` does not exist over http:// on the local network; `getRandomValues` does. */
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const KEYBOARD = matchMedia('(any-hover: hover)').matches;
const DESK_HEIGHT = [0.65, 1.25];
/** Maximum size of a variant: that of the server, with some margin */
const MAX_VARIANT = 900_000;

/** A button in a list of options */
function option(f: () => void, ...inside: (Node | string)[]) {
  const b = document.createElement('button');
  b.type = 'button';
  b.append(...inside);
  b.addEventListener('click', f);
  return b;
}
const text = (type: string, t: string) => Object.assign(document.createElement(type), { textContent: t });
/** Sample tone for what has no colour to change */
const TONE: Record<string, string> = { 'block-rug': '#3a141b', television: '#17181a', spotlights: '#17181a', 'linear-lamp': '#17181a', 'floor-lamp': '#17181a', 'floor-mirror': '#cfd8da', 'table-lamp': '#f2f2ef', 'shower-curtain': '#f2f2ef', pergola: '#4a4d50' };
/** Button that opens what a piece has to open */
function frontsLabel(m: Furniture, open: boolean) {
  if (m.type === 'toilet') return open ? t('Close the lid') : t('Lift the lid');
  if (m.type === 'shower-curtain') return open ? t('Draw the curtain') : t('Open the curtain');
  return open ? t('Close doors') : t('Open the doors');
}
const PICTURES = t('Pictures');

/** Whether where things are is being changed, instead of what they are like. It is the same on every floor. */
let building = false;
/** What building work means is said once, and not for each thing that is moved */
let told = false;
/** Those of them that are not terraces */
export const roomsOf = (e: Space): { rooms: Zone[] } => ({ rooms: namedZones(e).filter((z) => !e.data.terraces.some((q) => q.id === z.id)) });
/** The rooms of a home as the design on show has them */
export const namedZones = (e: Space): Zone[] => {
  const plan = (comparedWhole ? null : pendingOnes.get(e.id)?.goes ?? firstOn(e))?.plan;
  const { rooms, terraces } = withFixed(e.data, plan ? { fixtures: asWork(plan) } : null);
  return [...rooms, ...terraces];
};

/** Unfinished changes of each space, to find them when coming back */
const pendingOnes = new Map<SpaceId, { goes: Variant; past: Variant[]; future: Variant[]; savedOnes: Variant[]; unsaved: boolean }>();
/** Designs opened from a file, by id, with the part of each floor. They have no place of their own until they are saved. */
const broughtOnes = new Map<string, Parts>();
/** A room of a floor, and where it is */
type Spot = { floor: SpaceId; id: string; polygon: Point[] };
/** Whether something is left unsaved in another space */
export const unsavedElsewhere = (here: SpaceId) => [...pendingOnes].some(([id, p]) => id !== here && p.unsaved);

/** Whether a design that changes several floors is being compared with the house as it is: then the other floors are also seen as they are */
let comparedWhole = false;
/** What a space looks like now, with its unfinished changes */
export function designOf(e: Space) {
  const goes = (comparedWhole ? null : pendingOnes.get(e.id)?.goes) ?? firstOn(e);
  return apply(e.style, e.derived, e.layout, goes, e.proposals, e.data);
}
/** The design a space opens with */
const firstOn = (e: Space): Variant => (SHARED ? sharedFirst(e) : savedOn(e).find((x) => x.id === NOW)) ?? builtOn(e, builtIn(e), [])[0];
/** What is being done to a floor, even if nobody has gone to it yet */
const doingOn = (e: Space) => pendingOnes.get(e.id) ?? { goes: structuredClone(firstOn(e)), past: [], future: [], savedOnes: savedOn(e), unsaved: false };
/** All that can be opened on a floor */
const everyOn = (e: Space) => [...builtOn(e, originalOn(e), savedOn(e)), ...ideasOn(e, originalOn(e), savedOn(e)), ...savedOn(e)];
/** Those of the proposals of the home that decorate, by id: they are seen as one more layout, today's with that proposal. Those that change several floors are building work. */
const IDEAS = new Map(ALL.flatMap((e) => e.proposals.filter((p) => !p.house)).map((p) => [`proposal-${p.id}`, p]));
const isIdea = (id: string) => IDEAS.has(id);
/** The last ones worked out for each floor, and what from */
const ideasDone = new Map<SpaceId, { from: string; all: Variant[] }>();
/** Today's design of a floor, as it is saved */
const todayOn = (e: Space, original: Variant[], savedOnes: Variant[]): Variant => {
  const built = builtOn(e, original, savedOnes);
  return built.find((x) => x.id === NOW) ?? built[0];
};
/** The layouts of the proposals on a floor. A floor has those of all of them, so that the design is the same on all the floors. */
function ideasOn(e: Space, original: Variant[], savedOnes: Variant[]): Variant[] {
  if (!original.length || !IDEAS.size) return [];
  const today = todayOn(e, original, savedOnes);
  const from = JSON.stringify(today);
  const done = ideasDone.get(e.id);
  if (done?.from === from) return done.all;
  const all = [...IDEAS].map(([id, p]) => {
    const { locked: _, adjust: _a, base: _b, ...v } = structuredClone(today);
    if (e.proposals.some((q) => q.id === p.id && !q.house) && !v.proposals.includes(p.id)) toggleProposal(v, p.id, e.data, e.layout, e.proposals);
    return { ...v, id, name: p.name, ...(today.base?.works && { base: { works: today.base.works } }) };
  });
  ideasDone.set(e.id, { from, all });
  return all;
}
/** Whether what a floor looks like is not what is saved */
const isUnsaved = (e: Space, goes: Variant) => {
  const before = everyOn(e).find((x) => x.id === goes.id);
  return !before || !sameDesign(goes, before);
};
/** What was read of the designs of each space, to have them at once when going to it */
const readOnes = new Map<SpaceId, Variant[]>();
/** What is saved, as it is in its files, and the plans that come out of it */
let files: Filed[] = [];
let everRead = false;
/** How often what others have saved is asked for, in milliseconds */
const EVERY = 10_000;
/** Today's design, and its plan. They are of the whole house, as all the others. */
const NOW = currentId(savedUnder(ALL[0]));
const NOW_PLAN = nowPlan(savedUnder(ALL[0]));
let plans = readPlans([], ALL).plans;
/** The plan a layout belongs to. What is not in any goes with that of today. */
const planOf = (v: Variant) => plans.find((p) => p.id === v.of) ?? plans[0];
/** The plan that opens on entering the home */
const mainPlan = () => plans.find((p) => p.main) ?? plans[0];
function readFiles() {
  const read = readPlans(files, ALL);
  plans = read.plans;
  for (const e of ALL) {
    const own = read.layouts.map((parts) => parts.get(e.id)!);
    readOnes.set(e.id, own);
    const left = pendingOnes.get(e.id);
    if (left) left.savedOnes = own;
  }
}
/** With a link, the designs it shows, in its order. Those of links from before are of one floor: the others are as the first one of each. */
const SHARED = DATA.session?.shared && (() => {
  const several = ALL.length > 1;
  const of = (d: { space: string; id: string; variant?: unknown }): Parts | null => {
    if (d.variant) return partsIn(several && spaceOf(d.variant) !== WHOLE ? { ...(d.variant as object), space: WHOLE, floors: { [d.space]: d.variant } } : d.variant, ALL);
    const parts = ALL.map((e) => [e.id, builtIn(e).find((g) => (g.id === 'empty') === (d.id === 'empty'))] as const).filter((x): x is [string, Variant] => !!x[1]);
    return parts.length === ALL.length ? new Map(parts) : null;
  };
  const all = DATA.session.shared.flatMap((d) => {
    const parts = of(d);
    return parts ? [{ d, parts }] : [];
  });
  const r = all.map(({ d, parts }) => (d.space === WHOLE || !several ? parts : new Map(ALL.map((e) => {
    const part = (e.id === d.space ? parts : all.find((x) => x.d.space === e.id)?.parts ?? parts).get(e.id)!;
    const { id, name } = parts.get(e.id)!;
    return [e.id, { ...part, id: d.variant ? `${d.space}-${id}` : id, name }];
  }))));
  // Today's of each floor is only one
  return r.filter((a, i) => !r.slice(0, i).some((b) => ALL.every((e) => sameDesign(a.get(e.id)!, b.get(e.id)!))));
})();
const sharedFirst = (e: Space) => SHARED?.[0]?.get(e.id);
/** The saved designs of a space or, with a link, those it shows */
const savedOn = (e: Space): Variant[] => pendingOnes.get(e.id)?.savedOnes ?? readOnes.get(e.id) ?? SHARED?.map((parts) => parts.get(e.id)!) ?? [];
/** What a space always has. With a link, only what it shows. */
const originalOn = (e: Space) => (SHARED ? [] : builtIn(e));
/** Today's can be changed: what is saved on it takes the place of what the files say, which is still there to go back to */
const builtOn = (e: Space, original: Variant[], savedOnes: Variant[]) => original.map((g): Variant => {
  const own = g.id === NOW && savedOnes.find((x) => x.id === g.id);
  if (own) return { ...own, name: g.name };
  // Those without a file also go on today's plan
  const { works } = plans[0];
  return { ...withWorks(g, structuredClone(works), e), of: NOW_PLAN, ...(!sameWorks(works) && { base: { works } }) };
});

/** Connects the finishes, chosen item and variants panels to the viewer. */
export function setUpChanges(viewer: Viewer, space: Space, goTo: (zone: string, item?: boolean) => void) {
  const { data: home, style: BASE, layout: LAYOUT, derived: DERIVED, proposals: PROPOSALS } = space;
  const isHere = (e: Space) => e.id === space.id;
  const mainOne = home.rooms[0]?.id ?? '';
  /** The home itself is being drawn, and not a plan of it: it is building work all along */
  const drawing = !!home.drawing;
  if (drawing) building = told = true;
  setUpSteppers();
  // What was being changed here before moving to the other space
  const prior = pendingOnes.get(space.id);
  /** What every home has, and the one it opens with: today's or, if it is only a plan, the empty one */
  // With a link, only the designs it shows, starting with the first one
  const ORIGINAL = originalOn(space);
  let savedOnes = savedOn(space);
  const built = () => builtOn(space, ORIGINAL, savedOnes);
  /** The proposals of the home, as layouts */
  const ideas = () => ideasOn(space, ORIGINAL, savedOnes);
  /** Those someone has given a name to */
  const named = () => savedOnes.filter((x) => SHARED || x.id !== NOW);
  const start = () => sharedFirst(space) ?? built()[0] ?? builtIn(space)[0];
  let goes: Variant = prior?.goes ?? structuredClone(start());
  let past: Variant[] = prior?.past ?? [];
  let future: Variant[] = prior?.future ?? [];
  let comparing = false;
  let store: Store | null = null;
  let chosen: Furniture | null = null;
  /** The layout or plan whose actions are open */
  let acting = '';
  /** When moving to the other space the panels no longer belong to this one, even if something is still to arrive */
  let vivid = true;
  const zonesOn = (e: Space) => new Map((isHere(e) ? [...viewer.home.rooms, ...viewer.home.terraces] : namedZones(e)).filter((z) => !z.shared).map((z) => [z.id, z.name]));
  /** The other floors, and the garages: they always have the same design as this one */
  const otherFloors = ALL.filter((e) => !isHere(e));
  /** What is on show, floor by floor */
  const partsNow = (): Parts => new Map(ALL.map((e) => [e.id, isHere(e) ? goes : doingOn(e).goes]));
  const worksNow = () => worksOf(partsNow(), ALL);
  /** All of a saved design, or of one that every home has */
  const partsById = (id: string): Parts => new Map(ALL.map((e) => [e.id, everyOn(e).find((x) => x.id === id)!]));
  comparedWhole = false;
  /** In building work only what belongs to it moves, and when decorating, everything else. Lights do not go with the furniture under them. */
  const inMode = (d: Layout): Layout => ({ ...d, furniture: d.furniture.map((m) => {
    if (!isPoint(m)) return building ? { ...m, locked: true } : m;
    const { group: _, cluster: _c, ...rest } = m;
    return { ...rest, locked: !building };
  }) });
  const shown = () => {
    const { style, layout } = apply(BASE, DERIVED, LAYOUT, comparing ? start() : goes, PROPOSALS, home);
    return { style, layout: inMode(layout) };
  };
  /** Whether where it is belongs to the building work */
  const isOfWorks = (m: Furniture) => (isPart(m) ? isWork(m) : isPoint(m));
  /** The finishes it starts from: today's or, in the empty home, cement */
  const starting = () => startOf(BASE, comparing ? start() : goes);

  const openableOn = (e: Space) => [...everyOn(e), ...(broughtOnes.has(goes.id) ? [broughtOnes.get(goes.id)!.get(e.id)!] : [])];
  /** Brings the other floors to the design that is on here, and to its stairs. True if some of them has changed. */
  function align() {
    let changed = false;
    for (const e of otherFloors) {
      const now = doingOn(e);
      const next = follow(e, now, goes, space, openableOn(e));
      if (!next) continue;
      pendingOnes.set(e.id, { ...now, goes: next.goes, past: next.past, future: next.future, unsaved: !NO_SAVE && isUnsaved(e, next.goes) });
      changed = true;
    }
    if (comparing !== comparedWhole) changed = true;
    comparedWhole = comparing;
    return changed;
  }
  function dressUp() {
    const others = align();
    const { style, layout } = shown();
    viewer.dressUp(style, layout);
    findClashes();
    if (others) viewer.refreshFloors();
    if (chosen) chosen = viewer.item(chosen.id) ?? null;
    paint();
  }
  /** What collides here by what has been done, which can be looked at but not saved */
  let clash = new Map<string, string[]>();
  /** What was worked out for the other floors, which do not change while this one does */
  const clashOf = new Map<SpaceId, { goes: string; some: boolean }>();
  /** Another floor of the same design where something collides */
  let clashOn: Space | undefined;
  /** What was said on the card about it */
  let clashSaid = '';
  function findClashes() {
    const on = (e: Space, goes: Variant, saved: Variant[]) => clashes(goes, [...builtIn(e), ...saved.filter((x) => x.id === goes.id && !x.adjust)], e.data, e.layout, e.proposals);
    clash = VIEW_ONLY ? new Map() : on(space, goes, savedOnes);
    clashOn = VIEW_ONLY ? undefined : otherFloors.find((e) => {
      const it = pendingOnes.get(e.id)?.goes;
      if (!it) return false;
      const key = JSON.stringify([it, savedOn(e).find((x) => x.id === it.id)]);
      if (clashOf.get(e.id)?.goes !== key) clashOf.set(e.id, { goes: key, some: on(e, it, savedOn(e)).size > 0 });
      return clashOf.get(e.id)!.some;
    });
    viewer.showClashes(comparing ? [] : [...clash.keys()]);
  }
  const clashText = () => (clash.size > 1 ? t('{0} things collide', clash.size) : clash.size ? t('One thing collides') : clashOn ? t('Something collides on another floor: {0}', clashOn.name) : '');
  /** What keeps it from being saved. Furniture does not stop building work: it stays where it is, marked, until it has another place. */
  const stopText = () => {
    if (!building || DECORATES) return clashText();
    const n = [...clash.keys()].filter((id) => { const m = viewer.item(id); return m && isOfWorks(m); }).length;
    return n > 1 ? t('{0} things collide', n) : n ? t('One thing collides') : '';
  };
  /** Goes to what collides, one after another */
  const showClash = () => {
    const ids = [...clash.keys()];
    const id = ids[(ids.indexOf(chosen?.id ?? '') + 1) % ids.length];
    const m = id && viewer.item(id);
    if (!m) return;
    if (chosen?.id !== id) viewer.choose(id);
    if (viewer.viewMode === 'interior') goTo(m.room, true);
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-clash]')) b.addEventListener('click', showClash);
  function remember() {
    past = [...past.slice(1 - STEPS), structuredClone(goes)];
    future = [];
  }
  /** Applies a change and leaves it in the undo list. Consecutive changes of one control count as one. */
  let lastOne = '';
  function change(key: string, f: (v: Variant) => void) {
    if (VIEW_ONLY) return;
    if (key !== lastOne || !key) remember();
    lastOne = key;
    comparing = false;
    state('');
    const before = building ? structuredClone(goes) : undefined;
    f(goes);
    const note = [alsoSaid, before && makeRoom(before)].filter(Boolean).join(' ');
    alsoSaid = '';
    dressUp();
    if (note) say(note);
  }
  /** What has to be said of a change together with what it leaves without a place */
  let alsoSaid = '';
  /** What has its pipes in the wall or in the floor */
  const PIPED = /^(base-units|kitchen-base|inset-sink|dishwasher|toilet|bidet|bathtub|shower|shower-tray|shower-fitting|bath-filler|washbasin|(wall-)?vanity|wall-basin|wall-hung-basin|bathroom-cabinet|wall-bathroom-cabinet|washer|washing-machine|boiler)$/;
  /** When walls, doors or windows change, what no longer fits waits for another place, and what fits again goes back to its own. What to say about it. */
  function makeRoom(before: Variant): string {
    const built = (v: Variant) => JSON.stringify([v.plan?.walls, v.plan?.limits, v.plan?.openings, v.proposals]);
    if (built(before) === built(goes)) return '';
    const known = [...builtIn(space), ...savedOnes.filter((x) => x.id === goes.id && !x.adjust), before];
    const waited = new Set([...waitingFixtures(before, space), ...waitingFurniture(before, space)].map((m) => m.id));
    bringBack(goes, known, space);
    setAside(goes, known, space);
    const now = [...waitingFixtures(goes, space), ...waitingFurniture(goes, space)];
    const gone = now.filter((m) => !waited.has(m.id));
    const back = [...waited].filter((id) => !now.some((m) => m.id === id)).length;
    return [
      gone.length > 1 ? t('{0} pieces no longer fit: they are in “To place”.', gone.length) : gone.length ? t('One piece no longer fits: it is in “To place”.') : '',
      gone.some((m) => PIPED.test(m.type)) ? t('Moving a kitchen or a bathroom means moving its pipes too.') : '',
      back > 1 ? t('{0} pieces are back in their place.', back) : back ? t('One piece is back in its place.') : '',
    ].filter(Boolean).join(' ');
  }

  // --- What is waiting for another place ---
  let waitingKey = '';
  function listWaiting() {
    const all = comparing || VIEW_ONLY ? [] : [...waitingFixtures(goes, space), ...waitingFurniture(goes, space)];
    const stuck = comparing || VIEW_ONLY ? [] : [...clash.keys()].filter((id) => { const m = viewer.item(id); return m && !isPoint(m); });
    $('to-place').hidden = !all.length && !stuck.length;
    $('to-place').querySelector('summary')!.textContent = t('To place ({0})', all.length);
    $('set-aside').hidden = !stuck.length;
    // The same list stays as it is: one of its pieces may be being dragged
    const key = JSON.stringify(all);
    if (key === waitingKey) return;
    waitingKey = key;
    $('to-place-list').replaceChildren(...sets(all).map(({ m, others }) => {
      const li = document.createElement('li');
      const photo = isPart(m) ? icon(signOf(m)) : Object.assign(document.createElement('span'), { className: 'tone photo' });
      if (!isPart(m)) (photo as HTMLElement).append(thumbnailOf(m));
      const name = text('span', m.name);
      if (others.length) name.append(text('small', others.length > 1 ? t('With {0} more things', others.length) : t('With one more thing')));
      if (PIPED.test(m.type)) name.append(text('small', t('Its pipes have to be moved too')));
      const b = option(() => putPlaced(m, others), photo, name);
      b.className = 'choose';
      li.append(b);
      if (!isPart(m)) bringable(b, viewer.isHere, () => (building ? null : bringWaiting(m, others)));
      const x = option(() => change('', (v) => {
        for (const q of [m, ...others]) {
          if (isPart(q)) removeFixture(v, q.id);
          else {
            wait(v, q.id, false);
            extract(v, q.id, true);
          }
        }
      }), icon('bin'));
      x.className = 'ico';
      x.title = t('Remove');
      x.setAttribute('aria-label', `${x.title}: ${m.name}`);
      li.append(x);
      return li;
    }));
  }
  /** Puts in the design what was waiting. Where it was, what was on it goes back too. */
  function unwait(moved: Furniture[], own = false) {
    change('', (v) => {
      for (const q of moved) if (isPart(q)) waitFixture(v, q.id, false);
      put(v, moved);
      for (const q of moved) if (!isPart(q)) wait(v, q.id, false);
      if (own) bringBack(v, [...builtIn(space), structuredClone(v)], space);
    });
    if (!building) viewer.choose(moved[0].id);
    say(t('Placed: {0}.', moved[0].name));
  }
  /** A piece in a place with what was with it. Null if something does not fit. */
  function withOthers(m: Furniture, a: Furniture, others: Furniture[]): Furniture[] | null {
    const free = (q: Furniture) => ({ ...q, locked: false, waiting: undefined });
    const all = [...shown().layout.furniture, ...[m, ...others].map(free)];
    const r = tryOut(free(m), free(a), all, viewer.home, viewer.name);
    return r.problems.length || r.movedOnes.some((q) => wallMissing(q, viewer.home).length) ? null : [r.movedOnes.find((q) => q.id === m.id)!, ...r.movedOnes.filter((q) => q.id !== m.id)];
  }
  /** The nearest place in a room to a point where a whole set fits, such as a table with its chairs */
  function spotForAll(m: Furniture, others: Furniture[], room: string, near: Point): Furniture[] | null {
    const z = [...viewer.home.rooms, ...viewer.home.terraces].find((q) => q.id === room);
    if (!z || driving({ ...m, locked: false }) !== 'floor') return null;
    const [xs, zs] = [0, 1].map((i) => z.polygon.map((p) => p[i]));
    const places: Point[] = [];
    for (let x = Math.min(...xs) + 0.2; x < Math.max(...xs); x += 0.2) for (let y = Math.min(...zs) + 0.2; y < Math.max(...zs); y += 0.2) if (inside([x, y], z.polygon)) places.push([cm(x), cm(y)]);
    const far = (p: Point) => Math.hypot(p[0] - near[0], p[1] - near[1]);
    for (const center of places.sort((a, b) => far(a) - far(b))) for (const turn of [m.turn, (m.turn + 90) % 360]) {
      const r = withOthers(m, { ...m, center, turn, room }, others);
      if (r) return r;
    }
    return null;
  }
  function putPlaced(m: Furniture, others: Furniture[]) {
    const own = roomFor(viewer.home, m.room, m.center);
    const room = where.value && !$('row-where').hidden ? where.value : own;
    if (isPart(m)) {
      const a = placeOf(goes, m.id, space, room);
      if (a) return unwait([a], a.center.every((n, i) => n === m.center[i]));
    } else {
      const back = room === own && (withOthers(m, { ...m, room }, others) ?? withOthers(m, { ...m, room }, []));
      if (back) return unwait(back, true);
      const spot = viewer.spotFor({ ...m, locked: false, waiting: undefined }, room);
      const moved = spot && (withOthers(m, spot, others) ?? (others.length ? spotForAll(m, others, room, spot.center) : null) ?? withOthers(m, spot, []));
      if (moved) return unwait(moved);
    }
    say(t('There is no room for “{0}” in: {1}. Remove something first, or choose another room.', m.name, (zonesOn(space).get(room) ?? '').toLowerCase()));
  }
  /** Drags what was waiting to a place of the house */
  function bringWaiting(m: Furniture, others: Furniture[]): Bringing {
    viewer.choose(null);
    return {
      over: (at) => void (at ? viewer.bring({ ...m, locked: false, waiting: undefined }, ...at) : viewer.leave()),
      cancel: () => void viewer.leave(),
      drop() {
        const r = viewer.leave();
        if (!r) return;
        if (!r.stays) return say(reasonText(r.problems));
        if (where.value) where.value = r.m.room;
        unwait(withOthers(m, r.m, others) ?? [r.m]);
      },
    };
  }
  $('set-aside').addEventListener('click', () => change('', (v) => void setAside(v, [...builtIn(space), ...savedOnes.filter((x) => x.id === v.id && !x.adjust)], space)));

  // --- Room ---
  const where = $<HTMLSelectElement>('where');
  /** Called when the rooms have other names or other walls */
  let onNames: (zones: Zone[]) => void = () => {};
  let namesNow = '';
  function putNames() {
    const zones = [...viewer.home.rooms, ...viewer.home.terraces];
    const names = JSON.stringify(zones.map((z) => [z.id, z.name, z.polygon]));
    if (names === namesNow) return;
    namesNow = names;
    const { value } = where;
    where.replaceChildren(new Option(space.whole, ''), ...[...zonesOn(space)].map(([id, n]) => new Option(n, id)));
    where.value = zonesOn(space).has(value) ? value : '';
    onNames(zones);
  }
  putNames();
  $('go-where').addEventListener('click', () => where.value && goTo(where.value));
  $('as-today').addEventListener('click', () => change('', (v) => asToday(v, where.value)));
  // --- Proposals of the home that change several floors: they are building work, and are chosen from any floor ---
  const plural = (n: number, one: string, several: string) => (n === 1 ? one : several.replace('#', String(n)));
  /** What is locked on a floor and would move */
  const heldOn = (e: Space, before: Variant, after: Variant) => {
    const [now, then] = [before, after].map((v) => apply(e.style, e.derived, e.layout, v, e.proposals, e.data).layout.furniture);
    const fixed = now.filter((m) => m.locked);
    return fixed.filter((m) => !then.some((q) => q.id === m.id) || heldOnes(then.filter((q) => q.id === m.id), fixed, '').length);
  };
  const choose = (f: (v: Variant) => Setting) => {
    // What is locked stays where it is, whatever the layout says
    const trial = structuredClone(goes);
    f(trial);
    const followed = otherFloors.flatMap((e) => {
      const now = doingOn(e);
      const next = follow(e, now, trial, space, openableOn(e));
      return next ? [{ e, before: now.goes, next }] : [];
    });
    const held = [...heldOn(space, goes, trial), ...followed.flatMap(({ e, before, next }) => heldOn(e, before, next.goes))];
    if (held.length) return say(t('It would move something locked: {0}. Unlock it first.', new Intl.ListFormat(LANG).format(held.map((m) => m.name.toLowerCase()))));
    change('', (v) => {
    const all = [f(v), ...followed.flatMap(({ next }) => next.setting ?? [])];
    const replaced = [...new Set(all.flatMap((s) => s.replaced))];
    const [returned, outside] = (['returned', 'outside'] as const).map((k) => all.reduce((n, s) => n + s[k], 0));
    const notices = [
      replaced.length && t('Replaces {0}.', new Intl.ListFormat(LANG).format(replaced)),
      returned && plural(returned, t('An item you had moved no longer fitted and has gone back to its place.'), t('# items you had moved no longer fitted and have gone back to their place.')),
      outside && plural(outside, t('An item you had added no longer fitted and has been removed.'), t('# items you had added no longer fitted and have been removed.')),
    ].filter(Boolean);
    if (notices.length) say(notices.join(' '));
    });
  };
  // Whoever only looks has the designs on their own, without the panel
  if (VIEW_ONLY) $('to-look').append($('variants'));
  /** Those that change several floors */
  const forAll = otherFloors.length ? PROPOSALS.filter((p) => p.house) : [];
  const wholeTitle = () => Object.assign(text('p', t('Whole house')), { className: 'floor' });
  const ofAll = forAll.map((p) => {
    const collision = text('em', '');
    const where = ALL.filter((e) => {
      const { id: _, name: _n, reason: _r, base: _b, house: _h, ...changes } = e.proposals.find((x) => x.id === p.id)!;
      return Object.keys(changes).length;
    });
    const b = option(() => choose((v) => toggleWhole(v, p, space, ALL)), text('strong', p.name), text('span', `${where.map((e) => e.name).join(', ')}. `), text('span', p.reason), collision);
    return { p, b, collision };
  });
  if (ofAll.length) {
    const box = document.createElement('div');
    box.append(wholeTitle(), ...ofAll.map(({ b }) => b));
    $('works-designs').append(box);
  }
  /** Why two proposals do not go together; worked out once per pair */
  const pairs = new Map<string, string | null>();
  const stickBetween = (e: Space, a: DerivedLayout, b: DerivedLayout) => {
    const k = [e.id, ...[a.id, b.id].sort()].join('|');
    if (!pairs.has(k)) pairs.set(k, incompatible(e.data, e.layout, a, b));
    return pairs.get(k)!;
  };
  /** What a proposal replaces if it is chosen, and why. One of the whole house has to fit on every floor. */
  const inTheWay = (p: DerivedLayout) => {
    const r = new Map<string, string>();
    for (const e of p.house ? ALL : [space]) {
      const part = e.proposals.find((x) => x.id === p.id)!;
      const on = isHere(e) ? goes : pendingOnes.get(e.id)?.goes ?? firstOn(e);
      for (const q of e.proposals.filter((x) => on.proposals.includes(x.id))) {
        const why = stickBetween(e, q, part);
        if (why && !r.has(q.name)) r.set(q.name, why);
      }
    }
    return [...r];
  };

  // --- Materials, by surface ---
  let surface: Covering = 'floor';
  /** The only wall of the room that is being changed, or all of them */
  let onlyWall = '';
  const CLASSES = [FROM_HOUSE, ...new Set(MATERIALS.map((m) => m.kind).filter((c) => c !== FROM_HOUSE))];
  const isTerrace = (id: string) => home.terraces.some((t) => t.id === id);
  const hasSkirting = (id: string) => shown().style.rooms[id]?.skirting;
  /** Doors or windows of the chosen room, or all of them */
  const openingsHere = (s: 'doors' | 'windows') => [
    ...viewer.planParts().filter((m) => m.part === 'opening' && joineryOf(m as Pick<Opening, 'type'>) === s && (!where.value || m.rooms.includes(where.value))).map((m) => m.id),
    ...(s === 'windows' ? skylightsOf(home).filter((q) => !where.value || zoneAt(q.middle, home)?.id === where.value).map((q) => q.id) : []),
  ];
  /** Where a surface is changed: in the chosen room or in those that have it. Doors and windows, one by one. */
  function destinations(s: Covering): string[] {
    if (s === 'doors' || s === 'windows') return openingsHere(s);
    if (s === 'skirting') {
      const inner = home.rooms.filter((e) => !e.shared).map((e) => e.id);
      if (where.value) return inner.filter((id) => id === where.value);
      const withIt = inner.filter((id) => starting().rooms[id]?.skirting || hasSkirting(id));
      return withIt.length ? withIt : inner;
    }
    const work = withFixed(home, shown().layout);
    if (!where.value) return range(s, starting(), work);
    const owns = s === 'floor' || (!isTerrace(where.value) && (s === 'wall' || withPiece(s, builtInOf(work)).includes(where.value)));
    return owns ? [where.value] : [];
  }
  /** The walls of the chosen room that can be changed one by one */
  const wallsHere = () => (where.value ? wallSides(viewer.home).filter((w) => w.room === where.value && (w.length > 0.3 || w.key === onlyWall)) : []);
  /** What was chosen for a surface in one of its places */
  const chosenAt = (v: Variant, s: Covering, id: string): Placed | undefined =>
    s === 'doors' || s === 'windows' ? v.openings?.[id] : s === 'wall' && onlyWall ? v.rooms[id]?.walls?.[onlyWall] : v.rooms[id]?.[s];
  function write(v: Variant, s: Covering, id: string, p: Placed) {
    const some = Object.keys(p).length > 0;
    if (s === 'doors' || s === 'windows') {
      const { [id]: _, ...rest } = v.openings ?? {};
      v.openings = some ? { ...rest, [id]: p } : rest;
    } else if (s === 'wall' && onlyWall) {
      const { [onlyWall]: _, ...rest } = v.rooms[id]?.walls ?? {};
      v.rooms[id] = { ...v.rooms[id], walls: some ? { ...rest, [onlyWall]: p } : rest };
    } else {
      const { [s]: _, ...e }: RoomLook = v.rooms[id] ?? {};
      v.rooms[id] = some ? { ...e, [s]: p } : e;
    }
  }
  /** Changes what is on a surface; with nothing, it goes back to today's or to what the style says */
  const putAt = (key: string, f: (p: Placed) => Placed) => {
    const ids = destinations(surface);
    const s = surface;
    const has = new Set(ids.filter(hasSkirting));
    change(key, (v) => {
      for (const id of ids) {
        const { on, height, ...before }: SkirtingLook = chosenAt(v, s, id) ?? {};
        const p = f(before);
        // Choosing a material for a skirting board that is not there puts it
        const yes = s === 'skirting' && Object.keys(p).length && !has.has(id) ? true : on;
        write(v, s, id, { ...p, ...(yes !== undefined && { on: yes }), ...(height !== undefined && { height }) } as Placed);
      }
    });
  };
  const putSkirting = (key: string, look: Pick<SkirtingLook, 'on' | 'height'>) => {
    const ids = destinations('skirting');
    change(key, (v) => {
      for (const id of ids) write(v, 'skirting', id, { ...v.rooms[id]?.skirting, ...look } as Placed);
    });
  };
  const [skirtingOn, skirtingTall, wallSide] = [$<HTMLInputElement>('skirting-on'), $<HTMLInputElement>('skirting-height'), $<HTMLSelectElement>('wall-side')];
  [skirtingTall.min, skirtingTall.max] = SKIRTING_LIMITS.map((n) => String(Math.round(n * 100)));
  skirtingOn.addEventListener('change', () => putSkirting('', { on: skirtingOn.checked }));
  skirtingTall.addEventListener('input', () => {
    const height = lengthIn(skirtingTall);
    if (!Number.isNaN(height)) putSkirting(`skirting|${where.value}`, { height });
  });
  wallSide.addEventListener('change', () => {
    onlyWall = wallSide.value;
    paint();
  });
  viewer.onTapWall = ({ room, key, skirting }) => {
    // What it looks like is not building work
    if (building || home.rooms.find((e) => e.id === room)?.shared) return;
    where.value = room;
    surface = skirting ? 'skirting' : 'wall';
    onlyWall = skirting ? '' : key;
    ofRailings = false;
    $('t-materials').click();
  };
  const LOOKS: Record<Side, () => string> = { S: () => t('At the top of the plan'), N: () => t('At the bottom of the plan'), E: () => t('On the left of the plan'), W: () => t('On the right of the plan') };
  const wallName = (w: WallSide) => `${w.look ? LOOKS[w.look]() : w.key.endsWith(':in') ? t('Curved, inner side') : t('Curved, outer side')}, ${long(w.length)}`;
  const sin = (p: Placed, k: keyof Placed) => {
    const { [k]: _, ...q } = p;
    return q;
  };
  /** Swatches are drawn one by one, without blocking the page */
  let queue: { img: HTMLImageElement; def: MaterialDef }[] = [];
  let busyDrawing = false;
  function drawSwatches() {
    queue = queue.filter((x) => x.img.isConnected);
    busyDrawing = !!queue.length;
    if (!busyDrawing) return;
    const i = queue.findIndex((x) => isVisible(x.img));
    if (i < 0) return void setTimeout(drawSwatches, LOOK);
    const [x] = queue.splice(i, 1);
    x.img.src = swatchOf(x.def);
    setTimeout(drawSwatches, 8);
  }
  function materialTile(materialName: string, detail: string, def: MaterialDef, f: () => void) {
    const photo = document.createElement('span');
    photo.className = 'photo';
    photo.style.background = def.color;
    const img = Object.assign(document.createElement('img'), { alt: '' });
    photo.append(img);
    const drawn = drawnSwatch(def);
    if (drawn) img.src = drawn;
    else queue.push({ img, def });
    const b = option(f, photo, text('span', materialName));
    if (detail) b.append(text('small', detail));
    return b;
  }
  const ofSurface = COVERINGS.map(([s, n]) => {
    const b = option(() => {
      surface = s;
      onlyWall = '';
      ofRailings = false;
      paint();
    }, n);
    $('surfaces').append(b);
    return { s, b };
  });
  // Railings are chosen beside the surfaces, but they are types and not materials
  let ofRailings = false;
  const railingTab = option(() => {
    ofRailings = true;
    paint();
  }, t('Railing'));
  $('surfaces').append(railingTab);
  const [railing, railingTone] = [$<HTMLSelectElement>('railing-design'), $<HTMLInputElement>('railing-color')];
  /** The railings of the chosen room or, without one, all of them */
  const railingsHere = () => withRailing(withFixed(home, shown().layout)).filter((r) => !where.value || r.room === where.value);
  const changeRailings = (look: RailingLook | null, key = '') => {
    const ids = railingsHere().map((r) => r.id);
    change(key, (v) => {
      if (look) v.plan = joinPlans(v.plan, { railings: Object.fromEntries(ids.map((id) => [id, look])) });
      else for (const id of ids) delete v.plan?.railings?.[id];
    });
  };
  railing.addEventListener('change', () => changeRailings({ design: railing.value as RailingDesign }));
  railingTone.addEventListener('input', () => changeRailings({ color: railingTone.value }, `railing|${where.value}`));
  $('railing-back').addEventListener('click', () => changeRailings(null));
  function paintRailings() {
    const list = railingsHere();
    railingTab.hidden = !list.length;
    if (!list.length) ofRailings = false;
    railingTab.setAttribute('aria-pressed', String(ofRailings));
    $('of-railings').hidden = !ofRailings;
    $('of-materials').hidden = ofRailings;
    if (!ofRailings) return;
    const designs = new Set(list.map((r) => railingDesign(r.look, r.stairs)));
    // Several that are not alike have none in common to show
    railing.replaceChildren(...(designs.size > 1 ? [new Option(t('Several'), '')] : []), ...RAILING_DESIGNS.map((d) => new Option(d.name(), d.id)));
    railing.value = designs.size > 1 ? '' : [...designs][0];
    if (document.activeElement !== railingTone) railingTone.value = railingColor(list[0].look, list[0].stairs);
    $('railing-back').hidden = comparing || !list.some((r) => goes.plan?.railings?.[r.id]);
    $('railings-note').textContent = !where.value && list.length > 1 ? t('Changes every railing on this floor.') : list[0].stairs ? t('The steps, and the hole they come out of, are each changed on their own floor.') : '';
  }
  const kind = $<HTMLSelectElement>('kind');
  kind.addEventListener('change', () => paint());
  /** What the grid holds, so as not to rebuild it on every change */
  let lattice = '';
  let tileCards: { id: string; b: HTMLButtonElement }[] = [];
  function paintMaterials(e: ReturnType<typeof shown>['style']) {
    const base = starting();
    const old = comparing || space.bare || isTerrace(where.value) ? undefined : oldLook(goes, DERIVED, where.value);
    $('old-look').hidden = !old;
    $('old-look-note').textContent = old === 'cement' ? t('What has not been changed yet is in the colour of cement.') : t('Some colours here come from a style or a palette, which can no longer be chosen. What you have changed one by one stays.');
    for (const { s, b } of ofSurface) b.hidden = !destinations(s).length;
    if (!destinations(surface).length) surface = 'floor';
    paintRailings();
    for (const { s, b } of ofSurface) b.setAttribute('aria-pressed', String(s === surface && !ofRailings));
    // Rows as even as they can be, with no gap at the end: five are three and two
    const tabs = [...ofSurface.map((q) => q.b), railingTab].filter((b) => !b.hidden);
    const rows = Math.ceil(tabs.length / 4);
    const first = Math.ceil(tabs.length / rows);
    tabs.forEach((b, i) => {
      const row = Math.floor(i / first);
      b.style.gridColumn = `span ${12 / Math.min(first, tabs.length - row * first)}`;
    });
    const s = surface;
    const ids = destinations(s);
    const ref = ids[0];
    const sides = s === 'wall' && !ofRailings ? wallsHere() : [];
    $('of-wall').hidden = sides.length < 2;
    wallSide.replaceChildren(new Option(t('All of them'), ''), ...sides.map((w) => new Option(wallName(w), w.key)));
    wallSide.value = onlyWall;
    viewer.markWall(onlyWall && !ofRailings && !$('s-materials').hidden ? { room: where.value, key: onlyWall } : null);
    $('of-skirting').hidden = s !== 'skirting';
    if (s === 'skirting') {
      skirtingOn.checked = !!e.rooms[ref]?.skirting;
      $('skirting-tall').hidden = !skirtingOn.checked;
      if (document.activeElement !== skirtingTall) showLength(skirtingTall, e.rooms[ref]?.skirtingHeight ?? SKIRTING);
    }
    /** These have what they are made of apart from the finishes of the room */
    const apart = isJoinery(s) || !!onlyWall;
    const opening = (style: Style, from: Home) => joineryDef(style, from.walls.flatMap((m) => m.openings ?? []).find((h) => h.id === ref) ?? { id: ref, type: 'window' });
    const key = apart ? undefined : e.rooms[ref]?.[s as Surface];
    const today = s === 'doors' || s === 'windows' ? opening(base, home) : s === 'skirting' ? skirtingOf(base, ref) : onlyWall ? defOf(e, ref, 'wall') : (s === 'worktop' || s === 'fronts') && !base.rooms[ref]?.[s] ? currentPiece(s, builtInOf(withFixed(home, shown().layout)), ref) : defOf(base, ref, s);
    const def = s === 'doors' || s === 'windows' ? opening(e, viewer.home) : s === 'skirting' ? skirtingOf(e, ref) : onlyWall ? (e.materials[e.rooms[ref]?.walls?.[onlyWall] ?? ''] ?? today) : key ? defOf(e, ref, s) : today;
    const placement = comparing ? undefined : chosenAt(goes, s, ref);
    // Which catalogue material is on show, whether chosen by the person or by the style
    const current = placement?.material ?? key?.split('|')[0];
    const own = apart ? undefined : base.rooms[ref]?.[s as Surface];
    const ofToday = !placement?.material && (apart || [own, s].includes(key?.split('|')[0]));
    // What it already has comes up once, as today's
    const possible = materialsFor(s).filter((m) => m.id !== own);
    const kinds = CLASSES.filter((c) => possible.some((m) => m.kind === c));
    if (kind.dataset.suits !== s) {
      kind.dataset.suits = s;
      kind.replaceChildren(new Option(t('All materials'), ''), ...kinds.map((c) => new Option(c, c)));
    }
    const newItem = JSON.stringify([s, kind.value, own, today, !!onlyWall]);
    if (newItem !== lattice) {
      lattice = newItem;
      const oneOf = (m: Material) => ({ id: m.id, b: materialTile(m.name, [m.mark, sizeLabel(m.def)].filter(Boolean).join(', '), m.def, () => putAt('', () => ({ material: m.id }))) });
      const now = { id: '', b: materialTile(onlyWall ? t('Like the rest of the room') : base.rooms[ref] === BASE.rooms[ref] ? t('As it is today') : t('Cement'), sizeLabel(today), today, () => putAt('', () => ({}))) };
      tileCards = [...(kind.value ? [] : [now]), ...possible.filter((m) => !kind.value || m.kind === kind.value).map(oneOf)];
      $('materials').replaceChildren(...tileCards.map((t) => t.b));
      if (!busyDrawing) {
        busyDrawing = true;
        setTimeout(drawSwatches, 30);
      }
    }
    for (const { id, b } of tileCards) b.setAttribute('aria-pressed', String(id ? id === current && !ofToday : ofToday));

    // Colours that go with that material, and any other
    const free = document.activeElement?.id === 'other-tone' ? (document.activeElement as HTMLInputElement) : null;
    if (free) free.value = def.color;
    else {
      const other = Object.assign(document.createElement('input'), { type: 'color', id: 'other-tone', title: t('Another colour'), value: def.color });
      other.setAttribute('aria-label', t('Another colour'));
      const tryOut = () => putAt(`tint|${s}|${where.value}|${onlyWall}`, (p) => ({ ...p, color: other.value }));
      // A pattern takes a while to redraw: plain ones change while choosing, and the rest at the end
      if (def.type === 'plain') other.addEventListener('input', tryOut);
      other.addEventListener('change', tryOut);
      $('tones').replaceChildren(...colorsOf(def, s).map((c) => {
        const b = option(() => putAt('', (p) => ({ ...p, color: c.color })));
        b.title = c.name;
        b.setAttribute('aria-label', c.name);
        b.style.background = c.color;
        b.setAttribute('aria-pressed', String(c.color === def.color));
        return b;
      }), other);
    }
    $('original-tone').hidden = !placement?.color;

    const g = turnList(def, s);
    const loose = s === 'worktop' || s === 'fronts';
    const square = !!def.piece && def.piece[0] === def.piece[1];
    $('turn-block').hidden = !g.length;
    const inHerringbone = withHerringbone(def, s);
    const placedSet = [...g.map((n) => [n, false] as const), ...(inHerringbone ? [[0, true], [90, true]] as const : [])];
    $('turns').replaceChildren(...placedSet.map(([n, herringbone]) => {
      const b = option(() => putAt('', (p) => ({ ...sin(p, 'herringbone'), turn: n, ...((herringbone || def.herringbone) && { herringbone }) })), herringbone ? (n ? t('Vertical herringbone') : t('Horizontal herringbone')) : n === 45 ? t('Diagonal') : square ? t('Straight') : loose ? (n ? t('Crosswise') : t('Lengthwise')) : n ? t('Vertical') : t('Horizontal'));
      b.setAttribute('aria-pressed', String((def.turn ?? 0) === n && (inHerringbone && !!def.herringbone) === herringbone));
      return b;
    }));
    /** Some rooms are not reached by the whole house, because they have another kind of floor or wall */
    const apartFromIt = !where.value && (s === 'wall' || (s === 'floor' && wooden(base).length > 0)) && [...zonesOn(space).keys()].some((id) => !ids.includes(id));
    $('materials-note').textContent = [
      apartFromIt && (s === 'floor' ? t('Changes every wooden floor.') : t('Changes every painted wall.')),
      s === 'wall' && where.value && !onlyWall && sides.length > 1 && t('Tap a wall in the house to change only that one.'),
      s === 'doors' && (where.value ? t('Changes every door of this room, on both sides.') : t('Changes every door on this floor.')),
      s === 'windows' && (where.value ? t('Changes every window of this room.') : t('Changes every window on this floor.')),
      (s === 'doors' || s === 'windows') && t('To change only one, tap it in the house and use its card.'),
      s === 'skirting' && !where.value && t('Changes the skirting board of every room that has one.'),
      apartFromIt && t('For the kitchen, bathrooms or terraces, choose the room above.'),
      s === 'fronts' && t('These are the doors and drawers of the kitchen, wardrobes and washbasins. Tap loose furniture to change it.'),
      s === 'floor' && g.length > 1 && !square && t('The direction is the one seen in the floor plan.'),
      inHerringbone && def.herringbone && def.type === 'wood' && !def.joint && t('In herringbone, long planks are cut to about {0}.', IMPERIAL ? '2 ft' : '60 cm'),
    ].filter(Boolean).join(' ');
  }
  $('original-tone').addEventListener('click', () => putAt('', (p) => sin(p, 'color')));
  where.addEventListener('change', () => {
    onlyWall = '';
    paint();
  });

  // --- Furniture of the room ---
  const isNew = (id: string) => !!goes.added?.some((n) => n.id === id);
  const remove = (id: string, yes: boolean) => change('', (v) => extract(v, id, yes));
  function extract(v: Variant, id: string, yes: boolean) {
    if (isNew(id)) {
      v.added = v.added!.filter((n) => n.id !== id);
      delete v.furniture[id];
      return;
    }
    const { removed: _, ...m } = v.furniture[id] ?? {};
    v.furniture[id] = yes ? { ...m, removed: true } : m;
  }
  function listAll(all: Furniture[]) {
    const removedOnes = layoutOf(LAYOUT, goes, PROPOSALS, home).furniture.filter((m) => !comparing && !isPoint(m) && goes.furniture[m.id]?.removed);
    const here = (m: Furniture) => (!where.value || m.room === where.value);
    const row = (m: Furniture, outside: boolean) => {
      const li = document.createElement('li');
      const tone = document.createElement('span');
      tone.className = 'tone';
      const colors = m.colors as string[] | undefined;
      tone.style.background = colors ? `linear-gradient(135deg, ${colors[0]} 50%, ${colors[1] ?? colors[0]} 50%)` : (m.color ?? m.usual ?? TONE[m.type] ?? '#8b8f8a');
      const b = option(() => (outside ? remove(m.id, false) : gathered ? viewer.onGather(m.id) : viewer.choose(m.id)), tone, text('span', m.name));
      b.className = `choose${outside ? ' outside' : ''}`;
      b.setAttribute('aria-pressed', String(chosen?.id === m.id || !!gathered?.has(m.id)));
      const locked = !outside && isLocked(m);
      const wired = isPoint(m);
      const x = option(() => (wired ? toWorks(m) : locked ? hold(m, false) : remove(m.id, !outside)), icon(outside ? 'back' : wired ? 'works' : locked ? 'lock' : 'bin'));
      x.className = 'ico';
      x.title = outside ? t('Put back') : wired ? t('Move it in Building work') : locked ? t('Unlock') : t('Remove');
      x.setAttribute('aria-label', `${x.title}: ${m.name}`);
      tone.append(thumbnailOf(m));
      li.append(b, ...(wired && DECORATES ? [] : [x]));
      return li;
    };
    const placements = all.filter(here);
    const rows = [...placements.map((m) => row(m, false)), ...removedOnes.filter(here).map((m) => row(m, true))];
    $('furniture-list').replaceChildren(...rows);
    $('no-furniture').hidden = rows.length > 0;
    listWaiting();
    listPlan();
    listWorks(all);
    $('clear').hidden = !where.value || !placements.length;
    $('remove-pictures').hidden = !where.value || !placements.some((m) => m.type === 'picture');
  }

  // --- Parts of the plan and padlocks ---
  /** The parts of the plan before moving any by hand */
  const planBefore = () => partsOf(withFixed(home, layoutOf(LAYOUT, { ...goes, plan: undefined, fittings: undefined }, PROPOSALS)));
  const lightOf = (id: string) => [id.slice(0, id.lastIndexOf('#')), id.slice(id.lastIndexOf('#') + 1)];
  /** Whether a part has been moved by hand */
  const changedPart = (m: Part) => {
    if (comparing) return false;
    if (m.part === 'wall') return !!goes.plan?.walls?.[m.id] && home.walls.some((q) => q.id === m.id);
    // One that the plan has added has nowhere to go back to
    if (m.part === 'opening' && goes.plan?.openings?.[m.id]?.wall) return false;
    if (m.part !== 'light') return !!(m.part === 'opening' ? goes.plan?.openings : goes.plan?.fixtures)?.[m.id];
    const [light, key] = lightOf(m.id);
    return goes.plan?.lights?.[light]?.[key] !== undefined;
  };
  function listPlan() {
    const here = (m: Part) => !where.value || m.rooms.includes(where.value);
    const row = (m: Part) => {
      const li = document.createElement('li');
      const b = option(() => viewer.choose(m.id), icon(signOf(m)), text('span', m.name));
      b.className = 'choose';
      b.setAttribute('aria-pressed', String(chosen?.id === m.id));
      const x = option(() => (isWork(m) ? toWorks(m) : hold(m, !m.locked)), icon(isWork(m) ? 'works' : m.locked ? 'lock' : 'unlock'));
      x.className = 'ico';
      x.title = isWork(m) ? t('Move it in Building work') : m.locked ? t('Unlock') : t('Lock');
      x.setAttribute('aria-label', `${x.title}: ${m.name}`);
      li.append(b, ...(isWork(m) && DECORATES ? [] : [x]));
      if (mayTake(m)) li.append(small(m, 'bin', t('Remove'), () => take(m)));
      return li;
    };
    const gone = (m: Part) => {
      const li = document.createElement('li');
      const b = option(() => putBack(m), icon(signOf(m)), text('span', m.name));
      b.className = 'choose outside';
      li.append(b, small(m, 'back', t('Put back'), () => putBack(m)));
      return li;
    };
    const rows = [...viewer.planParts().filter(here).map(row), ...fixturesGone().filter((m) => !isWork(m) && here(m)).map(gone)];
    $('plan-list').replaceChildren(...rows);
    $('of-plan').hidden = !rows.length;
  }
  /** A button of a list with only its sign */
  const small = (m: Furniture, sign: string, title: string, f: () => void) => {
    const b = Object.assign(option(f, icon(sign)), { className: 'ico', title });
    b.setAttribute('aria-label', `${title}: ${m.name}`);
    return b;
  };
  /** What is built in and has been taken away */
  const fixturesGone = () => (!comparing && Object.values(goes.plan?.fixtures ?? {}).some((c) => c.removed) ? planBefore().filter((m) => m.part === 'fixture' && goes.plan!.fixtures![m.id]?.removed) : []);
  const signOf = (m: Furniture) => (isPart(m) && m.part === 'wall' ? 'wall' : m.type === 'socket' || m.type === 'switch' ? 'socket' : isPoint(m) || (isPart(m) && m.part === 'light') ? 'bulb' : m.type === 'window' ? 'window' : isPart(m) && m.part === 'opening' ? 'door' : isPart(m) && isRadiator(m) ? 'radiator' : 'unit');
  /** What belongs to the building work, with what has been taken away from it */
  function listWorks(all: Furniture[]) {
    if (!building) return;
    const parts = viewer.planParts();
    const lightsGone = parts.length && goes.plan?.lights ? planBefore().filter((m) => m.part === 'light' && goes.plan!.lights![lightOf(m.id)[0]]?.[lightOf(m.id)[1]] === null) : [];
    const pointsGone = layoutOf(LAYOUT, { ...goes, plan: { ...goes.plan, points: undefined } }, PROPOSALS, home).furniture.filter((m) => isPoint(m) && (goes.plan?.points?.[m.id]?.removed || goes.furniture[m.id]?.removed));
    const closedOnes = planBefore().filter((m) => m.part === 'opening' && goes.plan?.openings?.[m.id]?.removed);
    const here = (m: Furniture) => !where.value || (isPart(m) ? m.rooms.includes(where.value) : m.room === where.value);
    const row = (m: Furniture, outside: boolean) => {
      const li = document.createElement('li');
      const b = option(() => (outside ? putBack(m) : viewer.choose(m.id)), icon(signOf(m)), text('span', m.name));
      b.className = `choose${outside ? ' outside' : ''}`;
      b.setAttribute('aria-pressed', String(chosen?.id === m.id));
      li.append(b);
      if (!outside && !canTake(m)) return li;
      const x = option(() => (outside ? putBack(m) : take(m)), icon(outside ? 'back' : 'bin'));
      x.className = 'ico';
      x.title = outside ? t('Put back') : t('Remove');
      x.setAttribute('aria-label', `${x.title}: ${m.name}`);
      li.append(x);
      return li;
    };
    $('works-list').replaceChildren(
      ...[...parts.filter(isWork), ...all.filter(isPoint)].filter(here).map((m) => row(m, false)),
      ...(comparing ? [] : [...closedOnes, ...fixturesGone().filter(isWork), ...lightsGone, ...pointsGone]).filter(here).map((m) => row(m, true)),
    );
    paintRoom();
    $('walls-gone').replaceChildren(...(comparing ? [] : wallParts(home, home).filter((m) => goes.plan?.walls?.[m.id]?.removed)).map((m) => row(m, true)));
  }
  // --- The room that is being changed ---
  let roomId = '';
  const roomPick = $<HTMLSelectElement>('room-pick');
  const roomName = $<HTMLInputElement>('room-name');
  const roomJoin = $<HTMLSelectElement>('room-join');
  const roomNow = () => [...viewer.home.rooms, ...viewer.home.terraces].find((z) => z.id === roomId && !z.shared);
  const apartFrom = (z: Zone, q: Zone) => openedUp(home, viewer.home, goes.plan?.limits, z, q);
  function paintRoom() {
    const all = [...viewer.home.rooms, ...viewer.home.terraces].filter((z) => !z.shared);
    roomPick.replaceChildren(new Option(t('Choose a room'), ''), ...all.map((z) => new Option(z.name, z.id)));
    const z = roomNow();
    roomPick.value = z?.id ?? '';
    $('room-card').hidden = !z;
    if (!z) return;
    const own = [...home.rooms, ...home.terraces].find((q) => q.id === z.id)?.name ?? z.name;
    if (document.activeElement !== roomName) roomName.value = z.name;
    roomName.placeholder = own;
    const inside = viewer.home.rooms.find((q) => q.id === z.id);
    $('room-size').textContent = `${area(z.surface)}${inside ? ` · ${t('Ceiling at {0}', long(inside.ceiling, { minimumFractionDigits: 2 }))}` : ''}`;
    const others = inside ? viewer.home.rooms.filter((q) => q !== inside && !q.shared && apartFrom(inside, q)) : [];
    $('room-divide').hidden = !inside;
    roomJoin.hidden = !others.length;
    roomJoin.replaceChildren(new Option(t('Join with…'), ''), ...others.map((q) => new Option(q.name, q.id)));
  }
  function chooseZone(id: string) {
    roomId = id;
    paintRoom();
    viewer.repaint();
  }
  roomPick.addEventListener('change', () => {
    const { value } = roomPick;
    viewer.choose(null);
    chooseZone(value);
  });
  roomName.maxLength = NAME;
  roomName.addEventListener('keydown', (e) => e.key === 'Enter' && roomName.blur());
  roomName.addEventListener('change', () => {
    const z = roomNow();
    if (!z) return;
    const own = roomName.placeholder;
    const name = roomName.value.trim();
    roomName.value = name || own;
    change('', (v) => {
      const { [z.id]: { name: _ = '', ...place } = {}, ...rest } = v.plan?.rooms ?? {};
      // Where it is stays written even without a name
      const next = { ...((name && name !== own) || place.from ? { name: name || own } : {}), ...place };
      v.plan = { ...v.plan, rooms: Object.keys(next).length ? { ...rest, [z.id]: next } : rest };
    });
  });
  $('room-divide').addEventListener('click', () => tools.pick('straight'));
  roomJoin.addEventListener('change', () => {
    const z = roomNow();
    const other = viewer.home.rooms.find((q) => q.id === roomJoin.value);
    roomJoin.value = '';
    const r = z && other && apartFrom(z, other);
    if (!r) return;
    const plan = { ...goes.plan, limits: r.limits, openings: { ...goes.plan?.openings, ...Object.fromEntries(r.closed.map((id) => [id, { removed: true as const }])) } };
    void giveWalls(tryThese(r.walls, z.id, plan), '', blindsIn(r.closed), undefined, { plan }).then((done) => done && chooseZone(viewer.home.rooms.some((q) => q.id === z.id) ? z.id : other.id));
  });

  // --- Building work or decorating ---
  /** Called when changing from one to the other */
  let onMode: () => void = () => {};
  /** Goes to see the plan from above */
  let onPlan: () => void = () => {};
  const notice = $<HTMLDialogElement>('building');
  /** Goes to building work, saying what it means the first time, or back to decorating. False if it stays as it was. */
  async function setBuilding(yes: boolean): Promise<boolean> {
    if (yes === building) return true;
    if (yes && DECORATES) return false;
    if (yes && !told) {
      if (notice.open) return false;
      notice.returnValue = '';
      notice.showModal();
      await new Promise((done) => notice.addEventListener('close', done, { once: true }));
      if (notice.returnValue !== 'yes' || !vivid) return false;
      told = true;
    }
    if (gathered) gatherNoMore();
    tools.pick('pick');
    building = viewer.building = yes;
    acting = '';
    // Furniture is only to be seen through
    if (chosen && (yes ? !isOfWorks(chosen) : isPart(chosen) && chosen.part === 'wall')) viewer.choose(null);
    notify('');
    offerCatalog();
    onMode();
    // In building work the tools come first
    $<HTMLDetailsElement>('to-place').open = !yes;
    dressUp();
    return true;
  }
  /** Goes to move something that belongs to the building work */
  async function toWorks(m: Furniture) {
    if ((await setBuilding(true)) && viewer.item(m.id) && chosen?.id !== m.id) viewer.choose(m.id);
  }
  $('card-mode').addEventListener('click', () => void setBuilding(!building));
  viewer.building = building;

  // --- Sockets, switches and lights, which are in the plan ---
  const canTake = (m: Furniture) => (isPart(m) ? m.part === 'light' || m.part === 'fixture' || (m.part === 'wall' && !fixedWall(home, m.id)) || (building && m.part === 'opening' && !onlyWayIn(viewer.home, m.id)) : isPoint(m));
  /** Whether it can be taken away in this mode. With its padlock closed, what is built in stays. */
  const mayTake = (m: Furniture) => canTake(m) && isOfWorks(m) === building && !(isPart(m) && isLocked(m));
  /** Takes away a part of the plan, or a point. What was on a fixture waits for another place. */
  function take(m: Furniture) {
    if (isPart(m) && m.part === 'wall') return void takeWall(m.id);
    if (isPart(m) && m.part === 'opening') return closeUp(m);
    if (!isPart(m) || m.part !== 'fixture') return change('', (v) => takePoint(v, m.id));
    const on = withLoad(m, shown().layout.furniture).filter((q) => q.id !== m.id && !isPoint(q));
    if (on.length) alsoSaid = on.length > 1 ? t('What was on it is in “To place”: {0} pieces.', on.length) : t('What was on it is in “To place”: {0}.', on[0].name);
    change('', (v) => {
      removeFixture(v, m.id);
      for (const q of on) wait(v, q.id, true);
    });
  }
  /** What a layout from before says of where a point is */
  const PLACE = ['center', 'turn', 'room', 'y', 'size', 'removed'];
  const withoutPlace = (v: Variant, id: string) => {
    if (!v.furniture[id]) return;
    v.furniture[id] = Object.fromEntries(Object.entries(v.furniture[id]).filter(([k]) => !PLACE.includes(k)));
    if (!Object.keys(v.furniture[id]).length) delete v.furniture[id];
  };
  const putPoint = (v: Variant, id: string, p: PointPlace) => {
    v.plan = { ...v.plan, points: { ...v.plan?.points, [id]: p } };
  };
  /** Writes in the plan where a point is. One that was in the layout, from before, goes to the plan. */
  function placePoint(v: Variant, m: Furniture) {
    if (spotlightAt(home, m.id)) return void (v.plan = joinPlans(v.plan, pointChange(m.id, m.center)));
    const from = v.plan?.points?.[m.id]?.from ?? v.added?.find((n) => n.id === m.id)?.from;
    if (v.added) v.added = v.added.filter((n) => n.id !== m.id);
    withoutPlace(v, m.id);
    putPoint(v, m.id, { ...(from && { from }), room: m.room, center: m.center, turn: m.turn, ...(m.y !== undefined && { y: m.y }), ...(isStrip(m) && { size: m.size }) });
  }
  function takePoint(v: Variant, id: string) {
    if (spotlightAt(home, id)) return void (v.plan = joinPlans(v.plan, pointChange(id, null)));
    const isAdded = v.added?.some((n) => n.id === id);
    if (!isAdded && !v.plan?.points?.[id]?.from) return putPoint(v, id, { removed: true });
    if (isAdded) v.added = v.added!.filter((n) => n.id !== id);
    for (const all of [v.plan?.points, v.furniture, v.fittings, v.lights]) delete all?.[id];
  }
  const isStrip = (m: Furniture) => m.type === 'wall-strip' || (m.type === 'ceiling-fitting' && m.design === 'strip');
  /** Whether a point is not where the home has it */
  const changedPoint = (m: Furniture) => {
    const [light, key] = lightOf(m.id);
    const p = goes.plan?.points?.[m.id];
    return !comparing && ((!!p && !p.from) || goes.plan?.lights?.[light]?.[key] !== undefined || (!isNew(m.id) && PLACE.some((k) => k in (goes.furniture[m.id] ?? {}))));
  };
  /** Closes or opens the padlock of an item, or of its whole sofa */
  function hold(m: Furniture, yes: boolean) {
    notify('');
    if (isPart(m)) {
      viewer.unlock(m.id, !yes);
      if (chosen?.id === m.id) return viewer.choose(m.id);
      return paint();
    }
    const ids = chosen?.id === m.id ? together() : [m.id];
    change('', (v) => {
      for (const id of ids) {
        const { locked: _, ...rest } = v.furniture[id] ?? {};
        v.furniture[id] = yes ? { ...rest, locked: yes } : m.locked && LAYOUT.furniture.some((q) => q.id === id && q.locked) ? { ...rest, locked: false } : rest;
      }
    });
  }
  /** Takes a part of the plan back to where the house has it */
  function putBack(m: Furniture) {
    if (!isPart(m)) return change('', (v) => {
      const [light, key] = lightOf(m.id);
      delete v.plan?.points?.[m.id];
      delete v.plan?.lights?.[light]?.[key];
      withoutPlace(v, m.id);
    });
    if (m.part === 'wall') {
      const own = home.walls.find((q) => q.id === m.id)!;
      return void giveWalls(tryThese(withBack(viewer.home.walls, own, home.walls)));
    }
    if (m.part === 'fixture' && goes.plan?.fixtures?.[m.id]?.removed) {
      const own = m.moves === 'still' ? null : placeOf(goes, m.id, space);
      const a = own ?? (m.moves === 'still' ? null : placeOf(goes, m.id, space, roomFor(viewer.home, m.room, m.center)));
      if (!a && m.moves !== 'still') return say(t('There is no room for “{0}” in: {1}. Remove something first.', m.name, (zonesOn(space).get(roomFor(viewer.home, m.room, m.center)) ?? '').toLowerCase()));
      notify('');
      return change('', (v) => {
        waitFixture(v, m.id, false);
        if (a && !own) put(v, [a]);
        // What was on it goes back too
        else if (own) bringBack(v, [...builtIn(space), structuredClone(v)], space);
      });
    }
    const before = planBefore().find((q) => q.id === m.id);
    if (!before) return;
    const now = viewer.planParts().find((q) => q.id === m.id);
    const r = now ? tryPart(now, before, shown().layout.furniture, viewer.home, viewer.name) : { movedOnes: [], problems: [] };
    if (r.problems.length) return say(reasonText(r.problems));
    notify('');
    change('', (v) => {
      put(v, r.movedOnes.filter((q) => !isPart(q)));
      for (const q of r.movedOnes) if (q.type === 'blind' || q.type === 'curtain') {
        const { center: _c, size: _s, y: _y, end: _e, turn: _t, room: _r, ...rest } = v.furniture[q.id];
        v.furniture[q.id] = rest;
      }
      if (m.part === 'light') {
        const [light, key] = lightOf(m.id);
        delete v.plan!.lights![light][key];
      } else delete (m.part === 'opening' ? v.plan!.openings : v.plan!.fixtures)![m.id];
    });
  }

  // --- Walls ---
  const tryThese = (walls: Wall[], stays?: string, plan = goes.plan) => tryWalls(walls, shown().layout.furniture, viewer.home, home, plan, viewer.name, stays);
  /** What is answered to leave two rooms as they are, with a limit where the wall was */
  const OPEN = ' open';
  /** Which of the rooms that join gives its name to the other. Null if they do not join after all. */
  function askWhich(rooms: Zone[], open = false): Promise<string | null> {
    const d = $<HTMLDialogElement>('joining');
    const all = [...rooms, ...(open ? [{ id: OPEN, name: t('Neither: they stay as two, open onto each other') }] : [])];
    $('joining-rooms').replaceChildren(...all.map((z, i) => {
      const l = Object.assign(document.createElement('label'), { className: 'check' });
      l.append(Object.assign(document.createElement('input'), { type: 'radio', name: 'joining', value: z.id, checked: !i }), text('span', z.name));
      return l;
    }));
    const yes = d.querySelector('.primary')!;
    $('joining-rooms').onchange = () => (yes.textContent = d.querySelector<HTMLInputElement>('input:checked')!.value === OPEN ? t('Leave it open') : t('Join them'));
    yes.textContent = t('Join them');
    d.returnValue = '';
    d.showModal();
    return new Promise((done) => d.addEventListener('close', () => done(d.returnValue === 'yes' ? d.querySelector<HTMLInputElement>('input:checked')!.value : null), { once: true }));
  }
  /** Writes in the plan the walls that have been tried, once it is known what the rooms that come out are called. False if it stays as it was. */
  async function giveWalls(r: WallTrial, key = '', dressing: Furniture[] = [], how?: 'further', { plan = goes.plan, instead }: { plan?: PlanChanges; instead?: Rect } = {}): Promise<boolean> {
    const fail = (why: string) => {
      dressUp();
      if (chosen) notify(why);
      else say(why);
      return false;
    };
    if (r.problems.length) return fail(reasonText(r.problems, how));
    let { edit, movedOnes, aside = [] } = r;
    if (edit.joined.length) {
      const [{ id, gone }] = edit.joined;
      const stays = await askWhich([viewer.home.rooms.find((z) => z.id === id)!, ...gone], !!instead);
      if (!vivid) return false;
      if (!stays) return dressUp(), false;
      if (stays === OPEN) {
        plan = { ...plan, limits: { ...plan?.limits, [newIn('limit', Object.keys(plan?.limits ?? {}))]: { line: instead! } } };
        r = tryThese(r.walls, undefined, plan);
        if (r.problems.length) return fail(reasonText(r.problems));
        ({ edit, movedOnes, aside = [] } = r);
      } else if (stays !== id) ({ edit, movedOnes, aside = [] } = tryThese(r.walls, stays, plan));
    }
    const rooms = { ...edit.plan.rooms };
    for (const id of edit.made) {
      const z = edit.home.rooms.find((q) => q.id === id)!;
      // A room that has just closed can be left with its number and named later
      if (!z.from && !drawing) continue;
      const note = z.from ? t('“{0}” is divided in two. What is the other part called, the one of {1}?', viewer.home.rooms.find((q) => q.id === z.from)?.name ?? z.name, area(z.surface, {})) : t('The walls close a room of {0}. What is it called?', area(z.surface, {}));
      const name = await askName(t('A new room'), z.name, { note, taken: edit.home.rooms.filter((q) => q !== z).map((q) => q.name) });
      if (!vivid) return false;
      if (!name && !z.from) continue;
      if (!name) return dressUp(), false;
      rooms[id] = { ...rooms[id], name: name.name };
    }
    notify('');
    // Sockets and switches that are left with no wall behind are taken away with it
    const loose: Furniture[] = [];
    const along: Furniture[] = [];
    const wrong = (m: Furniture, v: Home) => wallMissing(m, v).length + problems(m, [], v).length > 0;
    for (const m of shown().layout.furniture.filter(isPoint)) {
      // Its room may be another one now
      const went = movedOnes.find((q) => q.id === m.id) ?? m;
      const now = { ...went, room: roomFor(edit.home, went.room, went.center) };
      if (!wrong(now, edit.home) || wrong(m, viewer.home)) continue;
      // First a little to one side: along its wall when it was left in a corner, or away from the new one on the ceiling
      const above = driving(m) === 'ceiling';
      const turn = (now.turn * Math.PI) / 180;
      const ways = [[Math.cos(turn), -Math.sin(turn)], ...(above ? [[Math.sin(turn), Math.cos(turn)]] : [])].flatMap(([x, z]) => [[x, z], [-x, -z]]);
      const near = [0.05, 0.1, 0.15, 0.2, ...(above ? [0.3, 0.4] : [])].flatMap((d) => ways.map(([x, z]): Furniture => ({ ...now, center: [now.center[0] + d * x, now.center[1] + d * z] }))).find((q) => !wrong(q, edit.home));
      // A light can be given another place, but a socket is of its wall
      if (!near && above) continue;
      if (near) along.push(near);
      else loose.push(m);
    }
    if (loose.length) alsoSaid = (loose.length > 1 ? t('{0} sockets, switches or lights have gone with the wall. You can undo it.', loose.length) : t('A socket, switch or light has gone with the wall. You can undo it.'));
    change(key, (v) => {
      put(v, [...movedOnes.filter((m) => ![...loose, ...along].some((q) => q.id === m.id)), ...along]);
      for (const m of loose) takePoint(v, m.id);
      // What is built in and has a wall through it waits for another place, with what is on it
      for (const id of aside) {
        const m = viewer.planParts().find((q) => q.id === id);
        for (const q of m ? withLoad(m, shown().layout.furniture) : []) if (q.id !== id && !isPoint(q)) wait(v, q.id, true);
        waitFixture(v, id, true);
      }
      const there = new Set(r.walls.map((m) => m.id));
      const openings = Object.fromEntries(Object.entries(plan?.openings ?? {}).filter(([, h]) => !h.wall || there.has(h.wall)));
      v.plan = { ...v.plan, walls: edit.plan.walls, limits: edit.plan.limits, rooms, openings };
      // It starts with the finishes of the room it comes from
      for (const id of edit.made) {
        const look = v.rooms[edit.home.rooms.find((q) => q.id === id)!.from ?? ''];
        if (look) v.rooms[id] = structuredClone(look);
      }
      for (const q of dressing) extract(v, q.id, true);
    });
    return true;
  }
  const blindsIn = (ids: string[]) => ids.flatMap((id) => blindsOf(viewer.home, id, shown().layout.furniture));
  function takeWall(id: string) {
    const gone = viewer.home.walls.find((q) => q.id === id)!;
    return giveWalls(tryThese(without(viewer.home.walls, id, (m) => !fixedWall(home, m.id))), '', blindsIn((gone.openings ?? []).map((h) => h.id)), undefined, gone.arc ? {} : { instead: middleLine(gone) });
  }
  /** The line along the middle of a wall */
  const middleLine = ({ rect: [a, b, c, d] }: Wall): Rect => (c - a >= d - b ? [a, cm((b + d) / 2), c, cm((b + d) / 2)] : [cm((a + c) / 2), b, cm((a + c) / 2), d]);
  const cm = (n: number) => Math.round(n * 1000) / 1000;
  /** Closes up a door or a window. One of the home can be put back. */
  function closeUp(m: Furniture) {
    const blinds = blindsIn([m.id]);
    change('', (v) => {
      const { [m.id]: own, ...rest } = v.plan?.openings ?? {};
      v.plan = { ...v.plan, openings: own?.wall ? rest : { ...rest, [m.id]: { removed: true } } };
      delete v.openings?.[m.id];
      for (const q of blinds) extract(v, q.id, true);
    });
  }
  /** Opens a door or a window in a wall, as near as it can be to a point */
  function openIn(type: 'door' | 'window' | 'balcony-door', wallId: string, near?: Point) {
    const wall = wallOf(wallId);
    if (wall.type === 'pillar' || wall.type === 'shaft') return say(whyFixed('building'));
    if (wall.arc) return say(t('Curved walls cannot have doors or windows yet.'));
    const id = newIn(type, [...[...home.walls, ...viewer.home.walls].flatMap((m) => m.openings ?? []).map((h) => h.id), ...Object.keys(goes.plan?.openings ?? {})]);
    const r = newOpening(type, wall, id, shown().layout.furniture.filter(isPoint), viewer.home, near);
    if (!r) return say(t('There is no free stretch for it in this wall.'));
    notify('');
    change('', (v) => (v.plan = joinPlans(v.plan, r)));
    viewer.choose(id);
  }
  for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.addEventListener('click', () => chosen && openIn(b.dataset.open as 'door', chosen.id));
  const wallEnd = $<HTMLSelectElement>('card-end');
  const wallOf = (id: string) => viewer.home.walls.find((q) => q.id === id)!;
  const withWall = (m: Wall) => viewer.home.walls.map((q) => (q.id === m.id ? m : q));
  /** Where the chosen wall was tapped, or its middle */
  const tappedOn = (m: Wall): Point => (viewer.tappedAt && farFrom(m, viewer.tappedAt) < 0.1 ? viewer.tappedAt : heartOfWall(m));
  // --- Drawing the home ---
  /** How thick the walls are drawn, if it has been said: outer ones until a room closes, and inner ones from then on */
  let chosenWidth = 0;
  const width = () => (drawing ? chosenWidth || (viewer.home.rooms.length ? NEW_WALL : OUTER_WALL) : NEW_WALL);
  const paintWidths = () => {
    for (const b of document.querySelectorAll<HTMLElement>('[data-thick]')) b.setAttribute('aria-pressed', String(Number(b.dataset.thick) === width()));
  };
  for (const b of document.querySelectorAll<HTMLElement>('[data-thick]')) b.addEventListener('click', () => {
    chosenWidth = Number(b.dataset.thick);
    paintWidths();
    viewer.repaint();
  });
  $('drawing').hidden = !drawing;
  // Drawing again a home that already has rooms can be left at any time
  $('stop-drawing').hidden = !home.rooms.length;
  $('stop-drawing').addEventListener('click', () => location.replace(location.pathname));
  $('draw-home').addEventListener('click', () => location.assign(`?draw=${space.id}`));
  const ceilingBox = $<HTMLInputElement>('ceiling-cm');
  let ceiling = home.clearHeight;
  if (drawing) showLength(ceilingBox, ceiling);
  ceilingBox.addEventListener('input', () => {
    const n = lengthIn(ceilingBox);
    if (n >= CEILINGS[0] && n <= CEILINGS[1]) ceiling = Math.round(n * 1000) / 1000;
    showLength(ceilingBox, ceiling);
    paint();
  });
  /** Whether there is something to keep */
  const drawnOn = () => past.length > 0 || ceiling !== home.clearHeight;
  let keeping = false;
  /** Writes the home as it has been drawn, and opens it again as any other */
  async function keepDrawing() {
    if (keeping) return;
    if (!viewer.home.rooms.length) return say(t('Close an outline first: the home needs at least one room.'));
    if (stopText()) return say(stopText());
    keeping = true;
    try {
      await saveDrawing(space.id, home, goes.plan, ceiling);
    } catch (err) {
      console.error(err);
      keeping = false;
      return say(err instanceof NotAllowed ? err.message : t('It could not be saved. Try again.'));
    }
    past = [];
    ceiling = home.clearHeight;
    location.replace(location.pathname);
  }

  const tools = setUpWallTools(viewer, {
    thickness: width,
    original: home,
    give: (walls) => giveWalls(tryThese(walls)),
    faultsOf: (walls) => tryThese(walls).problems,
    open: openIn,
    ghost: (type, wallId, near) => {
      const wall = wallOf(wallId);
      if (wall.type === 'pillar' || wall.type === 'shaft') return null;
      const r = newOpening(type, wall, 'ghost', shown().layout.furniture.filter(isPoint), viewer.home, near);
      const h = r && withWalls(viewer.home, r).walls.find((m) => m.id === wallId)?.openings?.find((q) => q.id === 'ghost');
      return h ? { wall, h } : null;
    },
    limits: () => (building && !comparing && !$('s-rooms').hidden ? limitsOf(viewer.home, goes.plan?.limits) : []),
    giveLimits: (all) => {
      const limits = all.reduce((r, { limit, line }) => (limit ? withLimit(r, limit, line) : { ...r, [newIn('limit', Object.keys(r ?? {}))]: { line: line! } }), goes.plan?.limits);
      const plan = { ...goes.plan, limits };
      return giveWalls(tryThese(viewer.home.walls, undefined, plan), '', [], undefined, { plan });
    },
    room: () => (!$('s-rooms').hidden ? roomNow() : undefined),
    onTool: (tool) => {
      for (const b of document.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
      if (tool === 'pick') return;
      if (chosen) viewer.choose(null);
      if (viewer.viewMode !== 'plan') onPlan();
    },
  });
  for (const b of document.querySelectorAll<HTMLElement>('[data-tool]')) b.addEventListener('click', () => tools.pick(b.dataset.tool as Tool));
  viewer.onTapFloor = (p) => {
    if (!$('s-rooms').hidden) chooseZone([...viewer.home.rooms, ...viewer.home.terraces].find((z) => !z.shared && inside(p, z.polygon))?.id ?? '');
  };
  /** Gives the chosen wall another depth */
  function bendWall(depth: number) {
    const m = wallOf(chosen!.id);
    if (m.openings?.length) return notify(t('Curved walls cannot have doors or windows yet.'));
    const bent = tools.bendTo(m, depth);
    if (!bent) return notify(t('It cannot be curved like that.'));
    void giveWalls(tryThese(withWall(bent)));
  }
  const onWall: Record<string, () => void> = {
    split: () => {
      const m = wallOf(chosen!.id);
      const r = inTwo(viewer.home.walls, m.id, tappedOn(m), [...home.walls, ...viewer.home.walls].map((q) => q.id));
      if (!r) return notify(t('It cannot be split there. Tap it where there is no door or window, away from its ends.'));
      void giveWalls(tryThese(r.walls)).then((done) => done && say(t('Split in two. Each piece moves on its own.')));
    },
    branch: () => tools.from(tappedOn(wallOf(chosen!.id))),
    bend: () => {
      const { a, b } = drawnWith(viewer.home, wallOf(chosen!.id));
      const d = firstDepth(a, b);
      const fits = [d, -d, d / 2, -d / 2].find((n) => { const m = tools.bendTo(wallOf(chosen!.id), n); return m && !tryThese(withWall(m)).problems.length; });
      bendWall(fits ?? d);
    },
    remove: () => void takeWall(chosen!.id),
  };
  for (const b of document.querySelectorAll<HTMLElement>('[data-wall]')) b.addEventListener('click', () => chosen && onWall[b.dataset.wall!]());
  $('card-bow-cm').addEventListener('change', (e) => {
    const { depth } = drawnWith(viewer.home, wallOf(chosen!.id));
    const written = lengthIn(e.target as HTMLInputElement);
    if (!Number.isNaN(written)) bendWall(written * (depth < 0 ? -1 : 1));
    else paint();
  });
  /** What of the card is only of walls */
  let wallShown = '';
  function paintWall(m: Furniture) {
    const on = building && isPart(m) && m.part === 'wall';
    for (const id of ['card-wall', 'card-tools']) $(id).hidden = !on;
    if (!on) return;
    const own = wallOf(m.id);
    const fixed = !!fixedWall(home, m.id);
    const still = fixed || !!own.arc;
    $('card-end-row').hidden = still;
    for (const [id, yes] of Object.entries({ split: !still, branch: true, bend: !still && !own.openings?.length, remove: !fixed })) document.querySelector<HTMLElement>(`[data-wall="${id}"]`)!.hidden = !yes;
    for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.hidden = !!own.arc || (b.dataset.open === 'balcony-door' && own.type !== 'facade');
    $('card-bow').hidden = !own.arc || fixed;
    if (own.arc) showLength($('card-bow-cm') as HTMLInputElement, Math.abs(drawnWith(viewer.home, own).depth));
    const beside = roomBeside(viewer.home, own).map((x) => short(Math.round(x.length * 100) / 100));
    $('card-beside').textContent = beside.length ? `${t('Free at each side')}: ${beside.join(' · ')}` : '';
    const ends = still ? [true, true] : heldEnds(viewer.home, own);
    const [before, after] = m.turn ? [t('The one at the top'), t('The one at the bottom')] : [t('The one on the left'), t('The one on the right')];
    const keep = wallShown === m.id ? wallEnd.value : '';
    wallShown = m.id;
    wallEnd.replaceChildren(new Option(before, '-1'), new Option(after, '1'));
    // The one that is loose, if there is only one
    wallEnd.value = keep || (ends[1] && !ends[0] ? '-1' : '1');
  }
  /** Writes another number in a dimension of the plan */
  async function writeMeasure({ of, box }: { of: Measured; box: DOMRect }) {
    const outside = whyFixed('outside');
    let between = 'measure' in of ? of.measure : 'outside' in of ? of.outside : null;
    // While the home is being drawn an outer wall is moved like any other, so a measure of the outside is taken from the inner faces
    let walled = 0;
    if (drawing && between && 'outside' in of) {
      const o = between.axis === 'x' ? 0 : 1;
      const { from, a } = between;
      // The walls that cross the measure, not those that run along it and end there
      const at = (u: number, face: 0 | 2) => viewer.home.walls.find((m) => !m.arc && m.rect[o + 2] - m.rect[o] < m.rect[3 - o] - m.rect[1 - o] && Math.abs(m.rect[o + face] - u) < 0.003);
      const [low, high] = [at(from, 0), at(a, 2)];
      if (!low || !high) return say(t('There is no straight wall at that end of the measure.'));
      walled = low.rect[o + 2] - low.rect[o] + high.rect[o + 2] - high.rect[o];
      between = { ...between, from: low.rect[o + 2], a: high.rect[o] };
    }
    const outer = between && CORRECTS && !drawing ? outerWalls(ALL, space.id, home, between, 'outside' in of) : { from: null, to: null };
    if ('outside' in of && !drawing && !outer.from && !outer.to) return say(outside);
    const all = shown().layout.furniture;
    const part = 'opening' in of ? viewer.planParts().find((q) => q.id === of.opening) : null;
    const now = 'opening' in of ? part?.size[0] : between!.a - between!.from;
    if (!now) return;
    const ends = between && ('measure' in of || drawing) ? behindMeasure(home, viewer.home, between) : null;
    const can = { from: ends?.from ?? outer.from, to: ends?.to ?? outer.to };
    if (between && !can.from && !can.to) return say(outside);
    // The chosen wall moves, if it is one of them, or the one at the end of the measure
    let moves = ((chosen && can.from === chosen.id) || (ends?.from && !ends.to) || !can.to ? 'from' : 'to') as 'from' | 'to' | 'both';
    const arrows = [...document.querySelectorAll<HTMLButtonElement>('#measure-moves button')];
    $('measure-moves').hidden = !between;
    if (between) {
      const upright = between.axis === 'z';
      const names = upright ? { from: t('The wall above moves'), both: t('Both move'), to: t('The wall below moves') } : { from: t('The wall on the left moves'), both: t('Both move'), to: t('The wall on the right moves') };
      const signs = upright ? { from: 'to-top', both: 'both-down', to: 'to-bottom' } : { from: 'to-left', both: 'both', to: 'to-right' };
      const mark = () => arrows.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.moves === moves)));
      for (const b of arrows) {
        const k = b.dataset.moves as typeof moves;
        b.disabled = k === 'both' ? !ends?.from || !ends.to : !can[k];
        b.replaceChildren(icon(signs[k]));
        b.title = b.disabled ? outside : names[k];
        b.setAttribute('aria-label', names[k]);
        b.onclick = () => {
          moves = k;
          mark();
        };
      }
      mark();
    }
    const d = $<HTMLDialogElement>('measure');
    const i = $<HTMLInputElement>('measure-cm');
    showLength(i, now + walled, 1);
    d.returnValue = '';
    d.showModal();
    // Over the number itself, as far as it fits
    const { offsetWidth: w, offsetHeight: h } = d;
    d.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, (box.left + box.right - w) / 2))}px`;
    d.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, (box.top + box.bottom - h) / 2))}px`;
    i.select();
    await new Promise((done) => d.addEventListener('close', done, { once: true }));
    const length = Math.round((lengthIn(i) - walled) * 1000) / 1000;
    if (d.returnValue === 'yes' && Number.isNaN(length)) return say(t('Write it in feet and inches, such as 12′ 6″.'));
    if (d.returnValue !== 'yes' || !vivid || !(length > 0) || Math.abs(length - now) < 0.0005) return;
    if (part) {
      const [[least, most]] = partLimits(part, viewer.home)!;
      if (length < least || length > most) return say(t('It can be between {0} and {1} wide.', short(Math.round(least * 100) / 100), short(Math.round(most * 100) / 100)));
      const r = tryPart(part, { ...part, size: [length, part.size[1], part.size[2]] }, all, viewer.home, viewer.name);
      if (r.problems.length) return say(reasonText(r.problems));
      return place(r.movedOnes);
    }
    const fixed = moves !== 'both' && !ends?.[moves] && can[moves];
    if (fixed) return void correct(fixed, length - now);
    if (!between || !('measure' in of || drawing)) return;
    const r = tryMeasure(between, length, moves, all, viewer.home, home, goes.plan, viewer.name)!;
    if (r.problems.length) return say(reasonText(r.problems));
    // The one that has moved is left chosen, so that it is seen which one it was
    if ((await giveWalls(r)) && chosen?.id !== r.id && viewer.item(r.id)) viewer.choose(r.id);
  }
  /** Puts right a measure of the outside that was wrong, in all the plans at once, saying so before */
  async function correct(wall: string, out: number) {
    if (unsaved()) return say(t('Save or undo your changes first: this changes the outside in all the plans.'));
    if (!store || busy) return say(t('Saving is still getting ready. Try again in a few seconds.'));
    try {
      await refresh(true);
      const r = tryOutside(ALL, files, space.id, wall, out);
      if (!r) return say(IMPERIAL ? t('A measure of the outside can be put right by up to 3′ 3″ at a time.') : t('A measure of the outside can be put right by up to one metre at a time.'));
      if (r.wrong) return say(reasonOf(r.wrong));
      if (r.broken.length) return say(t('The walls of this plan would no longer fit: {0}. Change them first.', r.broken.join(', ')));
      const what = [
        t('The outside is the same for the whole home, so it changes in all its plans ({0}) and layouts ({1}), also in the locked ones. What is against the wall goes with it.', r.plans, r.layouts),
        r.names.length ? t('Something no longer fits in: {0}.', r.names.join(', ')) : t('Everything still fits.'),
        t('It is for a measure that was wrong, not for building work. To go back, write the one there was.'),
      ].join('\n\n');
      if (!(await askSure(t('Put right a measure of the outside'), what, t('Change it in all')))) return;
      if (unsaved()) return;
      busy = true;
      await putRight(space.id, wall, out, r.adjust);
      location.reload();
    } catch (err) {
      busy = false;
      console.error(err);
      say(err instanceof Error && !(err instanceof TypeError) ? err.message : t('It could not be done. Try again.'));
    }
  }
  for (const b of document.querySelectorAll('#measure-moves button')) b.addEventListener('click', () => $<HTMLInputElement>('measure-cm').focus());
  $('measure').addEventListener('click', (e) => e.target === e.currentTarget && $<HTMLDialogElement>('measure').close(''));

  const removeAll = (whichOnes: (m: Furniture) => boolean) => change('', (v) => {
    for (const m of shown().layout.furniture) if ((!where.value || m.room === where.value) && !isLocked(m) && whichOnes(m)) extract(v, m.id, true);
  });
  $('clear').addEventListener('click', () => {
    removeAll(() => true);
    say(t('Room emptied. You can undo it.'));
  });
  $('remove-pictures').addEventListener('click', () => {
    removeAll((m) => m.type === 'picture');
    say(t('No pictures in this room now. You can undo it.'));
  });

  // --- Catalogue ---
  const chooseRoom = () => {
    if (where.value) return;
    where.value = mainOne;
    onlyWall = '';
    paint();
  };
  /** What is built in, low enough for all these rooms. Once in its place it grows up to the ceiling. */
  const underLow = (m: Furniture, rooms: string[]): Furniture => {
    if (!isBuiltIn(m)) return m;
    const lowest = Math.min(m.size[2], ...home.rooms.filter((e) => rooms.includes(e.id)).map((e) => e.ceiling));
    return { ...m, size: [m.size[0], m.size[1], Math.max(lowest, builtInLimits(m)[2][0])] };
  };
  function add(p: CatalogPiece, extra: Partial<New> = {}) {
    const id = `n-${newId().slice(0, 13)}`;
    const made = (room: string): New => ({ id, from: p.id, room, center: [0, 0], turn: 0, ...extra });
    // A curtain goes to the window that is chosen, whatever its room
    const pane = onGlass(p) ? chosenPane(mount(made('')), chosen, where.value, viewer.home) : undefined;
    if (pane) {
      if (where.value) where.value = pane.room;
    } else chooseRoom();
    const zone = pane?.room ?? where.value;
    const base = made(zone);
    const piece = underLow(mount(base), [zone]);
    const hung = driving(piece) === 'wall';
    if (hung && home.terraces.some((t) => t.id === zone)) return say(p.type === 'picture' ? t('Pictures cannot be hung on terraces.') : t('Nothing can be hung on terrace walls.'));
    if (driving(piece) === 'ceiling' && home.terraces.some((t) => t.id === zone)) return say(t('There is no ceiling there to hang it from.'));
    comparing = false;
    // A module goes with the chosen one or, failing that, with the last one in the room, and takes its fabric
    const { furniture } = shown().layout;
    const others = isModule(piece) ? furniture.filter((q) => isModule(q) && q.room === zone && (q.design === piece.design || piece.module === 'pouf')) : [];
    const beside = others.find((q) => q.id === chosen?.id) ?? others.at(-1);
    if (pane && isTaken(pane, piece, furniture, viewer.home)) return say(t(piece.type === 'blind' ? 'That window already has a blind.' : 'That window already has a curtain.'));
    const onIt = pane && hungOn(piece, pane, furniture, viewer.home);
    if (onIt && viewer.issuesOf(onIt).length) return say(reasonText(viewer.issuesOf(onIt)));
    const found = onIt ?? (beside && joinedTo(piece, beside, furniture, viewer.home)) ?? (isModule(piece) && !beside ? firstPlace(piece, (q) => viewer.spotFor(q, zone)) : viewer.spotFor(piece, zone));
    const s = found && isBuiltIn(found) ? toCeiling(found, furniture, viewer.home) : found;
    if (!s && onGlass(piece)) return say(t(piece.type === 'blind' ? 'There is no window without a blind in: {0}.' : 'There is no window without a curtain in: {0}.', zonesOn(space).get(zone)!.toLowerCase()));
    if (!s) return say(t('There is no room for “{0}” in: {1}. Remove something first.', p.name, zonesOn(space).get(zone)!.toLowerCase()));
    settle(base, s, beside);
    say(t('Added: {0}. {1}', p.credit ? p.name : p.name.toLowerCase(), hung ? t('Drag it along the wall.') : onGlass(piece) ? t('Drag it to hang it on another window.') : driving(piece) === 'ceiling' ? t('Drag it along the ceiling.') : t('Drag it to move it, and the button of the ring to turn it.')));
  }
  /** Puts a new piece in the design, where `s` says and with the fabric of the one beside it */
  function settle(base: New, s: Furniture, beside?: Furniture) {
    change('', (v) => {
      if (isPoint(s)) return putPoint(v, base.id, { from: base.from, room: s.room, center: s.center, turn: s.turn, ...(s.y !== undefined && { y: s.y }) });
      v.added = [...(v.added ?? []), { ...base, center: s.center, turn: s.turn, ...(s.y !== undefined && { y: s.y }), ...((onGlass(s) || isBuiltIn(s) || isEnclosure(s) || !!s.leans) && { size: s.size }), ...(s.type === 'blind' && { end: s.end as number }) }];
      if (isEnclosure(s) && s.mirror) v.furniture[base.id] = { mirror: true };
      if (s.leans) v.furniture[base.id] = { leans: true };
      if (beside) v.furniture[base.id] = { ...(beside.finish && { finish: beside.finish }), color: beside.color };
    });
    // Half down, for it to be seen
    if (s.type === 'blind') viewer.lowerBlinds(0.5, [base.id]);
    viewer.choose(base.id);
  }
  /** Drags a piece from the catalogue to a place of the house */
  function bring(p: CatalogPiece): Bringing | null {
    if (VIEW_ONLY) return null;
    viewer.choose(null);
    if (comparing) {
      comparing = false;
      dressUp();
    }
    const shows = $<HTMLInputElement>('show-furniture');
    if (!shows.checked) shows.click();
    const id = `n-${newId().slice(0, 13)}`;
    const rooms = [...home.rooms, ...home.terraces].filter((z) => !z.shared);
    const made: New = { id, from: p.id, room: where.value || rooms[0].id, center: [0, 0], turn: 0 };
    return {
      over: (at) => void (at ? viewer.bring(underLow(mount(made), rooms.map((z) => z.id)), ...at) : viewer.leave()),
      cancel: () => void viewer.leave(),
      drop() {
        const r = viewer.leave();
        if (!r) return;
        if (!r.stays) return say(reasonText(r.problems));
        const { furniture } = shown().layout;
        const m = isBuiltIn(r.m) ? toCeiling(r.m, furniture, viewer.home) : r.m;
        // A module left by a sofa takes its fabric
        const beside = isModule(m) ? furniture.filter((q) => isModule(q) && sofaOf(m, [...furniture, m]).some((o) => o.id === q.id)).at(-1) : undefined;
        if (where.value) where.value = m.room;
        settle({ ...made, room: m.room }, m, beside);
        say(r.problems.length ? reasonText(r.problems) : t('Added: {0}.', p.credit ? p.name : p.name.toLowerCase()));
      },
    };
  }
  const tile = (p: CatalogPiece) => {
    const photo = document.createElement('span');
    photo.className = 'photo';
    const m = { ...p, room: '', center: [0, 0], turn: 0 } as unknown as Furniture;
    photo.append(thumbnailOf(m));
    const b = option(() => add(p), photo, text('span', p.name));
    bringable(b, viewer.isHere, () => bring(p));
    b.title = [t('Add: {0}', p.name), p.maker, p.description].filter(Boolean).join('\n');
    return b;
  };
  const category = $<HTMLSelectElement>('category');
  /** Sockets, switches and lights are added in building work, and everything else when decorating */
  const onOffer = () => FURNITURE_CATALOG.filter((p) => isPoint(p) === building);
  const pictured = () => (building ? [] : PICTURE_CATALOG);
  const categoriesNow = () => [...new Set(onOffer().map((p) => p.category!)), ...(building ? [] : [PICTURES])].sort((a, b) => a.localeCompare(b, LANG));
  const categories = categoriesNow();
  // Everything is offered everywhere, since a home can have its garage on the same floor. In the garage, its things come first.
  const first = space.garage && !building ? t('Garage') : categories[0];
  category.append(...categories.map((c) => new Option(c, c)));
  category.value = categories.includes(first) ? first : categories[0];
  const search = $<HTMLInputElement>('search');
  const searchNow = () => searcher([...onOffer(), ...pictured().map((p) => ({ ...p, category: PICTURES }))], SEARCH_WORDS, inEnglish);
  let found = searchNow();
  const points = searcher(FURNITURE_CATALOG.filter(isPoint), SEARCH_WORDS, inEnglish);
  /** What is written, in the whole catalogue. With nothing written, the category. */
  const viewFound = () => {
    const wanted = search.value.trim();
    category.hidden = !!wanted;
    $('search-note').textContent = '';
    if (!wanted) return viewCategory();
    const { pieces, closest } = found(wanted);
    const wired = points(wanted);
    $('in-works').hidden = building || DECORATES || !wired.pieces.length || wired.closest;
    $('own-print').hidden = true;
    $('search-note').textContent = !pieces.length ? t('There is nothing like “{0}” in the catalogue.', wanted) : closest ? t('Nothing has all of that. These are the closest:') : t('Found: {0}', pieces.length);
    $('catalog').replaceChildren(...pieces.map((p) => {
      const b = tile(p);
      b.append(text('small', p.category!));
      return b;
    }));
  };
  search.addEventListener('input', viewFound);
  search.addEventListener('keydown', (e) => {
    // On a phone, the keyboard covers what was found
    if (e.key === 'Enter') search.blur();
    if (e.key !== 'Escape' || !search.value) return;
    e.preventDefault();
    e.stopPropagation();
    search.value = '';
    viewFound();
  });
  const viewCategory = () => {
    const pictures = category.value === PICTURES;
    $('own-print').hidden = !pictures;
    $('in-works').hidden = building || DECORATES || !FURNITURE_CATALOG.some((p) => isPoint(p) && p.category === category.value);
    $('catalog').replaceChildren(...(pictures ? PICTURE_CATALOG : onOffer().filter((p) => p.category === category.value)).map(tile));
  };
  /** Opens the catalogue at the pictures, or at the furniture if it was at the pictures */
  const offer = (what: 'furniture' | 'pictures') => {
    if (search.value) {
      search.value = '';
      viewFound();
    }
    if ((what === 'pictures') === (category.value === PICTURES)) return;
    category.value = what === 'pictures' ? PICTURES : first;
    viewCategory();
  };
  category.addEventListener('change', viewCategory);
  viewCategory();
  /** What can be added has changed */
  function offerCatalog() {
    const now = category.value;
    const all = categoriesNow();
    category.replaceChildren(...all.map((c) => new Option(c, c)));
    category.value = all.includes(now) ? now : all.includes(first) ? first : all[0];
    found = searchNow();
    viewFound();
  }
  $('in-works-go').addEventListener('click', () => void setBuilding(true));
  const library = setUpLibrary({
    say,
    onChange() {
      offerCatalog();
      // What the design was missing may be there now
      if (goes.lost) change('', (v) => Object.assign(v, { lost: undefined, added: undefined }, sanitize(v, home, LAYOUT, PROPOSALS)));
    },
  });
  /** An image chosen by the person, already kept where it goes. If it cannot be, it is said and there is nothing. */
  const ownImage = async (f: File) => {
    try {
      return await fromFile(f, store?.keepImage);
    } catch (err) {
      console.error(err);
      say(err instanceof Unreadable ? t('That image could not be read.') : err instanceof NotAllowed ? err.message : t('The image could not be saved. Try again.'));
      return null;
    }
  };
  $('upload-print').addEventListener('click', () => $('print').click());
  $('print').addEventListener('change', async (e) => {
    const i = e.target as HTMLInputElement;
    const f = i.files?.[0];
    i.value = '';
    if (!f) return;
    const r = await ownImage(f);
    if (r) add(SHEET, r);
  });

  // --- Chosen item ---
  /** Whether what is done to a module is done to its whole sofa */
  let whole = false;
  const together = () => (whole ? sofaOf(chosen!, shown().layout.furniture) : [chosen!]).map((m) => m.id);
  $('card-whole').addEventListener('click', () => {
    whole = !whole;
    viewer.moveWhole(whole);
    paint();
  });
  /** The other pieces an item moves with because they are together, by hand or as a table and its chairs */
  const companions = (m: Furniture) => {
    const { furniture } = shown().layout;
    return [...unitOf(m, furniture), ...setOf(m, furniture)].filter((q) => q.id !== m.id);
  };
  /** What stands on the floor, on something or hangs from the ceiling. What goes on a wall stays on it. */
  const groups = (m: Furniture) => !isPart(m) && ['floor', 'on', 'ceiling'].includes(driving({ ...m, locked: false })!) && !isPoint(m);
  /** The pieces being put together with the chosen one, while they are */
  let gathered: Set<string> | null = null;
  /** The room the list was on before showing the one of the pieces being put together */
  let roomBefore: string | null = null;
  const gatherNoMore = () => {
    gathered = null;
    viewer.gathering = false;
    if (roomBefore !== null) where.value = roomBefore;
    roomBefore = null;
  };
  const gather = (yes: boolean) => {
    if (yes) {
      gathered = new Set(companions(chosen!).map((q) => q.id));
      viewer.gathering = true;
    } else gatherNoMore();
    viewer.repaint();
    notify('');
    // With the panel open they can also be chosen in its list
    if (yes && !$('panel').hidden) {
      roomBefore = where.value;
      where.value = chosen!.room;
      $('t-furniture').click();
    }
    paint();
  };
  viewer.onGather = (id) => {
    if (!chosen || comparing) return;
    const m = shown().layout.furniture.find((q) => q.id === id);
    if (!gathered) {
      if (!groups(chosen)) return viewer.choose(id);
      gather(true);
    }
    if (!m || !groups(m)) return notify(t('Only furniture can be grouped.'));
    if (m.room !== chosen.room) return notify(t('Only pieces of the same room can be grouped.'));
    notify('');
    if (!gathered!.delete(id) && id !== chosen.id) gathered!.add(id);
    paint();
  };
  /** Names in a row, once each, with how many there are */
  const namesOf = (all: Furniture[]) => {
    const times = new Map<string, number>();
    for (const { name } of all) times.set(name, (times.get(name) ?? 0) + 1);
    return new Intl.ListFormat(LANG).format([...times].map(([n, k]) => (k > 1 ? `${n} (${k})` : n)));
  };
  $('card-group').addEventListener('click', () => gather(true));
  $('gather-cancel').addEventListener('click', () => gather(false));
  /** Leaves the chosen item with these ones, and the ones it no longer goes with, on their own */
  const group = (ids: string[]) => {
    const all = [chosen!.id, ...ids];
    const before = companions(chosen!).map((q) => q.id);
    const key = ids.length ? `g-${newId().slice(0, 13)}` : '';
    gatherNoMore();
    notify('');
    change('', (v) => {
      for (const id of before) v.furniture[id] = { ...v.furniture[id], group: '' };
      for (const id of all) v.furniture[id] = { ...v.furniture[id], group: key };
    });
  };
  $('gather-done').addEventListener('click', () => {
    const n = gathered!.size;
    group([...gathered!]);
    say(n ? t('Grouped: {0} pieces.', n + 1) : t('Ungrouped.'));
  });
  $('card-ungroup').addEventListener('click', () => {
    group([]);
    say(t('Ungrouped.'));
  });
  const finish = $<HTMLSelectElement>('card-finish');
  /** A door or a window, whose material is changed even if it is locked in its place */
  const isOpening = (m: Furniture): m is Part => isPart(m) && m.part === 'opening';
  let offered: ReturnType<typeof finishOf> | 'joinery' = null;
  /** Woods and stones for hard furniture, fabrics and leathers for upholstery */
  const offerFinishes = (kind: typeof offered) => {
    if (!kind || kind === offered) return;
    offered = kind;
    finish.replaceChildren(new Option(t('Its own'), ''), ...CLASSES.flatMap((c) => {
      const itsOnes = MATERIALS.filter((m) => m.kind === c && (kind === 'joinery' ? suits(m, 'doors') : m.appliesTo.includes(kind)));
      if (!itsOnes.length) return [];
      const g = Object.assign(document.createElement('optgroup'), { label: c });
      g.append(...itsOnes.map((m) => new Option(m.name, m.id)));
      return [g];
    }));
  };
  finish.addEventListener('change', () => {
    if (isOpening(chosen!)) {
      const { id } = chosen;
      return change('', (v) => write(v, 'doors', id, finish.value ? { material: finish.value } : {}));
    }
    const ids = together();
    change('', (v) => {
      // The material brings its colour, which can then be changed; removing it brings back the item's own
      for (const id of ids) {
        const { finish: before, color, ...m } = v.furniture[id] ?? {};
        // Fabrics come in any colour: one picked by hand stays when only the fabric changes
        const picked = offered === 'upholstery' && color && color !== MATERIAL.get(before ?? '')?.def.color;
        v.furniture[id] = finish.value ? { ...m, finish: finish.value, color: picked ? color : MATERIAL.get(finish.value)!.def.color } : m;
      }
    });
  });
  const colors = COLORS.map(([k, text]) => {
    const l = document.createElement('label');
    const t = document.createElement('span');
    const i = document.createElement('input');
    t.textContent = text;
    i.type = 'color';
    i.addEventListener('input', () => {
      if (chosen && isOpening(chosen)) {
        const { id } = chosen;
        return change(`${id}|color`, (v) => write(v, 'doors', id, { ...v.openings?.[id], color: i.value }));
      }
      if (chosen && isPart(chosen)) return changeRadiator({ color: i.value }, `${chosen.id}|color`);
      const ids = together();
      change(`${ids}|${k}`, (v) => {
        for (const id of ids) v.furniture[id] = { ...v.furniture[id], [k]: i.value };
      });
    });
    l.append(t, i);
    $('card-colors').append(l);
    return { k, l, i, name: t, text };
  });
  function notify(t: string) {
    $('card-warn').textContent = t;
  }
  const reasonText = (p: string[], when?: 'bigger' | 'further') => {
    const why = new Intl.ListFormat(LANG).format(p.slice(0, 2));
    return when === 'bigger' ? t('It does not fit any bigger: {0}.', why) : when === 'further' ? t('It cannot go any further that way: {0}.', why) : t('It does not fit like this: {0}.', why);
  };
  const put = (v: Variant, movedOnes: Furniture[]) => {
    for (const q of movedOnes) {
      if (isPart(q)) v.plan = joinPlans(v.plan, changeOf(q));
      else if (isPoint(q)) placePoint(v, q);
      else v.furniture[q.id] = { ...v.furniture[q.id], center: q.center, turn: q.turn, room: q.room, ...(q.y !== undefined && { y: q.y }), ...(q.type === 'blind' && { size: q.size, end: q.end }), ...(q.type === 'curtain' && { size: q.size }), ...(isEnclosure(q) && { size: q.size, mirror: !!q.mirror }), ...(isPicture(q) && { size: q.size, leans: !!q.leans }) };
    }
  };
  const place = (movedOnes: Furniture[], key = '') => change(key, (v) => put(v, movedOnes));
  viewer.onPick = (m) => {
    if (gathered) gatherNoMore();
    if (m?.id !== chosen?.id) $('card').scrollTop = 0;
    // The list it was chosen in is covered by its card
    const inList = m && document.activeElement?.closest('#panel .body');
    chosen = m;
    notify('');
    paint();
    if (inList) $('card-back').focus({ preventScroll: true });
  };
  viewer.onRelease = (movedOnes, problems, withKeys, walls) => {
    if (walls && movedOnes.length) return void giveWalls(walls, withKeys ? `${chosen!.id}|keys` : '');
    if (!movedOnes.length) paint();
    if (problems.length && !movedOnes.length) return notify(reasonText(problems, withKeys ? 'further' : undefined));
    notify('');
    // A spotlight of the home stays in its room, with the others of its light
    const out = movedOnes.find((q) => !isPart(q) && isPoint(q) && (spotlightAt(home, q.id)?.room ?? q.room) !== q.room);
    if (out) {
      dressUp();
      return notify(reasonText([t('it sticks out of the room')]));
    }
    if (movedOnes.length) place(movedOnes, withKeys ? `${chosen!.id}|keys` : '');
  };
  viewer.onProbe = measure;
  /** A height is half written */
  let typing = false;
  /** Updates the turn and height on the card */
  function measure(m: Furniture) {
    const [min, max] = viewer.heights(m);
    const y = $<HTMLInputElement>('card-y');
    [y.min, y.max] = [min, max].map((n) => String(Math.round(n * 100)));
    if (!typing) showLength(y, m.y ?? 0);
    $<HTMLInputElement>('card-angle').value = String(Math.round(m.turn));
    $('card-degrees').textContent = `${Math.round(m.turn) % 360}°`;
    if (isPart(m) && (m.part === 'opening' || m.part === 'wall')) for (const [k, i] of [['width', 0], ...(m.part === 'wall' ? [['depth', 1]] as const : [['tall', 2]] as const)] as const) showLength($(`card-${k}`) as HTMLInputElement, m.size[i]);
  }
  // Seen at once and settled on release
  $('card-angle').addEventListener('input', (e) => viewer.probeTurn(Number((e.target as HTMLInputElement).value)));
  $('card-angle').addEventListener('change', () => viewer.release());
  const height = $<HTMLInputElement>('card-y');
  height.addEventListener('input', () => (typing = true));
  height.addEventListener('change', () => {
    typing = false;
    const written = lengthIn(height);
    if (!Number.isNaN(written)) viewer.probeHeight(written);
    viewer.release();
    if (chosen) measure(chosen);
  });
  // They go on while they are held down
  for (const b of document.querySelectorAll<HTMLElement>('#card [data-way]')) {
    const way = b.dataset.way as Way;
    let stop: (() => void) | null = null;
    const end = () => {
      stop?.();
      stop = null;
    };
    b.addEventListener('pointerdown', (e) => {
      if (e.button || stop) return;
      typing = false;
      b.setPointerCapture(e.pointerId);
      stop = viewer.push(way);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) b.addEventListener(type, end);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    // From the keyboard, or with a screen reader
    b.addEventListener('click', (e) => e.detail || viewer.push(way)());
  }
  $('card-rotate').addEventListener('click', () => {
    viewer.probeTurn(chosen!.turn + 90);
    viewer.release();
  });
  $('card-swap').addEventListener('click', () => {
    const { furniture } = shown().layout;
    const r = swapped(chosen!, furniture, viewer.home, viewer.name);
    const why = [...r.problems, ...heldOnes(r.movedOnes, furniture, chosen!.id, viewer.name)];
    if (why.length) return notify(reasonText(why));
    notify('');
    change('', (v) => {
      for (const q of r.movedOnes) v.furniture[q.id] = { ...v.furniture[q.id], center: q.center, turn: q.turn, ...(q.mirror !== undefined && { mirror: !!q.mirror }) };
    });
  });
  const face = $<HTMLSelectElement>('card-face-colour');
  const faceNames = { black: t('Black'), steel: t('Steel'), white: t('White') };
  face.replaceChildren(...FACES.map((f) => new Option(faceNames[f], f)));
  face.addEventListener('change', () => {
    const { id } = chosen!;
    change('', (v) => {
      v.furniture[id] = { ...v.furniture[id], face: face.value as MicrowaveFace };
    });
  });
  const toggles = { 'card-washes': 'washes', 'card-like-wall': 'likeWall' };
  for (const [id, k] of Object.entries(toggles))
    $(id).addEventListener('click', () => {
      const m = chosen!;
      change('', (v) => {
        v.furniture[m.id] = { ...v.furniture[m.id], [k]: !m[k] };
      });
    });
  /** The light a wall unit or a wardrobe can have */
  const ledIn = (m: Furniture) => {
    if (!isPart(m)) return ledFor(m);
    const q = viewer.home.fixtures.find((x) => x.id === m.id);
    return q && ledForFixture(q);
  };
  $('card-led').addEventListener('click', () => {
    const m = chosen!;
    const led = !m.led;
    change('', (v) => {
      if (isPart(m)) v.plan = joinPlans(v.plan, { leds: { [m.id]: led } });
      else v.furniture[m.id] = { ...v.furniture[m.id], led };
    });
    if (led) showLights([m.id]);
    paint();
  });
  /** Behind fronts like those of the kitchen in its room, or on its own again with its colours */
  $('card-integrate').addEventListener('click', () => {
    const m = chosen!;
    const { style, layout } = shown();
    const { integrated: _i, color: _c, top: _t, finish: _f, face: _a, ...rest } = goes.furniture[m.id] ?? {};
    if (m.type === 'microwave' && m.integrated) {
      // Back to the size it had, on the nearest worktop or table
      const { size: _s, y: _y, ...free } = rest;
      const own = apply(BASE, DERIVED, LAYOUT, { ...goes, furniture: { ...goes.furniture, [m.id]: free } }, PROPOSALS, home).layout.furniture.find((q) => q.id === m.id)!;
      const s = findSpot({ ...own, y: own.y || 0.89 }, m.room, m.center, layout.furniture.filter((q) => q.id !== m.id), viewer.home);
      if (!s) return notify(t('There is nowhere to leave it in this room.'));
      return change('', (v) => {
        v.furniture[m.id] = { ...free, center: s.center, turn: s.turn, y: s.y };
      });
    }
    const like = (s: 'fronts' | 'worktop') => (style.rooms[m.room]?.[s] ? defOf(style, m.room, s) : currentPiece(s, builtInOf(withFixed(home, layout)), m.room));
    const fronts = like('fronts');
    const same = MATERIALS.filter((x) => x.appliesTo.includes('item') && x.def.type === fronts.type && fronts.type !== 'plain');
    const material = (same.find((x) => x.def.color === fronts.color) ?? same[0])?.id;
    // With its worktop level with that of the fixed units
    const level = m.integrated || m.design === 'combi' ? null : resize(m, [m.size[0], m.size[1], 0.89], layout.furniture, viewer.home, viewer.name);
    const fits = level && !level.problems.length;
    if (m.type === 'microwave') {
      // The same unit there is in the catalogue
      const size: Furniture['size'] = [0.6, 0.35, 0.75];
      const s = findSpot({ ...m, integrated: true, face: 'black', size, y: UNDERSIDE }, m.room, m.center, layout.furniture.filter((q) => q.id !== m.id), viewer.home);
      if (!s) return notify(t('There is no room for its cupboard on the walls of this room.'));
      return change('', (v) => {
        v.furniture[m.id] = { ...rest, size, center: s.center, turn: s.turn, y: s.y, integrated: true, face: 'black', color: fronts.color, ...(material && { finish: material }) };
      });
    }
    change('', (v) => {
      if (fits) put(v, level.movedOnes);
      v.furniture[m.id] = m.integrated ? rest : { ...rest, ...(fits && { size: [m.size[0], m.size[1], 0.89] as Furniture['size'] }), integrated: true, color: fronts.color, top: like('worktop').color, ...(material && { finish: material }) };
    });
  });
  $('card-save-piece').addEventListener('click', () => {
    const m = chosen!;
    const from = sourceOf(m);
    const piece = pieceOf(isPoint(m) ? { ...m, locked: undefined } : m, space);
    library.keep({ ...piece, category: FURNITURE_CATALOG.find((p) => p.id === from)?.category ?? piece.category });
  });
  $('card-remove').addEventListener('click', () => {
    if (building || isPart(chosen!)) return take(chosen!);
    const ids = together();
    change('', (v) => {
      for (const id of ids) extract(v, id, true);
    });
  });
  /** The lights the card turns on: that of a lamp, or those of a switch */
  const lightsFor = (m: Furniture) => (m.type === 'switch' ? viewer.switchedBy(m.id) : [lampId(m) ?? []].flat().filter((id) => !byDoors(id)));
  /** Its blind, or those of the window */
  const blindsFor = (m: Furniture) => (m.type === 'blind' ? [m.id] : viewer.openingState(m.id)?.blinds ?? []);
  $('card-light').addEventListener('click', () => {
    const ids = lightsFor(chosen!);
    viewer.turnOn(ids, !ids.some(viewer.lit));
  });
  $('card-blind').addEventListener('click', () => {
    const ids = blindsFor(chosen!);
    const down = ids.some(viewer.isLowered);
    for (const id of ids) if (viewer.isLowered(id) === down) viewer.moveBlind(id);
  });
  $('card-open').addEventListener('click', () => viewer.openDoors([chosen!.id], !viewer.openingState(chosen!.id)!.open));
  $('card-tilt').addEventListener('click', () => viewer.openDoors([chosen!.id], true, false, true));
  /** What can be used of what is chosen: the same in both modes, and nothing of it is saved */
  function paintUse() {
    const m = chosen;
    if (!m) return;
    const state = viewer.openingState(m.id);
    $('card-open').hidden = !state?.opens;
    $('card-open').textContent = state?.open ? t('Close') : t('Open');
    $('card-tilt').hidden = !state?.tilts || state.open;
    const [lamps, blinds] = [lightsFor(m), blindsFor(m)];
    $('card-light').hidden = !lamps.length;
    const lit = lamps.some(viewer.lit);
    $('card-light').textContent = m.type === 'switch' ? (lit ? t('Turn off the lights') : t('Turn on the lights')) : lit ? t('Turn off') : t('Turn on');
    $('card-blind').hidden = !blinds.length;
    const down = blinds.some(viewer.isLowered);
    $('card-blind').textContent = m.type === 'blind' ? (down ? t('Raise') : t('Lower')) : down ? t('Raise the blind') : t('Lower the blind');
    const fronts = viewer.frontsIn(m.id);
    $('card-fronts').hidden = !fronts.length;
    $('card-fronts').textContent = frontsLabel(m, fronts.some(viewer.isFrontOpen));
    $('card-use').hidden = [...$('card-use').children].every((b) => (b as HTMLElement).hidden);
  }
  $('card-fronts').addEventListener('click', () => {
    const all = viewer.frontsIn(chosen!.id);
    viewer.moveFronts(all, !all.some(viewer.isFrontOpen));
    paint();
  });
  $('card-lock').addEventListener('click', () => hold(chosen!, !isLocked(chosen!)));
  $('card-restore').addEventListener('click', () => putBack(chosen!));
  /** What turns on with a lamp: all the points of a fixed light go together */
  const lampId = (m: Furniture): string | null => (!isPart(m) ? (isLamp(m) ? m.id : null) : m.part === 'light' ? lightOf(m.id)[0] : (viewer.home.lights.find((l) => l.fixture === m.id) ?? viewer.lights.find((l) => l.led && l.id === m.id))?.id ?? null);
  const byDoors = (id: string) => viewer.lights.some((l) => l.id === id && l.led === 'inside');
  /** Turns on some lights to see them. Those inside a wardrobe, by opening it. */
  const showLights = (ids: string[]) => {
    viewer.turnOn(ids.filter((id) => !byDoors(id) && !viewer.lit(id)), true);
    for (const id of ids) if (byDoors(id) && !viewer.lit(id)) viewer.moveFronts(viewer.frontsIn(id), true);
  };
  // The colour of its light and how bright it is
  const [glowColor, glowLevel] = [$<HTMLInputElement>('card-glow-color'), $<HTMLInputElement>('card-glow-level')];
  [glowLevel.min, glowLevel.max] = LEVELS.map((n) => String(n * 100));
  /** Gives some lights another look, or the one they came with, and turns them on to see it */
  function changeGlow(ids: string[], look: LightLook | null, key = '') {
    if (look) showLights(ids);
    change(key, (v) => {
      const lights = { ...v.lights };
      for (const id of ids) {
        if (look) lights[id] = { ...lights[id], ...look };
        else delete lights[id];
      }
      if (Object.keys(lights).length) v.lights = lights;
      else delete v.lights;
    });
  }
  const whites = WHITES.map(({ name, color }) => {
    const b = option(() => changeGlow([lampId(chosen!)!], { color }));
    b.title = name;
    b.setAttribute('aria-label', name);
    b.style.background = color;
    return { b, color };
  });
  $('card-whites').prepend(...whites.map((w) => w.b));
  glowColor.addEventListener('input', () => changeGlow([lampId(chosen!)!], { color: glowColor.value }, `${chosen!.id}|glow`));
  glowLevel.addEventListener('input', () => changeGlow([lampId(chosen!)!], { level: Number(glowLevel.value) / 100 }, `${chosen!.id}|level`));
  $('card-glow-back').addEventListener('click', () => changeGlow([lampId(chosen!)!], null));
  $('card-glow-room').addEventListener('click', () => {
    const l = viewer.lights.find((q) => q.id === lampId(chosen!))!;
    const all = viewer.lights.filter((q) => q.room === l.room);
    changeGlow(all.map((q) => q.id), { color: l.look.color ?? l.ownColor, level: l.look.level ?? 1 });
    say(t('The {0} lights of this room now have the same light.', all.length));
  });
  function paintGlow(m: Furniture) {
    const id = lampId(m);
    const l = id ? viewer.lights.find((q) => q.id === id) : undefined;
    $('card-glow').hidden = !l || building;
    if (!l) return;
    const color = l.look.color ?? l.ownColor;
    for (const w of whites) w.b.setAttribute('aria-pressed', String(w.color === color));
    if (document.activeElement !== glowColor) glowColor.value = color;
    const level = Math.round((l.look.level ?? 1) * 100);
    glowLevel.value = String(level);
    $('card-glow-percent').textContent = `${level} %`;
    $('card-glow-back').hidden = comparing || !goes.lights?.[id!];
    $('card-glow-room').hidden = viewer.lights.filter((q) => q.room === l.room).length < 2;
  }
  /** Which piece a point was added with, if it did not come with the home */
  const ownSource = (m: Furniture) => goes.plan?.points?.[m.id]?.from ?? goes.added?.find((n) => n.id === m.id)?.from;
  const sourceOf = (m: Furniture) => goes.fittings?.[m.id] ?? ownSource(m);
  /** What can go in the same place: another light on the ceiling, or another kind of socket or switch. Strips are cut to measure, and are not changed for something else. */
  const kindsFor = (m: Furniture): CatalogPiece[] => {
    if (isPart(m) ? m.part !== 'light' : !isPoint(m) || isStrip(m)) return [];
    const same = m.type === 'socket' || m.type === 'switch' || m.type === 'wall-light';
    return FURNITURE_CATALOG.filter((p) => !isStrip(p as unknown as Furniture) && (same ? p.type === m.type : p.type === 'ceiling-fitting' || p.type === 'pendant'));
  };
  const fitting = $<HTMLSelectElement>('card-fitting');
  // Another light, or another socket, in the same place
  fitting.addEventListener('change', () => {
    const m = chosen!;
    const { id } = m;
    const from = fitting.value;
    const own = ownSource(m);
    const trial = structuredClone(goes);
    const isAdded = trial.added?.some((n) => n.id === id);
    const { [id]: _, ...rest } = trial.fittings ?? {};
    if (isAdded) trial.added = trial.added!.map((n) => (n.id === id ? { ...n, from } : n));
    else trial.fittings = from && from !== own ? { ...rest, [id]: from } : rest;
    // Its colours and its finish were those of the one before, and where it is, from before there were plans, stays
    const { center, turn, room, y } = trial.furniture[id] ?? {};
    trial.furniture[id] = { ...(center && { center }), ...(turn !== undefined && { turn }), ...(room && { room }), ...(y !== undefined && driving({ ...m, locked: false }) !== 'ceiling' && { y }) };
    if (!Object.keys(trial.furniture[id]).length) delete trial.furniture[id];
    const look = isPart(m) ? goes.lights?.[lampId(m)!] : undefined;
    if (look) trial.lights = { ...trial.lights, [id]: look };
    if (!from && trial.lights) delete trial.lights[id];
    const { furniture } = apply(BASE, DERIVED, LAYOUT, trial, PROPOSALS, home).layout;
    const now = furniture.find((q) => q.id === id);
    // What hangs from the ceiling goes up or down with its size
    const piece = now && { ...underCeiling({ ...now, locked: false }, viewer.home), locked: undefined };
    if (piece && isAdded) trial.added = trial.added!.map((n) => (n.id === id ? { ...n, y: piece.y } : n));
    const why = piece ? problems(piece, furniture.filter((q) => q.id !== id), viewer.home, viewer.name) : [];
    if (why.length) {
      paint();
      return notify(reasonText(why));
    }
    notify('');
    change('', (v) => {
      for (const k of ['added', 'fittings', 'furniture', 'lights'] as const) Object.assign(v, { [k]: trial[k] });
      if (!Object.keys(v.fittings ?? {}).length) delete v.fittings;
      if (!Object.keys(v.lights ?? {}).length) delete v.lights;
    });
  });
  // Another type of window in the same place
  const windowType = $<HTMLSelectElement>('card-window-type');
  const bars = $<HTMLSelectElement>('card-bars');
  const isWindow = (m: Furniture): m is Part => isPart(m) && m.part === 'opening' && isGlazed(openingOf(viewer.home, m.id));
  /** Writes something of a window besides its place, which goes along */
  const changeWindow = (m: Part, c: OpeningChange, movedOnes: Furniture[] = [m]) => {
    notify('');
    change('', (v) => {
      put(v, movedOnes);
      v.plan = joinPlans(v.plan, { openings: { [m.id]: c } });
    });
  };
  windowType.addEventListener('change', () => {
    const m = chosen as Part;
    const r = tryType(m, WINDOW_TYPES.find((k) => k.id === windowType.value)!, shown().layout.furniture, viewer.home, viewer.name);
    if (r.problems.length) {
      paint();
      return notify(reasonText(r.problems));
    }
    changeWindow(m, r.plan.openings![m.id], r.movedOnes);
  });
  bars.addEventListener('change', () => changeWindow(chosen as Part, { bars: bars.value.split(',').map(Number) as [number, number] }));
  $('card-other-side').addEventListener('click', () => {
    const m = chosen as Part;
    if (m.type !== 'door' && m.type !== 'entrance') changeWindow(m, otherSide(openingOf(viewer.home, m.id))!);
    else changeDoor({ hinge: openingOf(viewer.home, m.id).hinge === 'to' ? 'from' : 'to' });
  });
  // How a door opens and what its leaf looks like
  const isDoor = (m: Furniture): m is Part => isPart(m) && (m.type === 'door' || m.type === 'entrance');
  const [doorType, doorDesign] = [$<HTMLSelectElement>('card-door-type'), $<HTMLSelectElement>('card-door-design')];
  function changeDoor(c: OpeningChange) {
    const m = chosen as Part;
    const r = tryDoor(m, c, shown().layout.furniture, viewer.home, viewer.name);
    if (r.problems.length) {
      paint();
      return notify(reasonText(r.problems));
    }
    changeWindow(m, c, r.movedOnes);
  }
  doorType.addEventListener('change', () => changeDoor({ action: doorType.value as DoorAction }));
  doorDesign.addEventListener('change', () => changeDoor({ design: doorDesign.value as DoorDesign }));
  $('card-other-way').addEventListener('click', () => changeDoor({ opens: openingOf(viewer.home, chosen!.id).opens === -1 ? 1 : -1 }));
  function paintDoor(m: Furniture) {
    const h = isDoor(m) && !building ? openingOf(viewer.home, m.id) : null;
    const action = h && (h.type === 'entrance' ? 'swing' : actionOf(h));
    $('card-door').hidden = h?.type !== 'door';
    $('card-door-look').hidden = !h || action === 'none';
    $('card-other-way').hidden = h?.type !== 'door' || action === 'pocket' || action === 'none';
    if (!h) return;
    $('card-other-side').hidden = action === 'double' || action === 'none';
    doorType.replaceChildren(...actionsFor(h).map((a) => new Option(a.name(), a.id)));
    doorType.value = action!;
    doorDesign.replaceChildren(...DOOR_DESIGNS.map((a) => new Option(a.name(), a.id)));
    doorDesign.value = leafDesign(h);
  }
  // What a radiator looks like. Its size is changed as that of a window.
  const radiator = $<HTMLSelectElement>('card-radiator-design');
  function changeRadiator(c: RadiatorLook, key = '') {
    const m = chosen as Part;
    notify('');
    change(key, (v) => (v.plan = joinPlans(v.plan, changeOf({ ...m, ...c } as Part))));
  }
  radiator.addEventListener('change', () => changeRadiator({ design: radiator.value as RadiatorDesign }));
  function paintRadiator(m: Furniture) {
    const on = isPart(m) && isRadiator(m) && !building;
    $('card-radiator').hidden = !on;
    if (!on) return;
    radiator.replaceChildren(...radiatorDesigns(m).map((d) => new Option(d.name(), d.id)));
    radiator.value = radiatorDesign(m);
  }
  function paintWindow(m: Furniture) {
    const h = isWindow(m) ? openingOf(viewer.home, m.id) : null;
    $('card-window').hidden = !h;
    $('card-glazing').hidden = !h || building;
    $('card-other-side').hidden = !h || building || !otherSide(h);
    if (!h) return;
    const now = typeOf(h);
    // One the home came with that is not in the list is shown as it is
    windowType.replaceChildren(...(now ? [] : [new Option(t('Its own'), '')]), ...typesFor(h).filter((k) => building || !k.toFloor || k === now).map((k) => new Option(k.name(), k.id)));
    windowType.value = now?.id ?? '';
    const own = h.bars ?? [1, 1];
    const offered = BARS.some((b) => b.join() === own.join()) ? BARS : [...BARS, own];
    bars.replaceChildren(...offered.map((b) => new Option(b[0] * b[1] === 1 ? t('None') : `${b[0]} × ${b[1]}`, b.join())));
    bars.value = own.join();
  }
  for (const id of ['card-close', 'card-back']) $(id).addEventListener('click', () => viewer.choose(null));
  $('card-height').addEventListener('input', (e) => {
    const { id, size } = chosen!;
    const height = lengthIn(e.target as HTMLInputElement);
    if (Number.isNaN(height)) return;
    // What it carries goes up and down with the table
    const on = withLoad(chosen!, shown().layout.furniture).filter((q) => q.id !== id && q.y);
    change(`${id}|height`, (v) => {
      v.furniture[id] = { ...v.furniture[id], size: [size[0], size[1], height] };
      for (const q of on) v.furniture[q.id] = { ...v.furniture[q.id], y: Math.round((q.y! + height - size[2]) * 1000) / 1000 };
    });
  });

  /** Width, depth and height. A bed is measured by its mattress. */
  const SIDES = ['width', 'depth', 'tall'] as const;
  const inBox = (k: (typeof SIDES)[number]) => lengthIn($(`card-${k}`) as HTMLInputElement);
  const giveSize = (i: number, length: number) => {
    const m = chosen!;
    if (Number.isNaN(length)) return;
    // The wall is made again on release
    if (isPart(m) && m.part === 'wall') return viewer.probeSize(...((['width', 'depth'] as const).map(inBox) as [number, number]), Number(wallEnd.value));
    if (isPart(m)) return viewer.probeSize(...(SIDES.map(inBox).filter((_, j) => j !== 1) as [number, number]));
    const { extra, round } = measuresOf(m)!;
    const size = [...m.size] as Furniture['size'];
    size[i] = Math.round((length + (extra[i] ?? 0)) * 1000) / 1000;
    if (round && i === 0) size[1] = size[0];
    if (isPicture(m) && (m.lozenge || $<HTMLInputElement>('card-proportion').checked)) {
      // Both sides grow alike, as far as either of them can
      const k = Math.min(size[i] / m.size[i], ...[0, 2].map((j) => PICTURE_LIMITS[1] / m.size[j]));
      for (const j of [0, 2]) size[j] = Math.round(Math.max(m.size[j] * k, PICTURE_LIMITS[0]) * 1000) / 1000;
    }
    makeIt(size);
  };
  const makeIt = (size: Furniture['size']) => {
    const m = chosen!;
    const r = resize(m, size, shown().layout.furniture, viewer.home, viewer.name);
    if (r.problems.length) {
      paintMeasures(m);
      return notify(reasonText(r.problems, size.some((n, i) => n > m.size[i]) ? 'bigger' : undefined));
    }
    notify('');
    change(`${m.id}|size`, (v) => {
      if (isPoint(m)) return put(v, r.movedOnes);
      for (const q of r.movedOnes) v.furniture[q.id] = { ...v.furniture[q.id], center: q.center, ...((q.id === m.id || isEnclosure(q)) && { size: q.size }), ...(q.y !== undefined && { y: q.y }) };
    });
  };
  SIDES.forEach((k, i) => {
    $(`card-${k}`).addEventListener('input', (e) => giveSize(i, lengthIn(e.target as HTMLInputElement)));
    // If it stopped where it no longer fits, the control goes back to the real size
    $(`card-${k}`).addEventListener('change', () => {
      viewer.release();
      paint();
    });
  });
  function paintMeasures(m: Furniture) {
    const opening = isPart(m) && partLimits(m, viewer.home);
    const a = opening ? { extra: [0, 0, 0], limits: isPart(m) && m.part === 'wall' ? [opening[0], opening[1], null] : [opening[0], null, opening[1]], step: 0.01, usual: [], mattress: false } : isPart(m) ? null : measuresOf(m);
    $('card-measures').hidden = !a || isLocked(m);
    if (!a) return;
    $('card-mattress').hidden = !a.mattress;
    const ofWall = isPart(m) && m.part === 'wall';
    $('card-width-name').textContent = ofWall ? t('Length') : t('Width');
    $('card-depth-name').textContent = ofWall ? t('Thickness') : t('Depth');
    $('card-tall-name').textContent = driving(m) === 'ceiling' ? t('Drop from the ceiling') : t('Height');
    const cm = (n: number) => Math.round(n * 100);
    SIDES.forEach((k, i) => {
      const r = $<HTMLInputElement>(`card-${k}`);
      const margin = a.limits[i];
      r.closest<HTMLElement>('.little')!.hidden = !margin;
      if (!margin) return;
      const now = cm(m.size[i] - (a.extra[i] ?? 0));
      [r.min, r.max, r.step] = [Math.min(cm(margin[0]), now), Math.max(cm(margin[1]), now), a.step * 100].map((n) => String(Math.round(n)));
      showLength(r, m.size[i] - (a.extra[i] ?? 0));
    });
    const { inches } = a as { inches?: number[] };
    $('card-usual').hidden = !a.usual.length && !inches;
    if (inches) return void $('card-usual').replaceChildren(...inches.map((n) => {
      const b = option(() => makeIt(screenSize(m, n)), `${n}″`);
      b.setAttribute('aria-pressed', String(n === diagonal(m)));
      b.setAttribute('aria-label', t('{0} inches', n));
      return b;
    }));
    $('card-usual').replaceChildren(...a.usual.map((n) => {
      const b = option(() => giveSize(0, cm(n) / 100), IMPERIAL ? short(n) : String(cm(n)));
      b.setAttribute('aria-pressed', String(cm(n) === cm(m.size[0] - a.extra[0])));
      b.setAttribute('aria-label', t('{0} wide', short(cm(n) / 100)));
      return b;
    }));
  }

  // Made to measure for the gap it is in
  $('card-fill').addEventListener('click', () => {
    const m = chosen!;
    const { furniture } = shown().layout;
    const r = fillGap(m, furniture, viewer.home, viewer.name);
    const why = [...r.problems, ...heldOnes(r.movedOnes, furniture, m.id, viewer.name)];
    if (why.length) return notify(reasonText(why));
    const a = r.movedOnes.find((q) => q.id === m.id);
    if (!a) return notify(t('Leave it parallel to a wall first.'));
    notify('');
    if (a.size.every((n, i) => n === m.size[i]) && a.center.every((n, i) => n === m.center[i])) return say(t('It already fills the gap.'));
    change('', (v) => {
      for (const q of r.movedOnes) v.furniture[q.id] = { ...v.furniture[q.id], center: q.center, ...(q.id === m.id && { size: q.size }), ...(q.y !== undefined && { y: q.y }) };
    });
    say(t('Made to measure: {0} wide and {1} tall.', short(Math.round(a.size[0] * 100) / 100), short(Math.round(a.size[2] * 100) / 100)));
  });
  $('card-doors-range').addEventListener('input', (e) => {
    const { id } = chosen!;
    const doors = Number((e.target as HTMLInputElement).value);
    change(`${id}|doors`, (v) => (v.furniture[id] = { ...v.furniture[id], doors }));
  });

  $('card-extend').addEventListener('click', () => {
    const m = chosen!;
    if (!isExtendable(m)) return;
    const { furniture } = shown().layout;
    const split = layoutOf(LAYOUT, goes, PROPOSALS, home).furniture;
    const removedSet = split.filter((q) => q.type === 'chair' && m.cluster && q.cluster === m.cluster && goes.furniture[q.id]?.removed);
    const r = extend(m, furniture, viewer.home, removedSet, split.find((q) => q.id === m.id), viewer.name);
    const why = [...r.problems, ...heldOnes(r.movedOnes, furniture, m.id, viewer.name), ...furniture.filter((q) => isLocked(q) && r.leftOver.includes(q.id)).map((q) => t('{0} is locked', viewer.name(q.id)))];
    if (why.length) return notify(reasonText(why));
    // Each new chair comes from the catalogue piece already in the house
    const piece = FURNITURE_CATALOG.find((p) => split.some((q) => q.type === 'chair' && q.cluster === m.cluster && p.id === `${space.id}-${q.id}`));
    notify('');
    change('', (v) => {
      for (const id of r.leftOver) extract(v, id, true);
      for (const q of r.movedOnes) v.furniture[q.id] = { ...v.furniture[q.id], center: q.center, ...(q.id === m.id && { size: q.size }) };
      for (const { id, like, room, center, turn, cluster } of r.chairs) {
        if (removedSet.some((q) => q.id === id)) {
          extract(v, id, false);
          v.furniture[id] = { ...v.furniture[id], room, center, turn };
        } else if (piece) {
          const n = `n-${newId().slice(0, 13)}`;
          v.added = [...(v.added ?? []), { id: n, from: piece.id, name: piece.name, room, center, turn, cluster, like }];
          // With the colours given to the one next to it
          const itsOnes = Object.fromEntries(COLORS.filter(([k]) => v.furniture[like!]?.[k]).map(([k]) => [k, v.furniture[like!][k]]));
          if (Object.keys(itsOnes).length) v.furniture[n] = itsOnes;
        }
      }
    });
  });

  // --- Pictures ---
  $('card-lean').addEventListener('click', () => {
    const r = viewer.tryLeaning(!chosen!.leans);
    if (r.held) return notify(reasonText(r.problems));
    place(r.movedOnes);
    if (r.problems.length) notify(reasonText(r.problems));
  });
  const borders = (key: string, look: Partial<Furniture>) => {
    const { id } = chosen!;
    change(key && `${id}|${key}`, (v) => (v.furniture[id] = { ...v.furniture[id], ...look }));
  };
  for (const [k, field] of [['frame', 'frameWidth'], ['mount', 'mountWidth']] as const)
    $(`card-${k}-cm`).addEventListener('input', (e) => {
      const width = lengthIn(e.target as HTMLInputElement);
      if (!Number.isNaN(width)) borders(k, { [field]: Math.round(width * 1000) / 1000 });
    });
  $('card-with-frame').addEventListener('click', () => borders('', { frameWidth: bordersOf(chosen!).frame ? 0 : FRAME.usual }));
  $('card-with-mount').addEventListener('click', () => borders('', { mountWidth: bordersOf(chosen!).mount ? 0 : MOUNT.usual }));
  $('card-image').addEventListener('click', () => $('card-print').click());
  $('card-print').addEventListener('change', async (e) => {
    const i = e.target as HTMLInputElement;
    const f = i.files?.[0];
    const id = chosen?.id;
    i.value = '';
    if (!f || !id) return;
    const r = await ownImage(f);
    if (r) change('', (v) => (v.furniture[id] = { ...v.furniture[id], image: r.image }));
  });
  $('card-own-image').addEventListener('click', () => {
    const { id } = chosen!;
    change('', (v) => {
      const { image: _, ...m } = v.furniture[id];
      v.furniture[id] = m;
    });
  });
  function paintPicture(m: Furniture) {
    const yes = isPicture(m);
    const locked = isLocked(m);
    const { frame, mount } = yes ? bordersOf(m) : { frame: 0, mount: 0 };
    for (const id of ['card-with-frame', 'card-with-mount']) $(id).hidden = !yes;
    $('card-lean').hidden = !yes || locked;
    // A square on its corner has its picture upright inside
    $('card-image').hidden = !yes || !!m.lozenge;
    $('card-own-image').hidden = !yes || comparing || !goes.furniture[m.id]?.image;
    $('card-keep').hidden = !yes || !!m.lozenge;
    if (!yes) return void ($('card-frame').hidden = $('card-mount').hidden = true);
    $('card-lean').textContent = m.leans ? t('Hang it') : t('Lean it');
    $('card-with-frame').textContent = frame ? t('Without a frame') : t('With a frame');
    $('card-with-mount').textContent = mount ? t('Without a mount') : t('With a mount');
    const free = (Math.min(m.size[0], m.size[2]) * 50) - 2;
    for (const [k, n, most] of [['frame', frame, FRAME.most], ['mount', mount, MOUNT.most]] as const) {
      $(`card-${k}`).hidden = !n;
      const box = $<HTMLInputElement>(`card-${k}-cm`);
      [box.min, box.max] = ['0.5', String(Math.max(0.5, Math.floor(Math.min(most * 100, free) * 2) / 2))];
      showLength(box, n, 1);
    }
  }

  // --- Variants ---
  // --- Variants ---
  /** With users, only whoever administers the server or the house. On its own, whoever is looking at it. */
  const mayLock = !NO_SAVE && (!DATA.session || DATA.session.me?.admin || DATA.session.permission === 'admin');
  const state = (t: string) => {
    if (vivid) $('variant-state').textContent = $('plan-state').textContent = t;
  };
  /** What the design on show was when it was opened or last saved. What comes from a file is not saved yet. */
  const savedAs = () => [...built(), ...ideas(), ...named()].find((x) => x.id === goes.id);
  /** Whether it can be saved on the variant on show, or it has to be another one */
  const canKeep = () => {
    const before = savedAs();
    return !!before && !before.locked && before.id !== 'empty' && !isIdea(before.id);
  };
  const unsaved = () => {
    const before = savedAs();
    if (!before || !sameDesign(goes, before)) return true;
    return otherFloors.some((e) => pendingOnes.has(e.id) && isUnsaved(e, pendingOnes.get(e.id)!.goes));
  };
  /** How many times something has been written from here: what was asked for before that no longer counts */
  let writes = 0;
  const fileOf = (id: string) => files.find((x) => x.id === id);
  /** Keeps here what has been saved or deleted, and reads everything again with it */
  const refile = (without: string[], ...put: Filed[]) => {
    writes++;
    files = [...files.filter((x) => !without.includes(x.id) && !put.some((q) => q.id === x.id)), ...put];
    readFiles();
    savedOnes = readOnes.get(space.id)!;
  };
  /** The layouts of a plan, today's included */
  const layoutsIn = (p: KnownPlan) => [...built(), ...named()].filter((v) => planOf(v).id === p.id);
  /** A layout with its plan before its name, unless it is that of today */
  const called = (v: Variant) => (!VIEW_ONLY && plans.length > 1 ? `${planOf(v).name} › ${v.name}` : v.name);
  /** Which pieces of the design are not drawn because they are not in the catalogue */
  const lostText = (lost: Lost[]) => t('Not in the catalogue, so not drawn: {0}.', new Intl.ListFormat(LANG).format([...new Set(lost.map((n) => n.name ?? n.from))]));
  $('forget-lost').addEventListener('click', () => change('', (v) => void delete v.lost));
  const opened = (v: Variant, lost: Lost[], without?: KnownPlan) => say([DEMO ? t('“{0}” opened.', v.name) : t('“{0}” opened. Save it as a layout to keep it.', v.name), ...(without ? [t('Its building work is left out: it is on the plan “{0}”.', without.name)] : []), ...(lost.length ? [lostText(lost)] : [])].join(' '));
  const putVariant = (g: Variant = start()) => {
    const leaving = unsaved() && !VIEW_ONLY;
    if (leaving) say(DEMO ? t('Undo brings your changes back.') : t('You left without saving “{0}”. Undo brings your changes back.', goes.name));
    remember();
    lastOne = '';
    viewer.unlocked.clear();
    goes = withLock(structuredClone(g), false);
    comparing = false;
    state('');
    dressUp();
    if (goes.lost && !leaving && !VIEW_ONLY) say(lostText(goes.lost));
  };
  $('reset').addEventListener('click', () => putVariant());
  $('compare').addEventListener('click', () => {
    comparing = !comparing;
    dressUp();
  });
  const jump = (from: Variant[], a: Variant[]) => {
    if (!from.length || VIEW_ONLY) return;
    a.push(structuredClone(goes));
    goes = from.pop()!;
    lastOne = '';
    comparing = false;
    dressUp();
  };
  $('undo').addEventListener('click', () => jump(past, future));
  $('redo').addEventListener('click', () => jump(future, past));
  /** Said next to the name and, if that is closed, also over the home */
  const tell = (text: string) => {
    state(text);
    if (vivid && ($('panel').hidden || $(building ? 's-plans' : 's-layout').hidden)) say(text);
  };
  /** Those that can be saved on, today's included even if nobody has changed it yet */
  const savedAll = () => [...built().filter((x) => x.id === NOW), ...named()];
  const tooLate = (id: string) => {
    const known = savedAll().find((x) => x.id === id);
    const file = fileOf(id) ?? (known && layoutFile(partsById(id), ALL, known));
    if (file) refile([], withLock(file, true));
    paint();
    tell(t('Someone has locked this layout. Save it with another name.'));
  };
  /** Layouts to choose from */
  const checks = (all: Pick<Variant, 'id' | 'name'>[]) => all.map((x) => {
    const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: x.id });
    const l = document.createElement('label');
    l.className = 'check';
    l.append(box, text('span', x.name));
    return { box, l };
  });
  /** What to do with a plan whose building work has changed: change it, or leave it as it is and make another one with some of its layouts */
  type Answer = { to: 'here' } | { to: 'new'; name: string; bring: string[] };
  function askWorks(plan: KnownPlan, others: Variant[]): Promise<Answer | null> {
    const d = $<HTMLDialogElement>('works');
    const its = $<HTMLInputElement>('works-name');
    const list = new Intl.ListFormat(LANG);
    const locked = others.filter((x) => x.locked);
    const bringable = others.filter((x) => !x.empty);
    $('works-what').textContent = t('There is building work that the plan “{0}” does not have.', plan.name);
    its.value = t('Plan {0}', plans.length + 1);
    $('works-draft').hidden = !DATA.session;
    $('works-bring').hidden = !bringable.length;
    const boxes = checks(bringable);
    $('works-layouts').replaceChildren(...boxes.map((x) => x.l));
    $('works-here').textContent = t('Change “{0}”', plan.name);
    $<HTMLButtonElement>('works-here').disabled = !!plan.locked || !!locked.length;
    $('works-note').textContent = plan.locked ? t('It cannot be changed because it is locked.') : locked.length ? t('It cannot be changed because it has locked layouts: {0}.', list.format(locked.map((x) => x.name)))
      : others.length ? t('It also changes in its other layouts: {0}.', list.format(others.map((x) => x.name))) : '';
    d.returnValue = '';
    d.showModal();
    its.select();
    return new Promise((done) => d.addEventListener('close', () => done(
      d.returnValue === 'here' ? { to: 'here' } : d.returnValue === 'new' ? { to: 'new', name: its.value.trim() || plan.name, bring: boxes.filter((x) => x.box.checked).map((x) => x.box.value) } : null,
    ), { once: true }));
  }
  /** A plan that has no file yet, and needs it so that a layout can go on it */
  const unfiled = (p: KnownPlan): Saved[] => (!p.filed && (!sameWorks(p.works) || p.id !== NOW_PLAN) ? [planFile(p, ALL)] : []);
  /** What has to be written, in this order, to keep a layout with its building work. Whatever is cut half way, nothing saved changes its look. */
  async function filesFor(name: string, id: string, before?: Variant, apart: boolean | { name: string; bring: string[] } = false): Promise<Saved[] | null> {
    const plan = planOf(goes);
    const [mine, works] = [partsNow(), worksNow()];
    const layout = (of: string, id: string, name: string, parts = mine, adjust: true | undefined = clash.size || clashOn ? true : undefined) => layoutFile(parts, ALL, { id, name, of, adjust });
    const others = layoutsIn(plan).filter((x) => x.id !== id);
    const asItWas = unfiled(plan);
    // Whoever only decorates leaves the plan as it is
    if ((DECORATES || sameWorks(plan.works, works)) && typeof apart === 'boolean') return [...asItWas, layout(plan.id, id, name)];
    const alone = !!before && !others.length && plan.id !== NOW_PLAN && !plan.locked;
    const answer: Answer | null = typeof apart === 'object' ? { to: 'new', ...apart } : apart ? { to: 'new', name, bring: [] } : alone ? { to: 'here' } : await askWorks(plan, others);
    if (!answer) return null;
    /** Another layout of the plan with the new building work */
    const moved = (v: Variant, of: string, id: string) => {
      const was = partsById(v.id);
      const after: Parts = new Map(ALL.map((e) => [e.id, withWorks(was.get(e.id)!, works, e)]));
      return layout(of, id, v.name, after, v.adjust || needsAdjusting(was, after, ALL) ? true : undefined);
    };
    if (answer.to === 'new') {
      const p = planFile({ id: `plan-${newId()}`, name: answer.name, works }, ALL);
      const brought = others.filter((x) => answer.bring.includes(x.id)).map((x) => moved(x, p.id, newId()));
      return [p, ...brought, layout(p.id, newId(), before?.id === NOW ? t('Layout {0}', 1) : name)];
    }
    const touched = others.flatMap((x) => {
      const file = fileOf(x.id) as Variant | undefined;
      if (!file) return [];
      const next = moved(x, plan.id, x.id);
      // Those from when they were of one floor are written again, so that they do not go on depending on what the others were
      return file.of && !!next.adjust === !!file.adjust && spaceOf(file) === savedUnder(space) ? [] : [next];
    });
    return [...asItWas, ...touched, planFile({ ...plan, works }, ALL), layout(plan.id, id, name)];
  }
  const whenSaved = (at: string) => new Date(at).toLocaleString(LANG, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...(new Date(at).getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  /** Who saved a file last, and when. Those saved before this was kept do not say. */
  const savedBy = (file?: Filed) => (file?.saved?.by && !Number.isNaN(Date.parse(file.saved.at)) ? file.saved : undefined);
  /** The last time that a plan, or a layout of it, was saved. Sharing it or making it the main one does not count. */
  const lastEdit = (p: KnownPlan) => {
    // Today's may still be in the files of each floor
    const before = p.id === NOW_PLAN ? ALL.flatMap((e) => [currentId(e.id), nowPlan(e.id)]) : [];
    return [p.id, ...layoutsIn(p).map((x) => x.id), ...before].map((id) => savedBy(fileOf(id))).filter((x) => x !== undefined).sort((a, b) => b.at.localeCompare(a.at))[0];
  };
  /** What to do when someone has saved the same since it was opened: save it apart, see what they did or replace it */
  type Choice = { to: 'new'; name: string } | { to: 'theirs' } | { to: 'here' };
  function askTaken(name: string, id: string, file: Filed | undefined, plan?: KnownPlan): Promise<Choice | null> {
    const d = $<HTMLDialogElement>('taken');
    const its = $<HTMLInputElement>('taken-name');
    const who = savedBy(file);
    const what = plan?.name ?? savedAll().find((x) => x.id === id)?.name ?? name;
    $('taken-what').textContent = [
      who ? t('{0} saved “{1}” after you opened it: {2}.', who.by, what, whenSaved(who.at)) : t('“{0}” has been saved again since you opened it.', what),
      ...(plan ? [t('Its building work has changed too.')] : []),
    ].join(' ');
    const theirs = savedAll().some((x) => x.id === id);
    $('taken-theirs').hidden = !theirs;
    $('taken-note').textContent = theirs ? t('If you see theirs, Undo brings yours back. If you replace it, theirs is lost.') : t('If you replace it, theirs is lost.');
    const taken = (n: string) => [...built(), ...named()].some((x) => x.name.toLowerCase() === n.trim().toLowerCase());
    const first = id === NOW ? t('My design') : name;
    its.value = first;
    for (let n = 2; taken(its.value); n++) its.value = `${first.slice(0, 36)} ${n}`;
    const check = () => its.setCustomValidity(!its.value.trim() ? t('Write a name') : taken(its.value) ? t('There is already a layout with that name') : '');
    its.oninput = check;
    check();
    d.returnValue = '';
    d.showModal();
    its.select();
    return new Promise((done) => d.addEventListener('close', () => done(
      d.returnValue === 'new' ? { to: 'new', name: its.value.trim() } : d.returnValue === 'theirs' || d.returnValue === 'here' ? { to: d.returnValue } : null,
    ), { once: true }));
  }
  let busy = false;
  /** What is on show is now that of the file, also when undoing */
  const rename = (now: Doing, saved: Variant) => {
    const old = now.goes.id;
    const same = (list: Variant[]) => list.slice(list.findLastIndex((x) => x.id !== old) + 1);
    for (const v of [now.goes, ...same(now.past), ...same(now.future)]) {
      if (saved.adjust) v.adjust = true;
      else delete v.adjust;
      Object.assign(v, { id: saved.id, name: saved.name, ...(saved.of && { of: saved.of }), base: saved.base });
    }
  };
  async function keep(name: string, before?: Variant, plan?: { name: string; bring: string[] }, again = false): Promise<void> {
    if (busy) return;
    if (stopText()) return tell(t('{0}. Put it right to save.', stopText()));
    if (!store) return tell(t('Saving is still getting ready. Try again in a few seconds.'));
    const from = goes.id;
    let id = before?.id ?? newId();
    busy = true;
    let late = false;
    let last: Saved;
    /** What was on show when it was saved, in case it goes on changing meanwhile */
    let sent = '';
    try {
      await refresh(true);
      // While it was being read, another one may have been opened
      if (goes.id !== from) return;
      const file = fileOf(id);
      /** Someone has saved it since it was opened here */
      let taken = !!before && file?.version !== (id === from ? goes : before).base?.own;
      if (taken && file && 'locked' in file && file.locked) return tooLate(id);
      if (taken && !file && id !== NOW) return tell(t('Someone has deleted “{0}”. To keep yours, save it with a name.', before!.name));
      const its = planOf(goes);
      const works = DECORATES && !sameWorks(worksNow(), its.works) ? 'take' : its.id === goes.of ? overtakenWorks(worksNow(), goes.base?.works, its.works) : 'same';
      if (works === 'take') {
        remember();
        const taking = (v: Variant, e: Space): Variant => ({ ...withWorks(v, its.works, e), base: { ...v.base, works: its.works } });
        for (const e of otherFloors) {
          const now = doingOn(e);
          pendingOnes.set(e.id, { ...now, goes: taking(now.goes, e), past: [...now.past, now.goes], future: [] });
        }
        goes = taking(goes, space);
        viewer.refreshFloors();
        dressUp();
        if (stopText()) return tell(t('Someone has changed the plan and now something collides. Put it right to save.'));
      }
      if (taken || (works === 'ask' && !plan)) {
        const choice = await askTaken(name, id, taken ? file : fileOf(its.id), taken ? undefined : its);
        if (!choice) return;
        if (choice.to === 'theirs') return putVariant(savedAll().find((x) => x.id === id));
        if (choice.to === 'new') [name, id, before] = [choice.name, newId(), undefined];
        // Replacing goes on as always
        taken = choice.to === 'new';
      }
      const all = await filesFor(name, id, before, plan ?? (taken && works === 'ask'));
      if (!all) return;
      if (all.some((x) => JSON.stringify(withPieces(x)).length > MAX_VARIANT)) return tell(t('This layout has too many images of your own. Remove one to save it.'));
      state(t('Saving…'));
      sent = JSON.stringify([...partsNow()]);
      last = all.at(-1)!;
      for (const x of all) {
        let stamp: Stamp;
        try {
          stamp = await store.save(x, fileOf(x.id)?.version);
        } catch (err) {
          if (err instanceof Locked) return isPlan(x) ? tell(t('It cannot be saved: someone has locked this plan or one of its layouts.')) : tooLate(x.id);
          throw err;
        }
        refile([], { ...x, ...stamp });
      }
    } catch (err) {
      // In the instant since it was looked at. The second time, it is not that.
      late = err instanceof Overtaken && !again;
      if (late) return;
      console.error(err);
      return tell(err instanceof NotAllowed ? err.message : t('It could not be saved. Try again.'));
    } finally {
      busy = false;
      if (late) void keep(name, before, plan, true);
    }
    // From here on, what is on show is that layout, also when undoing. If another one was opened in the meantime, it stays.
    const savedHere = savedOnes.find((x) => x.id === last.id);
    if (goes.id === from && savedHere) {
      const still = JSON.stringify([...partsNow()]) === sent;
      for (const e of otherFloors) {
        const now = doingOn(e);
        const theirs = savedOn(e).find((x) => x.id === last.id);
        if (!theirs) continue;
        rename(now, theirs);
        pendingOnes.set(e.id, { ...now, goes: still ? withLock(structuredClone(theirs), false) : now.goes, unsaved: !still && isUnsaved(e, now.goes) });
      }
      rename({ goes, past, future }, savedHere);
      // As it will be read the next time, without what did not change anything
      if (still) goes = withLock(structuredClone(savedHere), false);
      goes.name = built().find((x) => x.id === goes.id)?.name ?? goes.name;
    }
    tell(store.lasting ? t('Saved: {0}', called(savedHere ?? goes)) : t('Saved only until you close the page.'));
    paint();
  }
  /** Saves on the variant on show. If it cannot be changed or it is new, false: it needs a name. */
  const saveNow = () => {
    if (drawing) {
      void keepDrawing();
      return true;
    }
    if (NO_SAVE) {
      if (DEMO) say(t('This is a demo: change whatever you like, but nothing is saved.'));
      return true;
    }
    // It is said here, before asking for a name
    if (stopText()) {
      void keep('');
      return true;
    }
    if (!canKeep()) return false;
    const before = savedAs()!;
    if (unsaved()) void keep(before.name, before);
    return true;
  };
  /** Asks for a name. With layouts to bring, also which ones. */
  function askName(title: string, first: string, { note = '', taken = [], bring = [], starts = false }: { note?: string; taken?: string[]; bring?: Variant[]; starts?: boolean } = {}): Promise<{ name: string; bring: string[]; empty: boolean } | null> {
    const d = $<HTMLDialogElement>('naming');
    const its = $<HTMLInputElement>('naming-name');
    $('naming-title').textContent = title;
    $('naming-note').textContent = note;
    $('naming-note').hidden = !note;
    $('naming-bring').hidden = !bring.length;
    $('naming-start').hidden = !starts;
    d.querySelector<HTMLInputElement>('[name=starts][value=mine]')!.checked = true;
    const boxes = checks(bring);
    $('naming-layouts').replaceChildren(...boxes.map((x) => x.l));
    const used = new Set(taken.map((n) => n.toLowerCase()));
    its.value = first;
    for (let n = 2; used.has(its.value.toLowerCase()); n++) its.value = `${first.slice(0, 36)} ${n}`;
    const check = () => its.setCustomValidity(!its.value.trim() ? t('Write a name') : used.has(its.value.trim().toLowerCase()) ? t('That name is already used') : '');
    its.oninput = check;
    // Enter would press the first button of the form, which is the one to cancel
    its.onkeydown = (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      d.querySelector<HTMLButtonElement>('[value=yes]')!.click();
    };
    check();
    d.returnValue = '';
    d.showModal();
    its.select();
    return new Promise((done) => d.addEventListener('close', () => done(d.returnValue === 'yes' ? { name: its.value.trim(), bring: boxes.filter((x) => x.box.checked).map((x) => x.box.value), empty: starts && !!d.querySelector<HTMLInputElement>('[name=starts][value=empty]')!.checked } : null), { once: true }));
  }
  /** Asks before what cannot be undone */
  function askSure(title: string, what: string, yes: string): Promise<boolean> {
    const d = $<HTMLDialogElement>('sure');
    $('sure-title').textContent = title;
    $('sure-what').textContent = what;
    $('sure-yes').textContent = yes;
    d.returnValue = '';
    d.showModal();
    return new Promise((done) => d.addEventListener('close', () => done(d.returnValue === 'yes'), { once: true }));
  }
  const namesIn = (p: KnownPlan) => layoutsIn(p).map((x) => x.name);
  /** Saves what is on show as another layout of its plan */
  async function saveAs() {
    if (NO_SAVE || stopText()) return void saveNow();
    const mine = savedAs();
    const asked = await askName(t('New layout'), mine && (goes.id === NOW || !canKeep()) ? t('My design') : goes.name, { note: t('It starts as what you see now.'), taken: namesIn(planOf(goes)) });
    if (asked) await keep(asked.name);
  }
  const DRAFT = t('It starts as a draft: only those who do building work see it until it is shared.');
  /** Another plan like the one on show, with the layout on show and those that are chosen */
  async function newPlan() {
    if (NO_SAVE || stopText()) return void saveNow();
    const others = layoutsIn(planOf(goes)).filter((x) => x.id !== goes.id && !x.empty);
    const asked = await askName(t('New plan'), t('Plan {0}', plans.length + 1), { note: [t('It starts with the walls you see now. The plan you had stays as it was.'), ...(DATA.session ? [DRAFT] : [])].join(' '), taken: plans.map((p) => p.name), bring: others, starts: true });
    if (!asked) return;
    const first = goes.id === NOW || goes.empty || asked.empty;
    if (asked.empty) empty();
    await keep(first ? t('Layout {0}', 1) : goes.name, undefined, asked);
  }
  /** Leaves every floor in cement and with nothing inside, with the building work there is. Undo brings back what there was. */
  function empty() {
    const works = worksNow();
    const emptied = ({ of, base }: Variant, e: Space): Variant => ({ ...withWorks(builtIn(e).find((x) => x.id === 'empty')!, works, e), id: '', of, base: { works: base?.works } });
    remember();
    lastOne = '';
    for (const e of otherFloors) {
      const now = doingOn(e);
      pendingOnes.set(e.id, { ...now, goes: emptied(now.goes, e), past: [...now.past, now.goes], future: [] });
    }
    goes = emptied(goes, space);
    comparing = false;
    viewer.refreshFloors();
    dressUp();
  }
  /** The layouts a room can be brought from: those of the plan on show, and the proposals of the home with its building work */
  function sources(): { name: string; id: string; parts: Parts }[] {
    const here = planOf(goes);
    const own = layoutsIn(here).filter((x) => x.id !== goes.id).map((x) => ({ id: x.id, name: x.name, parts: partsById(x.id) }));
    const proposals = ideas().filter((x) => x.id !== goes.id && PROPOSALS.some((p) => p.id === IDEAS.get(x.id)!.id)).map((x) => ({
      id: x.id, name: `${x.name} (${t('Proposal').toLowerCase()})`,
      parts: new Map([...partsById(x.id)].map(([floor, v]) => [floor, here.id === NOW_PLAN ? v : { ...withWorks(v, here.works, SPACES[floor]), of: here.id }])),
    }));
    return [...own, ...proposals];
  }
  /** Copies to the design on show what another one has in some rooms of this floor */
  async function bringFrom(first?: string) {
    const all = sources();
    const d = $<HTMLDialogElement>('bringing');
    const [list, every] = [$<HTMLSelectElement>('bring-from'), $<HTMLInputElement>('bring-all')];
    list.replaceChildren(...all.map((x) => new Option(x.name, x.id)));
    if (all.some((x) => x.id === first)) list.value = first!;
    const zones = zonesOn(space);
    const boxes = checks(bringableRooms(viewer.home).map((id) => ({ id, name: zones.get(id)! })));
    for (const { box } of boxes) box.checked = box.value === where.value;
    $('bring-rooms').replaceChildren(...boxes.map((x) => x.l));
    // With a single room ticked, closer to it: it is what would be brought
    const shoot = () => {
      const from = all.find((x) => x.id === list.value);
      const ticks = boxes.filter((x) => x.box.checked);
      const one = ticks.length === 1 ? [...viewer.home.rooms, ...viewer.home.terraces].find((z) => z.id === ticks[0].box.value) : undefined;
      $('bring-shot').replaceChildren(...(from ? [pictureOf('bringing', from.parts, one && { floor: space.id, id: one.id, polygon: one.polygon })] : []));
    };
    const ticked = () => {
      const n = boxes.filter((x) => x.box.checked).length;
      every.checked = n === boxes.length;
      every.indeterminate = n > 0 && n < boxes.length;
      $<HTMLButtonElement>('bring-yes').disabled = !n || !all.length;
    };
    list.onchange = shoot;
    every.onchange = () => {
      for (const { box } of boxes) box.checked = every.checked;
      ticked();
      shoot();
    };
    $('bring-rooms').onchange = () => {
      ticked();
      shoot();
    };
    ticked();
    d.returnValue = '';
    d.showModal();
    shoot();
    await new Promise((done) => d.addEventListener('close', done, { once: true }));
    const from = all.find((x) => x.id === list.value);
    const rooms = boxes.filter((x) => x.box.checked).map((x) => x.box.value);
    if (d.returnValue !== 'yes' || !vivid || !from || !rooms.length) return;
    const { goes: next, moved } = bringRooms(goes, from.parts.get(space.id)!, rooms, space);
    // What is locked stays where it is. What the home has built in comes held so as not to move it by accident, and goes with its room.
    const held = heldOn(space, goes, next).filter((m) => !m.was || goes.furniture[m.id]?.locked);
    if (held.length) return say(t('It would move something locked: {0}. Unlock it first.', new Intl.ListFormat(LANG).format(held.map((m) => m.name.toLowerCase()))));
    const names = new Intl.ListFormat(LANG);
    change('', (v) => {
      for (const k of Object.keys(v)) delete v[k as keyof Variant];
      Object.assign(v, next);
    });
    say([
      rooms.length === boxes.length ? t('This floor is now as in “{0}”.', from.name) : t('Brought from “{0}”: {1}.', from.name, names.format(rooms.map((z) => zones.get(z)!.toLowerCase()))),
      ...(moved.length ? [t('Also brought from another room, as there is only one of each: {0}.', names.format(moved.map((m) => m.toLowerCase())))] : []),
      t('Undo brings back what there was.'),
    ].join(' '));
  }
  $('bring-room').addEventListener('click', () => void bringFrom());
  $('new-layout').addEventListener('click', () => void saveAs());
  $('new-plan').addEventListener('click', () => void newPlan());
  /** Writes files one after another. What went wrong, if anything did. */
  async function writeAll(all: Saved[]): Promise<string> {
    try {
      for (const x of all) refile([], { ...x, ...(await store!.save(x, fileOf(x.id)?.version)) } as Filed);
      return '';
    } catch (err) {
      console.error(err);
      if (err instanceof Locked) return t('It cannot be saved: someone has locked this plan or one of its layouts.');
      if (err instanceof Overtaken) await refresh(true).catch(console.error);
      return err instanceof NotAllowed ? err.message : t('It could not be saved. Try again.');
    }
  }
  async function duplicateLayout(g: Variant) {
    const asked = await askName(t('Duplicate “{0}”', g.name), g.name, { taken: namesIn(planOf(g)) });
    if (!asked || !store || !vivid) return;
    const p = planOf(g);
    const copy = layoutFile(partsById(g.id), ALL, { id: newId(), name: asked.name, of: p.id, adjust: g.adjust });
    const wrong = await writeAll([...unfiled(p), copy]);
    if (wrong) return tell(wrong);
    // It is opened, unless something would be left unsaved
    const made = savedOnes.find((x) => x.id === copy.id);
    if (made && !unsaved()) putVariant(made);
    paint();
    state(t('Saved: {0}', asked.name));
  }
  async function renameLayout(g: Variant) {
    const asked = await askName(t('Change the name'), g.name, { taken: namesIn(planOf(g)).filter((n) => n !== g.name) });
    if (!asked || asked.name === g.name || !store || !vivid) return;
    await refresh(true).catch(console.error);
    const now = savedOnes.find((x) => x.id === g.id);
    if (!now) return tell(t('It could not be saved. Try again.'));
    const p = planOf(now);
    // What was being changed here goes on being of the file it was opened from
    const same = goes.id === g.id && goes.base?.own === now.base?.own;
    const wrong = await writeAll([...unfiled(p), layoutFile(partsById(g.id), ALL, { id: g.id, name: asked.name, of: p.id, adjust: now.adjust })]);
    if (wrong) return tell(wrong);
    if (same) for (const e of ALL) {
      const saved = savedOn(e).find((x) => x.id === g.id);
      if (saved) rename(isHere(e) ? { goes, past, future } : doingOn(e), saved);
    }
    paint();
    state(t('Saved: {0}', asked.name));
  }
  async function lock(v: Variant) {
    if (!store) return;
    const locked = !v.locked;
    const file = fileOf(v.id) ?? layoutFile(partsById(v.id), ALL, v);
    try {
      // Today's has no file of its own until something is done to it
      if (!fileOf(v.id)) Object.assign(file, await store.save(file));
      await store.lock(file, locked);
    } catch (err) {
      console.error(err);
      if (err instanceof Overtaken) await refresh(true).catch(console.error);
      return state(err instanceof NotAllowed ? err.message : t('It could not be done. Try again.'));
    }
    refile([], withLock(file, locked));
    state(locked ? t('“{0}” is locked: nobody can change or delete it.', v.name) : t('“{0}” can be changed again.', v.name));
    paint();
  }
  /** Locks the building work of a plan. Its layouts go on as they were, each one with its own lock. */
  async function lockPlan(p: KnownPlan) {
    if (!store || !vivid) return;
    // Today's, and those from before there were plans, have no file until something is done to them
    const wrong = p.filed ? '' : await writeAll([planFile(p, ALL)]);
    if (wrong) return tell(wrong);
    const file = fileOf(p.id)!;
    try {
      await store.lock(file, !p.locked);
    } catch (err) {
      console.error(err);
      return tell(err instanceof NotAllowed ? err.message : t('It could not be done. Try again.'));
    }
    refile([], withLock(file, !p.locked));
    paint();
    tell(p.locked ? t('The plan “{0}” can be changed again.', p.name) : t('The plan “{0}” is locked: its building work cannot be changed, and it cannot be deleted. It can still be decorated.', p.name));
  }
  /** Starts again from today's, with nothing to undo on any floor */
  function startAgain() {
    for (const e of otherFloors) pendingOnes.delete(e.id);
    viewer.refreshFloors();
    goes = structuredClone(start());
    past = [];
    future = [];
    dressUp();
  }
  /** The last layout of a plan takes the plan with it: not if it is the main one or it is locked, nor by whoever only decorates */
  function mayErase(g: Variant) {
    const p = planOf(g);
    if (p.id !== NOW_PLAN && layoutsIn(p).length < 2 && (p.main || p.locked || DECORATES)) return false;
    const file = fileOf(g.id);
    return !DECORATES || g.id === NOW || !file || !!(file as Variant).of || !changesPlan(file);
  }
  /** Whether going back to the original leaves the building work of today's plan as it is */
  const keepsWorks = () => DECORATES || !!plans[0].locked;
  /** Today's as the files of the home say. If its plan cannot be changed, with its building work. */
  const asInFiles = (e: Space) => (keepsWorks() ? withWorks(untouched(e), plans[0].works, e) : untouched(e));
  async function erase(g: Variant) {
    const { id } = g;
    if (!store) return;
    const last = planOf(g).id !== NOW_PLAN && layoutsIn(planOf(g)).length < 2;
    const sure = id === NOW ? await askSure(t('Back to the original'), t('“{0}” will be again as in the files of the home.', g.name), t('Go back'))
      : await askSure(t('Delete “{0}”?', g.name), last ? t('It is the only layout of its plan, which is deleted too. This cannot be undone.') : t('This cannot be undone.'), t('Delete'));
    if (!sure || !vivid) return;
    const plan = planOf(g);
    const worked = !sameWorks(plan.works);
    const others = layoutsIn(plan).filter((x) => x.id !== id && fileOf(x.id));
    const gone = [id];
    try {
      // The other layouts made on what today's plan was keep it, as a plan of their own
      if (id === NOW && worked && others.length && !keepsWorks()) {
        if (others.some((x) => x.locked)) return state(t('It cannot be changed because it has locked layouts: {0}.', new Intl.ListFormat(LANG).format(others.filter((x) => x.locked).map((x) => x.name))));
        const p = planFile({ ...plan, id: `plan-${newId()}`, name: t('{0}, with changes', plan.name).slice(0, 40) }, ALL);
        // Whoever could see it goes on seeing it
        for (const x of [{ ...p, shared: true }, ...others.map((o) => layoutFile(partsById(o.id), ALL, { ...o, of: p.id }))]) {
          refile([], { ...x, ...(await store.save(x, fileOf(x.id)?.version)) });
        }
      }
      // What was saved floor by floor stays, since others can go on it. That today's is as the files of the home say has to be written down.
      if (id === NOW && ((keepsWorks() && worked) || files.some((x) => ALL.some((e) => otherFloors.length && [currentId(e.id), nowPlan(e.id)].includes(x.id))))) {
        const blank = new Map(ALL.map((e) => [e.id, asInFiles(e)]));
        for (const x of [...(keepsWorks() ? unfiled(plan) : [planFile({ id: NOW_PLAN, name: plan.name, works: {} }, ALL)]), layoutFile(blank, ALL, { id, name: g.name, of: NOW_PLAN })]) {
          refile([], { ...x, ...(await store.save(x, fileOf(x.id)?.version)) });
        }
        gone.pop();
      } else {
        await store.erase(id, g.base?.own);
        if (plan.filed && (id === NOW ? worked : !others.length && plan.id !== NOW_PLAN)) {
          gone.push(plan.id);
          await store.erase(plan.id, fileOf(plan.id)?.version).catch(console.error);
        }
      }
    } catch (err) {
      console.error(err);
      if (err instanceof Locked) {
        await refresh(true).catch(console.error);
        return planOf(g).locked ? tell(t('It cannot be deleted: someone has locked its plan.')) : tooLate(id);
      }
      if (err instanceof Overtaken) {
        await refresh(true).catch(console.error);
        return tell(t('It has not been deleted: someone has just saved it. Look at it first.'));
      }
      return state(err instanceof NotAllowed ? err.message : t('It could not be deleted. Try again.'));
    }
    refile(gone);
    if (goes.id === id) startAgain();
    else paint();
    state(id === NOW ? t('It is again as in the files of the home.') : t('Layout deleted.'));
  }
  async function erasePlan(p: KnownPlan) {
    const its = layoutsIn(p);
    const list = new Intl.ListFormat(LANG);
    const locked = its.filter((x) => x.locked);
    if (locked.length) return state(t('It cannot be deleted because it has locked layouts: {0}.', list.format(locked.map((x) => x.name))));
    if (!(await askSure(t('Delete “{0}”?', p.name), its.length ? t('Its layouts are deleted too: {0}. This cannot be undone.', list.format(its.map((x) => x.name))) : t('This cannot be undone.'), t('Delete'))) || !store || !vivid) return;
    const here = planOf(goes).id === p.id;
    try {
      for (const x of its) {
        await store.erase(x.id, x.base?.own);
        refile([x.id]);
      }
      if (fileOf(p.id)) await store.erase(p.id, fileOf(p.id)!.version);
      refile([p.id]);
    } catch (err) {
      console.error(err);
      if (err instanceof Overtaken) await refresh(true).catch(console.error);
      state(err instanceof Overtaken ? t('It has not been deleted: someone has just saved it. Look at it first.') : err instanceof Locked ? t('It cannot be saved: someone has locked this plan or one of its layouts.') : err instanceof NotAllowed ? err.message : t('It could not be deleted. Try again.'));
      if (here && !savedAs()) startAgain();
      return paint();
    }
    if (here) startAgain();
    else paint();
    state(t('Plan deleted.'));
  }
  async function renamePlan(p: KnownPlan) {
    const asked = await askName(t('Change the name of the plan'), p.name, { taken: plans.filter((x) => x.id !== p.id).map((x) => x.name) });
    if (!asked || asked.name === p.name || !store || !vivid) return;
    const wrong = await writeAll([{ ...(fileOf(p.id) ?? planFile(p, ALL)), name: asked.name } as Saved]);
    if (wrong) state(wrong);
    paint();
  }
  /** Opens a plan with the layout that was seen last on it */
  const lastOn = new Map<string, string>();
  const openPlan = (p: KnownPlan) => {
    const its = layoutsIn(p);
    const g = its.find((x) => x.id === lastOn.get(p.id)) ?? its.find((x) => !x.empty) ?? its[0];
    if (g) putVariant(g);
  };
  /** On entering, or when the plan on show is no longer there: nothing of before is left to undo */
  const openMain = () => {
    openPlan(mainPlan());
    forget();
    paint();
  };
  const forget = () => {
    past = [];
    future = [];
    for (const e of otherFloors) Object.assign(pendingOnes.get(e.id) ?? {}, { past: [], future: [] });
  };
  /** The plan on show is no longer shared. What was not saved goes to the main one, one Undo away and without the building work of the other. */
  function leavePlan(was: KnownPlan, left: boolean) {
    const main = mainPlan();
    forget();
    if (left) {
      const moved = (v: Variant, e: Space): Variant => ({ ...withWorks(v, main.works, e), id: '', name: t('My design'), of: main.id, base: { works: main.works } });
      for (const e of otherFloors) {
        const now = doingOn(e);
        pendingOnes.set(e.id, { ...now, goes: moved(now.goes, e) });
      }
      goes = moved(goes, space);
      openPlan(main);
    } else openMain();
    say([t('“{0}” is no longer shared with you. You are now in “{1}”.', was.name, main.name), ...(left ? [t('Undo brings what you had not saved, on this plan.')] : [])].join(' '));
  }
  /** Who sees a plan, and whether it is the main one */
  async function setPlan(p: KnownPlan, to: 'draft' | 'shared' | 'main') {
    if (!store?.setPlan || !vivid) return;
    let wrong = '';
    try {
      if (to === 'draft') {
        const links = p.filed ? await store.linksOf!(p.id) : [];
        const what = [t('Only those who do building work will see it, with its layouts.'), ...(links.length ? [t('These links stop showing them: {0}.', new Intl.ListFormat(LANG).format(links))] : [])].join(' ');
        if (!(await askSure(t('Make “{0}” a draft?', p.name), what, t('Make it a draft'))) || !vivid) return;
        // Those from before there were plans do not say which one is theirs, and would still be seen
        const loose = layoutsIn(p).filter((x) => fileOf(x.id) && !(fileOf(x.id) as Variant).of);
        const locked = loose.filter((x) => x.locked).map((x) => x.name);
        if (locked.length) return tell(t('It cannot be changed because it has locked layouts: {0}.', new Intl.ListFormat(LANG).format(locked)));
        wrong = await writeAll([...unfiled(p), ...loose.map((x) => layoutFile(partsById(x.id), ALL, { ...x, of: p.id }))]);
      } else if (p.id !== NOW_PLAN) wrong = await writeAll(unfiled(p));
      if (wrong) return tell(wrong);
      await store.setPlan(p.id, to);
      await refresh(true);
    } catch (err) {
      console.error(err);
      if (err instanceof Overtaken) await refresh(true).catch(console.error);
      return tell(err instanceof NotAllowed ? err.message : t('It could not be done. Try again.'));
    }
    paint();
    tell(to === 'draft' ? t('“{0}” is a draft now.', p.name) : to === 'main' ? t('“{0}” is the main plan now: it opens on entering the home.', p.name) : t('“{0}” is shared now: everyone who enters the home sees it.', p.name));
  }
  if (NO_SAVE) for (const id of ['new-layout', 'new-plan', 'panel-save', 'building-note']) $(id).hidden = true;
  /** Someone had changed today's: it is shown if nothing has been touched yet; otherwise, what has been done is not saved over it */
  function arrive(before: Variant) {
    // A proposal is made on today's: if that has just been read, so is it
    const idea = isIdea(goes.id) && !past.length ? savedAs() : undefined;
    if (idea && !sameDesign(idea, goes)) {
      goes = withLock(structuredClone(idea), false);
      return dressUp();
    }
    if (goes.id !== NOW || sameDesign(before, start())) return paint();
    if (sameDesign(goes, before) && !past.length) {
      goes = withLock(structuredClone(start()), false);
      return dressUp();
    }
    for (const v of [goes, ...past, ...future]) if (v.id === NOW) Object.assign(v, { id: '', name: t('My design') });
    paint();
  }
  let tag = '';
  /** Brings what others have saved or deleted. When saving, `saving`, whoever saves says what comes of it. */
  async function refresh(saving = false) {
    const before = writes;
    const news = await store?.news?.(tag);
    // Nothing moves under whoever is dragging something, choosing in a window or saving
    if (!news || !vivid || before !== writes || (!saving && (busy || pressed || document.querySelector('dialog[open]')))) return;
    tag = news.tag;
    takeIn(news.list, saving);
  }
  const filed = (read: unknown[]) => read.filter((x): x is Filed => !!x && typeof x === 'object' && typeof (x as Saved).id === 'string');
  /** Whoever has not touched a design sees at once what others have saved on it. What is being changed stays as it is. */
  function takeIn(read: unknown[], saving: boolean) {
    const saidOn = () => ALL.map((e) => everyOn(e).find((x) => x.id === goes.id));
    const [was, calm, on] = [saidOn(), !unsaved(), planOf(goes)];
    files = filed(read);
    readFiles();
    savedOnes = readOnes.get(space.id)!;
    if (DATA.session && !SEES_DRAFTS && goes.of === on.id && !plans.some((p) => p.id === on.id)) return leavePlan(on, !calm && !VIEW_ONLY);
    const said = saidOn();
    const now = savedAs();
    const parts = [...partsNow().values()];
    const changed = !!was[0] && !!said[0] && was.some((v, i) => !sameDesign(v!, said[i]!));
    const [looks, others] = [(e: Space) => isHere(e), (e: Space) => !isHere(e)].map((which) => ALL.some((e, i) => which(e) && !!said[i] && !sameDesign(parts[i], said[i]!)));
    // Only with all its floors as they are saved, since on saving it is one thing
    if (now && (calm || !(looks || others))) {
      goes = withLock(structuredClone(now), false);
      ALL.forEach((e, i) => {
        const p = pendingOnes.get(e.id);
        if (p && !isHere(e)) p.goes = withLock(structuredClone(said[i]!), false);
      });
      if (looks) dressUp();
      if (others) viewer.refreshFloors();
    }
    paint();
    if (saving || !was[0] || (!changed && now)) return;
    if (!now) return say(t('Someone has deleted “{0}”. To keep yours, save it with a name.', was[0].name));
    const who = [fileOf(now.id), fileOf(now.of ?? '')].map(savedBy).filter((x) => x !== undefined).sort((a, b) => b.at.localeCompare(a.at))[0]?.by ?? t('Someone');
    say(calm ? t('{0} has saved changes in “{1}”. This is how it is now.', who, now.name) : t('{0} has saved changes in “{1}”. Yours are still here: when you save, you choose what to do.', who, now.name));
  }
  let pressed = false;
  /** Asks from time to time, and when coming back to the page */
  function keepUp() {
    const until = new AbortController();
    const { signal } = until;
    /** That it has been deleted is said once */
    let told = false;
    const look = () => {
      if (!vivid) return until.abort();
      if (!document.hidden && !busy) void refresh().then(() => (told = false), (err) => {
        console.warn(err);
        if (!(err instanceof Gone || err instanceof Moved) || told) return;
        told = true;
        if (err instanceof Moved) return say(unsaved() ? err.message : t('Someone has put right a measure of the outside of the home. Reload the page to see it.'));
        say(unsaved() ? err.message : t('This home has been deleted, or you can no longer enter it.'));
      });
    };
    const clock = setInterval(look, EVERY);
    signal.addEventListener('abort', () => clearInterval(clock));
    document.addEventListener('visibilitychange', look, { signal });
    addEventListener('pointerdown', () => (pressed = true), { capture: true, signal });
    for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => (pressed = false), { capture: true, signal });
  }
  const opening = !SHARED && !DEMO ? openStore() : undefined;
  keptOn(opening?.then((a) => a.previews));
  opening
    ?.then(async (a) => {
      const read = await a.read();
      const before = start();
      const beside = otherFloors.map(firstOn);
      // Pieces that came in a design and are not in the catalogue here are saved with it
      store = { ...a, save: (v, known) => (justSaved.add(v.id), a.save(withPieces(v), known)), lock: (v, locked) => a.lock(withPieces(v), locked) };
      keepUp();
      // Coming from another space, what was open here knows what it started from
      if (everRead) return takeIn(read, false);
      everRead = true;
      files = filed(read);
      readFiles();
      savedOnes = readOnes.get(space.id)!;
      if (otherFloors.some((e, i) => !sameDesign(firstOn(e), beside[i]))) viewer.refreshFloors();
      arrive(before);
      if (mainPlan().id !== NOW_PLAN && !past.length && !unsaved()) openMain();
    })
    .catch((err) => {
      console.error(err);
      state(t('The saved layouts could not be read. Reload the page to try again.'));
    });

  const hasChanges = () => !sameDesign(goes, start()) || otherFloors.some((e) => pendingOnes.has(e.id) && !sameDesign(pendingOnes.get(e.id)!.goes, firstOn(e)));
  /** What a design looks like, without what only says which one it is */
  const looksOf = (parts: Parts) => JSON.stringify(inOrder([...parts].map(([floor, { id: _, name: _n, locked: _l, base: _b, adjust: _a, ...v }]) => [floor, v])));
  /** Those already compared with today's */
  const compared = new Map<string, Spot[]>();
  /** The rooms where a design is not like today's */
  function affects(parts: Parts): Spot[] {
    const today: Parts = new Map(ALL.map((e) => [e.id, todayOn(e, originalOn(e), savedOn(e))]));
    const key = `${looksOf(today)}|${looksOf(parts)}`;
    let spots = compared.get(key);
    if (!spots) {
      spots = ALL.flatMap((e) => differingRooms(today.get(e.id)!, parts.get(e.id)!, e).map((z) => ({ floor: e.id, ...z })));
      if (compared.size > 200) compared.clear();
      compared.set(key, spots);
    }
    return spots;
  }
  /** The name a picture is left under: worked out from all that it shows, so that it is drawn again only when that changes */
  function nameOf(parts: Parts, floor: SpaceId, room?: string) {
    const e = SPACES[floor]!;
    const design = parts.get(floor)!;
    const { style, layout } = apply(e.style, e.derived, e.layout, design, e.proposals, e.data);
    const { pieces } = withPieces(design, true) as { pieces?: unknown };
    // What is called or locked in a way does not show
    const seen = JSON.stringify(inOrder([RECIPE, DATA.session?.about?.version, room, e.data, style, layout, pieces]), (k, v) => (k === 'name' || k === 'locked' || k === 'group' ? undefined : typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v));
    return `${fingerprint(seen)}.jpg`;
  }
  /** Layouts saved since the page was opened: their pictures are drawn without waiting for the list to be looked at */
  const justSaved = new Set<string>();
  /** The picture of a design: of the floor on show or, if it is told, closer to one room */
  function pictureOf(id: string, parts: Parts, spot?: Spot) {
    // A garage that stands apart cannot be pictured from the house
    const at = spot && (spot.floor === space.id || viewer.knows(spot.floor)) ? spot : undefined;
    const key = `${space.id}|${at ? `${at.floor}/${at.id}|` : ''}${looksOf(parts)}`;
    return preview({
      card: id,
      key,
      anyway: justSaved.has(id),
      name: () => nameOf(parts, at?.floor ?? space.id, at?.id),
      shoot: () => viewer.portray('plan', 360, 270, (floor) => {
        const e = SPACES[floor || space.id];
        return apply(e.style, e.derived, e.layout, parts.get(e.id)!, e.proposals, e.data);
      }, at?.floor, undefined, true, at?.polygon),
    });
  }
  /** Which groups of layouts have been opened or folded by hand. The others are as `paint` says. */
  const folds = new Map<string, boolean>();
  /** The actions of each card, to be listed when its menu is open */
  const menus = new Map<string, { name: string; acts: [string, string, () => void, boolean?][] }>();
  const actionsMenu = $('card-menu');
  /** Closes the menu of a card. What opened it says no more that it is open. */
  const forgetMenu = () => {
    acting = '';
    for (const b of document.querySelectorAll('[data-more]')) b.setAttribute('aria-expanded', 'false');
  };
  const shutMenu = () => {
    forgetMenu();
    if (actionsMenu.matches(':popover-open')) actionsMenu.hidePopover();
  };
  actionsMenu.addEventListener('beforetoggle', (e) => {
    if ((e as ToggleEvent).newState === 'closed') forgetMenu();
  });
  // Escape closes the menu, and nothing else
  actionsMenu.addEventListener('keydown', (e) => e.key === 'Escape' && e.stopPropagation());
  actionsMenu.querySelector('header button')!.addEventListener('click', shutMenu);
  dragToClose(actionsMenu, actionsMenu.querySelector('header')!, shutMenu);
  document.querySelector('#panel .body')!.addEventListener('scroll', () => acting && shutMenu(), { passive: true });
  /** Puts the menu of the card that has it open next to its button. On a phone it comes up from the bottom. */
  function showMenu() {
    const of = menus.get(acting);
    const button = $(building ? 'plans' : 'variants').querySelector<HTMLElement>(`[data-more="${CSS.escape(acting)}"]`);
    if (!of || !button) return shutMenu();
    const list = actionsMenu.querySelector<HTMLElement>('.menu')!;
    const focused = [...list.children].indexOf(document.activeElement!);
    actionsMenu.querySelector('h2')!.textContent = of.name;
    list.replaceChildren(...of.acts.map(([sign, label, f, danger]) => {
      const a = option(() => {
        shutMenu();
        f();
      }, icon(sign), text('span', label));
      a.classList.toggle('danger', !!danger);
      return a;
    }));
    const was = actionsMenu.matches(':popover-open');
    if (!was) actionsMenu.showPopover();
    if (!was || focused >= 0) (list.children[Math.max(0, focused)] as HTMLElement).focus();
    actionsMenu.style.top = actionsMenu.style.left = '';
    if (LOW.matches) return;
    const at = button.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = actionsMenu;
    actionsMenu.style.left = `${Math.max(8, at.right - w)}px`;
    actionsMenu.style.top = `${at.bottom + 4 + h > innerHeight - 8 ? at.top - h - 4 : at.bottom + 4}px`;
  }

  /** The layouts that change one room, under its name, and the rest together */
  function listLayouts(all: { li: HTMLElement; spot?: Spot; on: boolean }[]) {
    const grid = (cards: HTMLElement[]) => {
      const ul = Object.assign(document.createElement('ul'), { className: 'designs' });
      ul.append(...cards);
      return ul;
    };
    const order = ALL.flatMap((e) => [...zonesOn(e)].map(([id, name]) => ({ key: `${e.id}/${id}`, name, floor: e.name })));
    const rooms = order.flatMap((z) => {
      const of = all.filter((x) => x.spot && `${x.spot.floor}/${x.spot.id}` === z.key);
      // Two floors may have rooms of the same name
      return of.length ? [{ key: z.key, name: order.some((q) => q.key !== z.key && q.name === z.name) ? `${z.name} · ${z.floor}` : z.name, of }] : [];
    });
    const general = all.filter((x) => !rooms.some((g) => g.of.includes(x)));
    const box = $('variants');
    // With nothing to tell apart, there are no groups
    if (!rooms.length) return void box.replaceChildren(grid(general.map((x) => x.li)));
    const focused = (document.activeElement as HTMLElement | null)?.dataset.fold;
    box.replaceChildren(...[{ key: '', name: t('General'), of: general }, ...rooms].filter((g) => g.of.length).map((g) => {
      // With many, only what is general and where one is
      const open = folds.get(g.key) ?? (all.length <= 12 || !g.key || g.of.some((x) => x.on));
      const ul = grid(g.of.map((x) => x.li));
      ul.hidden = !open;
      const b = option(() => {
        folds.set(g.key, !open);
        paint();
      }, text('span', g.name), text('small', String(g.of.length)), icon('below'));
      b.className = 'fold';
      b.dataset.fold = g.key;
      b.setAttribute('aria-expanded', String(open));
      const head = document.createElement('h3');
      head.append(b);
      const section = document.createElement('section');
      section.append(head, ul);
      return section;
    }));
    if (focused !== undefined) box.querySelector<HTMLElement>(`[data-fold="${CSS.escape(focused)}"]`)?.focus();
  }

  /** Updates the panels with what is on show */
  function paint() {
    if (!vivid) return;
    const { style: e, layout: d } = shown();
    const placedSet = PROPOSALS.filter((p) => !comparing && goes.proposals.includes(p.id));
    for (const { p, b, collision } of ofAll) {
      const placed = placedSet.includes(p);
      b.setAttribute('aria-pressed', String(placed));
      const problems = placed || comparing ? [] : inTheWay(p);
      collision.hidden = !problems.length;
      collision.textContent = problems.length ? t('It does not combine with {0}. If you choose it, it replaces it.', new Intl.ListFormat(LANG).format(problems.map(([q, x]) => `${q} (${x})`))) : '';
    }
    putNames();
    listAll(d.furniture);
    $<HTMLButtonElement>('go-where').disabled = !where.value;
    paintMaterials(e);

    // What was being put together may have gone, by undoing
    for (const id of gathered ?? []) if (!d.furniture.some((m) => m.id === id)) gathered!.delete(id);
    const withIt = chosen && !isPart(chosen) ? companions(chosen) : [];
    viewer.frameToo(gathered ? [...gathered] : withIt.map((m) => m.id));
    $('card').hidden = !chosen;
    $('card').classList.toggle('gathering', !!gathered);
    $('card-gather').hidden = !gathered;
    const said = $('card-warn').textContent!;
    const why = chosen && clash.has(chosen.id) && !comparing ? reasonText(viewer.issuesOf(chosen)) : '';
    if (why || said === clashSaid) $('card-warn').textContent = why;
    clashSaid = why;
    if (chosen) {
      const m = chosen;
      $('card-name').textContent = m.name;
      $('card-credit').hidden = !m.credit;
      $('card-credit').textContent = (m.credit as string | undefined) ?? '';
      const like = driving(m);
      const locked = isLocked(m);
      const ofWorks = isOfWorks(m);
      /** It is changed in the other mode */
      const elsewhere = building && !ofWorks;
      $('card').classList.toggle('elsewhere', elsewhere);
      $('card-mode').hidden = DECORATES || (!building && !ofWorks) || (isPart(m) && m.part === 'wall');
      $('card-mode').replaceChildren(icon(building ? 'sofa' : 'works'), text('span', elsewhere ? t('Change it in Decorating') : building ? t('Change what it looks like') : t('Move it in Building work')));
      const wall = isPart(m) && m.part === 'wall';
      $('card-hint').textContent = elsewhere ? t('It is not building work.') : wall && fixedWall(home, m.id) ? whyFixed(fixedWall(home, m.id)!) : m.curved ? t('Pull its middle to curve it more or less, or its ends.') : wall ? t('Drag it to one side or the other, or pull its ends. What is against it goes with it.') : locked ? (ofWorks ? (DECORATES ? t('It is fixed in place.') : t('Where it is belongs to the building work.')) : t('It is locked where it is. Open the padlock to move it or remove it.'))
        : !like ? t('It is fixed in place.')
          : m.leans ? (viewer.levelOnly ? t('Drag it along the wall. It stands on what is under it.') : t('Drag it along the wall. It stands on what is under it and, if you lift it, it hangs.'))
          : like === 'wall' ? (viewer.levelOnly ? t('Drag it along the wall. Its height is changed here, or from inside.') : t('Drag it along the wall, or up and down.'))
            : onGlass(m) ? t('Drag it to hang it on another window.')
            : like === 'along' ? t('Drag it along the wall.')
              : like === 'ceiling' ? t('Drag it along the ceiling.') : t('Drag it to move it, and the button of the ring to turn it.');
      if (withIt.length) $('card-hint').textContent += ` ${withIt.length > 1 ? t('It goes with {0} more pieces.', withIt.length) : t('It goes with: {0}.', withIt[0].name)}`;
      if (gathered) $('gather-note').textContent = [t('Tap the pieces that go with it, in the house or in the list. Tap one again to leave it out.'), gathered.size ? t('Chosen: {0}.', namesOf(d.furniture.filter((q) => gathered!.has(q.id)))) : ''].join(' ');
      $('card-group').hidden = !groups(m);
      $('card-group').textContent = withIt.length ? t('Change the group') : t('Group pieces');
      $('card-ungroup').hidden = !withIt.length;
      const padlock = $('card-lock');
      padlock.hidden = ofWorks || elsewhere || (!isPart(m) && !driving({ ...m, locked: false }));
      padlock.replaceChildren(icon(locked ? 'lock' : 'unlock'));
      padlock.title = locked ? t('Unlock') : t('Lock');
      padlock.setAttribute('aria-label', padlock.title);
      padlock.setAttribute('aria-pressed', String(locked));
      if (like && KEYBOARD && !onGlass(m)) $('card-hint').textContent += ` ${IMPERIAL ? t('With the arrow keys it moves 1 in at a time, or 4 in with Shift.') : t('With the arrow keys it moves 1 cm at a time, or 10 cm with Shift.')}`;
      $('card-rotate').hidden = $('card-turn').hidden = !like || like === 'wall' || like === 'along' || like === 'across' || (like === 'ceiling' && m.size[0] === m.size[1]) || (isPart(m) && m.part === 'light');
      $('card-save-piece').hidden = !MAY_KEEP || building || isPart(m);
      $('card-remove').hidden = isPart(m) ? !mayTake(m) || m.part === 'wall' : locked;
      $('card-restore').hidden = locked || !(isPart(m) ? changedPart(m) : ofWorks && changedPoint(m));
      const ways = viewer.ways(m).map((q) => q.way);
      for (const b of document.querySelectorAll<HTMLElement>('#card-move [data-way]')) b.hidden = !ways.includes(b.dataset.way as Way);
      $('card-move').hidden = !ways.length;
      $('card-hang').hidden = like !== 'wall' || !!m.leans;
      measure(m);
      const kind = isOpening(m) ? 'joinery' as const : finishOf(m);
      offerFinishes(kind);
      $('card-material').hidden = !kind || building;
      finish.value = (isOpening(m) ? !comparing && goes.openings?.[m.id]?.material : m.finish) || '';
      const tone = isOpening(m) ? joineryDef(e, openingOf(viewer.home, m.id)).color : undefined;
      for (const { k, l, i, name, text } of colors) {
        // What covers a changing table is not bedding
        name.textContent = k === 'cover' && m.type === 'changing-unit' ? t('Changing mat') : text;
        if (tone) {
          l.hidden = k !== 'color' || building;
          if (!l.hidden && document.activeElement !== i) i.value = tone;
          continue;
        }
        // One that follows its room starts from its usual colour
        const usual = k === 'color' ? m.usual : k === 'top' ? m.usualTop : undefined;
        const own = isPicture(m) && (k === 'frame' || k === 'mount') ? (bordersOf(m)[k] ? m[k] ?? (k === 'frame' ? FRAME : MOUNT).color : '') : m[k] ?? usual ?? '';
        l.hidden = !/^#/.test(String(own)) || (k === 'color' && canBeLikeWall(m) && !!m.likeWall) || building;
        if (!l.hidden && document.activeElement !== i) i.value = own as string;
      }
      const kinds = building ? [] : kindsFor(m);
      $('card-kind').hidden = !kinds.length;
      if (kinds.length) {
        const own = ownSource(m);
        $('card-kind-name').textContent = m.type === 'socket' || m.type === 'switch' ? t('Type') : t('Type of light');
        // What the home came with is not in the list: it goes first
        const came = own ? undefined : spotlightAt(home, m.id) ? t('Spotlight of the house') : LAYOUT.furniture.find((q) => q.id === m.id)?.name ?? t('Its own');
        fitting.replaceChildren(...(came ? [new Option(came, '')] : []), ...kinds.map((p) => new Option(p.name, p.id)));
        fitting.value = goes.fittings?.[m.id] ?? own ?? '';
      }
      paintGlow(m);
      paintUse();
      $('card-extend').hidden = !isExtendable(m) || locked;
      if (isExtendable(m)) $('card-extend').textContent = isItOpen(m) ? t('Close to {0}', short(Math.round(m.closed * 100) / 100)) : t('Open to {0}', short(Math.round(m.open * 100) / 100));
      paintMeasures(m);
      paintWall(m);
      paintPicture(m);
      $('card-fill').hidden = !isBuiltIn(m) || locked;
      const [least, most] = isBuiltIn(m) ? doorLimits(m) : [0, 0];
      $('card-doors').hidden = least === most || locked;
      if (least !== most) {
        const r = $<HTMLInputElement>('card-doors-range');
        [r.min, r.max] = [String(least), String(most)];
        r.value = String(doorsOf(m));
      }
      paintWindow(m);
      paintDoor(m);
      paintRadiator(m);
      $('card-whole').hidden = sofaOf(m, d.furniture).length < 2;
      $('card-whole').setAttribute('aria-pressed', String(whole));
      $('card-swap').hidden = locked || !canSwap(m, d.furniture);
      $('card-face').hidden = building || locked || !hasFace(m);
      if (hasFace(m)) face.value = m.face ?? 'black';
      $('card-integrate').hidden = locked || !canIntegrate(m);
      $('card-integrate').textContent = m.integrated ? t('Make free-standing') : t('Build in');
      const led = ledIn(m);
      $('card-led').hidden = !led || building;
      $('card-led').textContent = led === 'under' ? (m.led ? t('Remove the light under it') : t('Add a light under it')) : m.led ? t('Remove the light inside') : t('Add a light inside');
      $('card-washes').hidden = locked || !canWash(m);
      $('card-washes').textContent = m.washes ? t('Plain seat') : t('Japanese seat');
      $('card-like-wall').hidden = locked || !canBeLikeWall(m);
      $('card-like-wall').textContent = m.likeWall ? t('Another colour than the wall') : t('Same finish as the wall');
      $('card-raise').hidden = !m.liftable || locked;
      if (m.liftable) {
        const r = $<HTMLInputElement>('card-height');
        [r.min, r.max] = DESK_HEIGHT.map((a) => String(a * 100));
        showLength(r, m.size[2]);
      }
    }

    $('lost').hidden = !goes.lost;
    $('lost-what').textContent = goes.lost ? lostText(goes.lost) : '';

    const changed = hasChanges();
    const pending = unsaved();
    const mine = savedAs();
    /** What is done on it can only be saved with another name */
    const fixed = !!mine && !canKeep();
    lastOn.set(planOf(goes).id, goes.id);
    /** A design to open, and what can be done with it */
    const card = (id: string, on: boolean, use: () => void, inside: (Node | string)[], signs: Node[], acts: [string, string, () => void, boolean?][]) => {
      const li = document.createElement('li');
      li.classList.toggle('on', on);
      const b = option(use, ...inside);
      b.className = 'choose';
      b.setAttribute('aria-pressed', String(on));
      li.append(b, ...signs);
      if (!acts.length) return li;
      const name = b.querySelector('span')!.textContent!;
      menus.set(id, { name, acts });
      // Whether the press began with the menu open: by the time it is a click, the menu has closed itself
      let had = false;
      const more = option(() => {
        acting = had ? '' : id;
        had = false;
        paint();
        if (!acting) $(building ? 'plans' : 'variants').querySelector<HTMLElement>(`[data-more="${CSS.escape(id)}"]`)?.focus();
      }, icon('more'));
      more.addEventListener('pointerdown', () => (had = acting === id));
      more.className = 'ico';
      more.dataset.more = id;
      more.title = t('What can be done with it');
      more.setAttribute('aria-label', `${more.title}: ${name}`);
      more.setAttribute('aria-expanded', String(acting === id));
      li.append(more);
      return li;
    };
    const lockSign = (title: string) => {
      const l = Object.assign(document.createElement('span'), { className: 'ico', title });
      l.append(icon('lock'));
      return l;
    };
    const row = (g: Variant, kind: 'built' | 'idea' | 'saved' | 'new') => {
      const on = g.id === goes.id;
      const idea = IDEAS.get(g.id);
      const by = savedBy(fileOf(g.id));
      const may = !!store && !NO_SAVE && kind !== 'new';
      const original = g.id === NOW && ALL.every((e) => sameDesign(firstOn(e), asInFiles(e)));
      // What is on show without a place of its own is pictured as it is
      const parts = kind === 'new' ? partsNow() : partsById(g.id);
      const spots = affects(parts);
      // With a single room to show, closer to it. It is then listed under its name.
      const spot = spots.length === 1 ? spots[0] : undefined;
      const rooms = idea && !spot ? new Intl.ListFormat(LANG).format(zonesOf(idea, LAYOUT, home).map((z) => zonesOn(space).get(z)!.toLowerCase())) : '';
      const li = card(g.id, on, () => (on && !pending ? undefined : putVariant(g)), [
        pictureOf(g.id, parts, spot),
        text('span', g.name),
        ...(idea ? [
          Object.assign(text('b', t('Proposal')), { className: 'chip shared' }),
          ...(rooms ? [Object.assign(text('small', rooms), { className: 'by' })] : []),
          Object.assign(text('small', idea.reason), { className: 'why', title: idea.reason }),
        ] : []),
        ...(by ? [Object.assign(text('small', `${by.by}, ${whenSaved(by.at)}`), { className: 'by', title: t('Who saved it last, and when') })] : []),
        ...(on && pending ? [text('small', DEMO ? t('Changed') : t('Unsaved changes'))] : []),
        ...(g.adjust ? [text('small', t('Needs adjusting: something collides'))] : []),
      ], kind === 'built' ? [lockSign(t('It always stays as it is'))] : g.locked ? [lockSign(t('Locked'))] : [], [
        ...(!on && !VIEW_ONLY ? [['layers', t('Bring a room'), () => void bringFrom(g.id)] as [string, string, () => void]] : []),
        ...(may ? [['copy', t('Duplicate'), () => void duplicateLayout(g)] as [string, string, () => void]] : []),
        ...(may && kind === 'saved' && g.id !== NOW && !g.locked ? [['pencil', t('Change the name'), () => void renameLayout(g)] as [string, string, () => void]] : []),
        ...(may && kind === 'saved' && mayLock ? [[g.locked ? 'unlock' : 'lock', g.locked ? t('Unlock') : t('Lock it'), () => void lock(g)] as [string, string, () => void]] : []),
        ...(may && kind === 'saved' && !g.locked && !original && mayErase(g) ? [[g.id === NOW ? 'back' : 'bin', g.id === NOW ? t('Back to the original') : t('Delete'), () => void erase(g), true] as [string, string, () => void, boolean]] : []),
      ]);
      return { li, spot, on };
    };
    const here = planOf(goes);
    menus.clear();
    listLayouts([
      ...[...built(), ...named()].filter((g) => SHARED || planOf(g).id === here.id).map((g) => row(g, ORIGINAL.some((x) => x.id === g.id) && g.id !== NOW ? 'built' : 'saved')),
      // Those of the home are made on today's plan
      ...(VIEW_ONLY || here.id !== NOW_PLAN ? [] : ideas().filter((g) => PROPOSALS.some((p) => p.id === IDEAS.get(g.id)!.id)).map((g) => row(g, 'idea'))),
      // Opened from a file, still without a place of its own
      ...(!mine ? [row(goes, 'new')] : []),
    ]);
    if (!SHARED && !DEMO) $('subtitle').textContent = $('subtitle').title = here.name;
    // Whoever has entered also finds there the way to their other homes
    $<HTMLButtonElement>('open-plans').disabled = !!SHARED || (!DATA.session?.me && plans.length < 2);
    /** What is said of a plan where others enter too. Whoever does not see the drafts has nothing to tell apart. */
    const main = mainPlan();
    const chipOf = (p: KnownPlan) => {
      if (!SEES_DRAFTS || plans.length < 2) return [];
      const [kind, name] = p.draft ? ['sketch', t('Draft')] : p.id === main.id ? ['main', t('Main')] : ['shared', t('Shared')];
      return [Object.assign(text('b', name), { className: `chip ${kind}` })];
    };
    const titleOf = (p: KnownPlan) => {
      const line = document.createElement('div');
      line.append(text('span', p.name), ...chipOf(p));
      return line;
    };
    /** Whoever cannot change the plans has nothing to do with their locks */
    const signsOf = (p: KnownPlan) => (p.locked && !VIEW_ONLY && !DECORATES ? [lockSign(t('Locked'))] : []);
    const edits = new Map(plans.map((p) => [p.id, lastEdit(p)]));
    /** Who edited it last and when, as in the layouts */
    const editOf = (p: KnownPlan) => {
      const by = edits.get(p.id);
      return by ? [Object.assign(text('small', `${by.by}, ${whenSaved(by.at)}`), { className: 'by', title: t('Who edited it last, and when') })] : [];
    };
    // The main one first, and the others from the last one edited. Those that do not say when go at the end, by name.
    const listed = [main, ...plans.filter((p) => p !== main).sort((a, b) => (edits.get(b.id)?.at ?? '').localeCompare(edits.get(a.id)?.at ?? ''))];
    for (const id of ['choose-plan', 'choose-plan-note']) $(id).hidden = plans.length < 2;
    $('choose-plan').replaceChildren(...listed.map((p) => card(p.id, p.id === here.id, () => (p.id === here.id ? undefined : openPlan(p)), [titleOf(p), ...editOf(p)], signsOf(p), [])));
    if (!VIEW_ONLY) $('plans').replaceChildren(...listed.map((p) => {
      const on = p.id === here.id;
      const may = !!store && !NO_SAVE && p.id !== NOW_PLAN;
      const manages = !!store?.setPlan && DATA.session?.permission === 'admin' && p.id !== main.id;
      const acts: [string, string, () => void, boolean?][] = [
        ...(may && !p.locked ? [['pencil', t('Change the name'), () => void renamePlan(p)] as [string, string, () => void]] : []),
        ...(manages && !p.draft ? [['house', t('Make it the main plan'), () => void setPlan(p, 'main')] as [string, string, () => void]] : []),
        ...(manages && p.id !== NOW_PLAN ? [[p.draft ? 'eye' : 'eye-off', p.draft ? t('Share it') : t('Make it a draft'), () => void setPlan(p, p.draft ? 'shared' : 'draft')] as [string, string, () => void]] : []),
        ...(store && !NO_SAVE && mayLock ? [[p.locked ? 'unlock' : 'lock', p.locked ? t('Unlock') : t('Lock it'), () => void lockPlan(p)] as [string, string, () => void]] : []),
        ...(may && !p.main && !p.locked ? [['bin', t('Delete'), () => void erasePlan(p), true] as [string, string, () => void, boolean]] : []),
      ];
      return card(p.id, on, () => (on ? undefined : openPlan(p)), [
        titleOf(p),
        ...editOf(p),
        ...(on && !sameWorks(p.works, worksNow()) ? [text('small', DEMO ? t('Changed') : t('Unsaved changes'))] : []),
      ], signsOf(p), acts);
    }));
    if (acting) showMenu();
    document.body.classList.toggle('unsaved', pending && !NO_SAVE);
    for (const e of document.querySelectorAll('[data-draft]')) e.textContent = called(goes);
    $('draft-save').querySelector('span')!.textContent = mine && !fixed ? t('Save') : t('Save as…');
    $('panel-save').querySelector('span')!.textContent = !mine || fixed || (building && here.locked && !sameWorks(here.works, worksNow())) ? t('Save as…') : building ? t('Save plan') : t('Save layout');
    $('draft-as').hidden = !mine || fixed;
    const collides = clashText();
    const stops = stopText();
    $<HTMLButtonElement>('panel-save').disabled = !pending || !!stops;
    for (const id of ['draft-save', 'draft-as', 'new-layout', 'new-plan']) $<HTMLButtonElement>(id).disabled = !!stops;
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-clash]')) {
      b.hidden = !collides;
      b.disabled = !clash.size;
      b.querySelector('span')!.textContent = stops || !clash.size ? collides : clash.size > 1 ? t('{0} pieces need another place', clash.size) : t('One piece needs another place');
    }
    $('variant-note').textContent = DEMO ? t('This is a demo: change whatever you like, but nothing is saved.') : fixed ? t('“{0}” stays as it is. Give what you do a name to keep it.', goes.name) : t('Ways to decorate the plan “{0}”. Tap one to see it.', here.name);
    // Where one is, at the top of the panel
    const at = [here.name, goes.name || t('Not saved yet')];
    $('you-are').replaceChildren(text('span', at[0]), text('b', at[1]));
    $('you-are').title = at.join(' › ');
    const c = $<HTMLButtonElement>('compare');
    c.disabled = !changed;
    c.setAttribute('aria-pressed', String(comparing));
    c.title = comparing ? t('Back to my changes') : t('Compare with the current house');
    c.setAttribute('aria-label', c.title);
    $<HTMLButtonElement>('reset').disabled = !changed;
    $<HTMLButtonElement>('redo').disabled = !future.length;
    $<HTMLButtonElement>('undo').disabled = !past.length;
    // With only one plan, the home can be drawn again whole, outer walls too.
    // With several floors or a pitched roof, what goes around the walls cannot be worked out from them alone
    $('draw-home').hidden = drawing || !DRAWS || !building || plans.length > 1 || FLOORS.length > 1 || !!home.pitchedRoofs?.length;
    if (drawing) {
      paintWidths();
      document.body.classList.toggle('unsaved', drawnOn());
      $('panel-save').querySelector('span')!.textContent = $('draft-save').querySelector('span')!.textContent = t('Save the home');
      $<HTMLButtonElement>('panel-save').disabled = !viewer.home.rooms.length || !drawnOn() || !!stops;
      $('draft-as').hidden = true;
      // There is no design yet to be named
      for (const e of document.querySelectorAll('[data-draft]')) e.textContent = '';
    }
  }
  // Direct link to a proposal, or to one of the styles in the files of the home: ?layout=one,another&style=…
  const q = new URLSearchParams(location.search);
  const asks = (k: string, thereIs: { id: string }[]) => thereIs.find((x) => x.id === q.get(k))?.id ?? 'current';
  const asked = () => {
    const ids = combinable(q.get('layout')?.split(',') ?? [], home, LAYOUT, PROPOSALS);
    const whole = agreeing(ALL, ids.filter((id) => PROPOSALS.some((p) => p.house && p.id === id)));
    return ids.filter((id) => (whole.includes(id) && !DECORATES) || !PROPOSALS.some((p) => p.house && p.id === id));
  };
  if (!prior && !space.bare && !VIEW_ONLY) {
    const [style, ids] = [asks('style', DERIVED), asked()];
    const idea = ids.length === 1 && style === 'current' ? ideas().find((x) => x.id === `proposal-${ids[0]}`) : undefined;
    if (idea) goes = structuredClone(idea);
    else Object.assign(goes, { style, proposals: ids });
  }
  // Something else than what the viewer has just drawn
  if (prior || SHARED || !sameDesign(goes, untouched(space))) dressUp();
  else {
    viewer.layout = inMode(viewer.layout);
    paint();
  }

  /** Whether there are changes made here that would go with the page */
  const toLose = () => !NO_SAVE && (drawing ? drawnOn() : past.length > 0 && unsaved());
  return {
    paint,
    paintUse,
    toLose,
    /** Whether it is in building work, and how to go from one to the other */
    get building() {
      return building;
    },
    setBuilding,
    writeMeasure,
    tools,
    /** The tab on show is another one */
    onTab: () => {
      viewer.onlyWalls = !$('s-rooms').hidden;
      if (!viewer.onlyWalls) tools.pick('pick');
      viewer.repaint();
    },
    set onPlan(f: () => void) {
      onPlan = f;
    },
    set onMode(f: () => void) {
      onMode = f;
    },
    set onNames(f: (zones: Zone[]) => void) {
      onNames = f;
      f([...viewer.home.rooms, ...viewer.home.terraces]);
    },
    saveNow,
    saveAs,
    /** Keeps the unfinished changes when moving to the other space */
    rememberPending() {
      pendingOnes.set(space.id, { goes, past, future, savedOnes, unsaved: toLose() });
      vivid = false;
    },
    chooseRoom,
    offer,
    undo: () => jump(past, future),
    redo: () => jump(future, past),
    reset: () => putVariant(),
    /** What is on show, with its name */
    current: () => ({ name: goes.name || space.title, layout: shown().layout }),
    /** Designs that can be compared: the present one, the current house, the proposals and the saved ones */
    designs: () => {
      const mine = partsNow();
      const from = (n: string, parts: Parts, use: () => void) => ({ name: n, use, view: (id = space.id) => {
        const e = SPACES[id];
        return apply(e.style, e.derived, e.layout, parts.get(id)!, e.proposals, e.data);
      } });
      const saved = (g: Variant) => from(called(g), partsById(g.id), () => putVariant(g));
      /** Today's with a proposal, which may change other floors */
      const proposed = (p: DerivedLayout): Parts => new Map(ALL.map((e) => {
        const v = structuredClone(firstOn(e));
        return [e.id, { ...v, proposals: [...v.proposals.filter((id) => id !== p.id && !wholeOnes(e, v).includes(id)), p.id] }];
      }));
      const others = [
        ...built().map(saved),
        ...ideas().filter((g) => !VIEW_ONLY && PROPOSALS.some((p) => p.id === IDEAS.get(g.id)!.id)).map(saved),
        ...(VIEW_ONLY || DECORATES ? [] : forAll).map((p) => from(p.name, proposed(p), () => putVariant(proposed(p).get(space.id)))),
        ...named().map(saved),
      ];
      return hasChanges() ? [from(t('What you see now'), mine, () => {}), ...others] : others;
    },
    async exportAll() {
      const { of: _, adjust: _a, base: _b, ...own } = goes;
      const called = ORIGINAL.some((g) => g.id === goes.id) ? t('My design') : goes.name;
      const layout = otherFloors.length ? joinVariant('', called, partsNow()) : { ...own, id: '', name: called, ...(space.id !== 'home' && { space: space.id }) };
      const design = await withImages(withPieces(layout, true)).catch(console.error);
      if (!design) return say(t('The images of the design could not be read. Try again.'));
      const ok = await deliver(`house-${forFile(called)}.json`, new Blob([JSON.stringify(stamped(design), null, 2)], { type: 'application/json' }));
      if (ok) say(t('Design exported.'));
    },
    async open(f: File) {
      const read = await f.text().then(JSON.parse).catch(() => null);
      const bad = () => say(t('That file is not a design for this house.'));
      if (!read || typeof read !== 'object' || isPlan(read) || (spaceOf(read) !== WHOLE && !ALL.some((e) => e.id === spaceOf(read)))) return bad();
      let x;
      try {
        x = await keepImages(read, store?.keepImage);
      } catch (err) {
        console.error(err);
        return say(err instanceof NotAllowed ? err.message : t('The images of that design could not be saved. Try again.'));
      }
      // One of a single floor, from before, takes the others from today's. A plan of another house means nothing here.
      const own = { ...caughtUp(x, ALL), id: `~${newId()}`, locked: false, of: undefined, adjust: undefined };
      const file = (wholeFiles([own], ALL) as HouseVariant[]).find((y) => y.id === own.id);
      const today = everyOn(space).some((v) => v.id === NOW) ? partsById(NOW) : null;
      if (file?.floors && today) for (const [id, v] of today) file.floors[id] ??= { ...structuredClone(v), follows: true } as Partial<Variant>;
      const parts = partsIn(file, ALL);
      if (!parts) return bad();
      // With the same building work as a plan, it goes in it. Otherwise, saving it asks.
      const works = worksOf(parts, ALL);
      let of = plans.find((p) => sameWorks(p.works, works))?.id;
      // Whoever only decorates opens it on the plan they are in
      const without = !of && DECORATES ? planOf(goes) : undefined;
      if (without) {
        of = without.id;
        for (const e of ALL) parts.set(e.id, withWorks(parts.get(e.id)!, without.works, e));
      }
      for (const v of parts.values()) Object.assign(v, { of, base: { works: planOf({ ...v, of }).works } });
      const v = parts.get(space.id)!;
      broughtOnes.set(v.id, parts);
      putVariant(v);
      opened(v, [...parts.values()].flatMap((q) => q.lost ?? []), without);
    },
    /** On entering a room, materials refer to it */
    inZone(id: string | null) {
      const d = id && zonesOn(space).has(id) ? id : '';
      if (where.value === d) return;
      where.value = d;
      onlyWall = '';
      paint();
    },
  };
}
