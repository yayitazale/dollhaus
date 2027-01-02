// What is saved covers the whole house: all its floors, and its garages. This reads what was saved floor by floor, before that, as if it did too.
// The server and the web use it, on the files as they are.

/** What the designs and plans of a house with several floors have as their space. That of each floor goes inside, in `floors`. */
export const WHOLE = 'whole';
/** Id today's design is saved with, of the whole house or of one of its floors as it was before */
export const currentId = (space) => (space === 'home' ? 'current' : `current-${space}`);
/** The plan of the home as it is today */
export const nowPlan = (space) => `plan-${currentId(space)}`;

const isObject = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
export const isPlan = (x) => x?.kind === 'plan';
/** Space of something just read */
export const spaceOf = (x) => (typeof x?.space === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(x.space) ? x.space : 'home');

/** The plan of the home as it is today, of the whole house or of a floor as it was before. It is always there, even if it has no file, and always shared: every other one is drawn from it. */
export const isNowPlan = (id) => /^plan-current(-|$)/.test(id);
/** A plan that only whoever does building work sees */
export const isDraft = (x) => isPlan(x) && x.draft === true && x.main !== true && !isNowPlan(x.id);
/** The files without the draft plans and their layouts. A layout whose plan cannot be read is left out too: it could be a draft. */
export function sharedOnly(files) {
  const shared = new Set(files.filter((x) => isPlan(x) && !isDraft(x)).map((x) => x.id));
  return files.filter((x) => (isPlan(x) ? shared.has(x.id) : typeof x?.of !== 'string' || isNowPlan(x.of) || shared.has(x.of)));
}

/** Whether all that is in `a` is also in `b`, as it is there */
function within(a, b) {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => within(x, b[i]));
  if (isObject(a)) return Object.entries(a).every(([k, x]) => within(x, isObject(b) ? b[k] : undefined));
  return typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 0.0015 : a === b;
}
/** Whether a plan has no building work that is not already in what is saved with that id: a plan or, from before there were plans, the design it comes out of */
export function isKnownWork(p, id, files, spaces) {
  const all = wholeFiles(files, spaces);
  const plan = all.find((x) => isPlan(x) && x.id === id);
  const from = plan ?? all.find((x) => !isPlan(x) && !x.of && `plan-${x.id}` === id);
  if (!from) return false;
  const parts = Object.values(isObject(from.floors) ? from.floors : {});
  const designs = plan ? (plan.designs ?? []) : [from, ...parts].flatMap((x) => x.proposals ?? []);
  return (p.designs ?? []).every((x) => designs.includes(x)) && within(p.plan ?? {}, from.plan)
    && Object.entries(p.floors ?? {}).every(([k, works]) => within(works, plan ? plan.floors?.[k] : from.floors?.[k]?.plan));
}
/** Whether a design changes something of the plan of the home, be it building work or looks */
export const changesPlan = (v) => [v, ...Object.values(isObject(v.floors) ? v.floors : {})].some((x) => Object.values(x?.plan ?? {}).some((y) => Object.keys(y ?? {}).length));
/** Whether a layout brings building work that belongs to its plan */
export const bringsWorks = (v) => [v, ...Object.values(isObject(v.floors) ? v.floors : {})].some((x) => ['points', 'rooms', 'lights', 'walls', 'limits'].some((k) => Object.keys(x?.plan?.[k] ?? {}).length)
  // An opening that is new or has been closed up. Its look belongs to the layout.
  || Object.values(x?.plan?.openings ?? {}).some((h) => ['wall', 'type', 'name', 'removed'].some((k) => h?.[k] !== undefined)));

/** What one change in the plan leaves on top of another, as `joinPlans` in `src/fixture-changes.ts` */
const over = (a = {}, b = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((part) => [part, Object.fromEntries([...new Set([...Object.keys(a[part] ?? {}), ...Object.keys(b[part] ?? {})])].map((id) => {
  const [x, y] = [a[part]?.[id], b[part]?.[id]];
  // Whether something has its light is only yes or no
  return [id, typeof (y ?? x) === 'boolean' ? y ?? x : { ...x, ...y }];
}))]));

/** A layout with the building work of its plan already in it, for whoever does not read the plans */
export function withPlan(v, files) {
  const p = v?.of ? files.get(v.of) : null;
  if (!isPlan(p)) return v;
  if (!isObject(v.floors)) return { ...v, plan: over(v.plan, p.plan) };
  const { designs = [], floors: works = {} } = p;
  return { ...v, floors: Object.fromEntries([...new Set([...Object.keys(v.floors), ...Object.keys(works)])].map((id) => {
    const part = v.floors[id] ?? {};
    return [id, { ...part, proposals: [...designs, ...(part.proposals ?? []).filter((x) => !designs.includes(x))], plan: over(part.plan, works[id]) }];
  })) };
}

