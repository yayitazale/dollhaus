// The floors of the home and the garages, at the top: each with its button and, when there are many, one button with the list of them all and two
// arrows to go up and down.
import { icon } from './icons';
import { t } from './i18n';
import { ALL, FLOORS, type SpaceId } from './spaces';

/** From how many floors and garages there is one button for all of them */
export const MANY = 4;

const button = (label: string, ...content: (Node | string)[]) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', title: label });
  b.setAttribute('aria-label', label);
  b.append(...content);
  return b;
};
const span = (textContent: string) => Object.assign(document.createElement('span'), { textContent });

/** Fills the top with the floors, for the one on show. `go` goes to one of them. */
export function setUpFloorChooser(box: HTMLElement, list: HTMLElement, here: SpaceId, go: (id: SpaceId) => void) {
  const level = FLOORS.findIndex((e) => e.id === here);
  const ground = FLOORS.findIndex((e) => e.id === 'home');
  const several = FLOORS.length > 1;
  const number = (i: number) => Object.assign(document.createElement('b'), { textContent: String(i - ground) });
  // The floors, from the lowest to the highest, all of them together, and the garages on their own. It only makes sense if there are two or more.
  const whole = several ? [{ id: 'whole', name: t('Whole house'), sign: () => icon('layers') as Node }] : [];
  const floors = FLOORS.map((e, i) => ({ id: e.id, name: e.name, sign: () => (several ? number(i) : icon('house')) as Node }));
  const apart = ALL.filter((e) => !FLOORS.includes(e)).map((e) => ({ id: e.id, name: e.name, sign: () => icon('car') as Node }));
  const many = ALL.length >= MANY;
  const choice = ({ id, name, sign }: (typeof floors)[number]) => {
    const b = button(name, sign(), span(name));
    b.dataset.space = id;
    b.addEventListener('click', () => go(id));
    return b;
  };

  let now: HTMLElement | null = null;
  const steps: HTMLButtonElement[] = [];
  let shown: SpaceId = here;
  /** The floor an arrow goes to. The whole house is over them all. */
  const next = (by: number) => (shown === 'whole' ? (by < 0 ? FLOORS.at(-1) : undefined) : level < 0 ? undefined : FLOORS[level + by]);
  if (many) {
    // As a house is seen: the highest floor first
    list.replaceChildren(...[...whole, ...[...floors].reverse(), ...apart].map((c) => {
      const li = document.createElement('li');
      const b = choice(c);
      b.className = 'choose';
      li.append(b);
      return li;
    }));
    list.onkeydown = (e) => {
      const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (!by) return;
      e.preventDefault();
      e.stopPropagation();
      const all = [...list.querySelectorAll('button')];
      all[(all.indexOf(e.target as HTMLButtonElement) + by + all.length) % all.length].focus();
    };
    now = button(t('Choose the floor'));
    now.id = 'floor-here';
    now.dataset.opens = 'p-floors';
    now.setAttribute('aria-expanded', 'false');
    if (several) for (const [by, sign, label] of [[1, 'above', t('Floor above')], [-1, 'below', t('Floor below')]] as const) {
      const b = button(label, icon(sign));
      b.dataset.step = String(by);
      b.addEventListener('click', () => {
        const to = next(by);
        if (to) go(to.id);
      });
      steps.push(b);
    }
    box.replaceChildren(now, ...steps);
  } else {
    list.replaceChildren();
    box.replaceChildren(...[...whole, ...floors, ...apart].map(choice));
  }
  box.hidden = ALL.length < 2;
  box.classList.toggle('many', many);
  const choices = [...(many ? list : box).querySelectorAll<HTMLButtonElement>('button[data-space]')];

  return {
    /** Says which one is on show: a floor, or `whole` for all of them */
    mark(id: SpaceId) {
      shown = id;
      for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.space === id));
      if (!now) return;
      const c = [...whole, ...floors, ...apart].find((q) => q.id === id)!;
      now.replaceChildren(c.sign(), span(c.name), icon('below'));
      now.title = c.name;
      now.setAttribute('aria-label', t('Floor: {0}. Choose another', c.name));
      for (const b of steps) b.disabled = !next(Number(b.dataset.step));
    },
    /** Where the keyboard is among these, to leave it there on the next floor */
    focused(): string | null {
      const e = document.activeElement as HTMLElement | null;
      if (!e || !(box.contains(e) || list.contains(e))) return null;
      return many ? (e.dataset.step ?? 'here') : 'choice';
    },
    focus(what: string) {
      if (!many) return choices.find((b) => b.dataset.space === here)?.focus();
      const step = steps.find((b) => b.dataset.step === what && !b.disabled);
      (step ?? now)?.focus();
    },
  };
}