/** What a design says of a floor, without what is of the design as a whole */
const partOf = ({ id: _, name: _n, locked: _l, space: _s, of: _o, adjust: _a, pieces: _p, version: _v, saved: _w, ...part }) => part;
/** The design of one floor in one of the whole house */
export const floorOf = ({ floors, space: _, ...rest }, id) => ({ ...rest, ...floors[id], ...(id !== 'home' && { space: id }) });

/**
 * The files of a house, all of them of the whole house if it has several floors. `spaces` are its floors and garages, `{ id, name }`.
 * What was saved for one floor becomes one of the whole house where the others are as today's designs of then say. It keeps its id, so
 * saving it writes over its file, and until then nothing is written. A floor added to one that already was of several `follows` them. In a house with one floor, it is the other way round.
 */
export function wholeFiles(files, spaces) {
  const ids = spaces.map((e) => e.id);
  const all = files.filter(isObject);
  const byId = new Map(all.map((x) => [x.id, x]));
  // A house that has had more floors goes on as one of several
  if (ids.length < 2 && !spaces.some((e) => e.house)) return all.map((x) => (spaceOf(x) === WHOLE && isObject(x.floors) ? narrowed(x, ids[0], byId) : x));

  /** What each floor had as today's: its design, and the building work of its plan */
  const today = new Map(ids.flatMap((id) => {
    const [own, plan] = [currentId(id), nowPlan(id)].map((k) => (byId.has(k) && spaceOf(byId.get(k)) === id ? byId.get(k) : undefined));
    if (!own && !plan) return [];
    const works = own && !own.of ? own.plan : over(own?.plan, plan?.plan);
    return [[id, { own, part: { ...(own && partOf(own)), ...(works && { plan: works }) }, works: plan?.plan ?? own?.plan }]];
  }));
  const others = (mine) => Object.fromEntries([...today].filter(([id]) => id !== mine).map(([id, x]) => [id, x.part]));
  const worksOfOthers = (mine) => Object.fromEntries([...today].filter(([id, x]) => id !== mine && x.works).map(([id, x]) => [id, x.works]));
  const pieces = (...from) => {
    const r = Object.assign({}, ...from.map((x) => x?.pieces).filter(isObject));
    return Object.keys(r).length ? { pieces: r } : {};
  };
  /** Two floors could have something with the same name */
  const called = (x, id) => {
    const same = all.some((y) => y !== x && isPlan(y) === isPlan(x) && spaceOf(y) !== id && y.name === x.name);
    return same && typeof x.name === 'string' ? `${x.name.slice(0, 20)} (${spaces.find((e) => e.id === id).name.slice(0, 17)})` : x.name;
  };

  const r = all.flatMap((x) => {
    const id = spaceOf(x);
    if (id === WHOLE) return isPlan(x) || !isObject(x.floors) ? [x] : [{ ...x, floors: { ...Object.fromEntries(Object.entries(others()).map(([k, part]) => [k, { ...part, follows: true }])), ...x.floors }, ...pieces(...[...today].filter(([k]) => !(k in x.floors)).map(([, t]) => t.own), x) }];
    if (!ids.includes(id) || x.id === currentId(id) || x.id === nowPlan(id)) return [];
    const { version, saved, locked, of, adjust } = x;
    const kept = { id: x.id, name: called(x, id), space: WHOLE, ...(version && { version }), ...(saved && { saved }) };
    if (isPlan(x)) return [{ kind: 'plan', ...kept, ...(x.draft && { draft: true }), ...(x.main && { main: true }), ...(locked && { locked }), floors: { ...worksOfOthers(id), [id]: x.plan ?? {} } }];
    return [{
      ...kept, ...(locked && { locked }), ...(of && { of: of === nowPlan(id) ? nowPlan(WHOLE) : of }), ...(adjust && { adjust }),
      ...pieces(...[...today].filter(([k]) => k !== id).map(([, t]) => t.own), x), floors: { ...others(id), [id]: partOf(x) },
    }];
  });
  if (!today.size) return r;
  if (!byId.has(nowPlan(WHOLE)) && Object.keys(worksOfOthers()).length) r.push({ kind: 'plan', id: nowPlan(WHOLE), name: 'Current', space: WHOLE, floors: worksOfOthers() });
  const owns = [...today.values()].flatMap((x) => x.own ?? []);
  if (!byId.has(currentId(WHOLE)) && owns.length) r.push({ id: currentId(WHOLE), name: 'Current', space: WHOLE, of: nowPlan(WHOLE), ...(owns.some((x) => x.locked) && { locked: true }), ...pieces(...owns), floors: others() });
  return r;
}

/** Something of the whole house, where only one floor is left */
function narrowed(x, id, byId) {
  const own = (k, one) => (k === one(WHOLE) && !byId.has(one(id)) ? one(id) : k);
  if (isPlan(x)) {
    const { floors, designs: _, space: _s, ...rest } = x;
    return { ...rest, id: own(x.id, nowPlan), ...(id !== 'home' && { space: id }), plan: floors[id] ?? {} };
  }
  const { of, ...rest } = floorOf(x, id);
  return { ...rest, id: own(x.id, currentId), ...(of && { of: own(of, nowPlan) }) };
}
