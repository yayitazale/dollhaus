import { DATA } from './data';
import { t } from './i18n';
import { icon } from './icons';

interface Answer { docs: string; update?: { version: string; notes: string; docs: string } }
const NONE: Answer = { docs: '' };
/** Once per page: the menu is made again when going from one floor to another */
let answer: Promise<Answer> | undefined;
let told = false;

const link = (href: string, ...inside: (Node | string)[]) => {
  const a = Object.assign(document.createElement('a'), { href, target: '_blank', rel: 'noreferrer' });
  a.append(...inside);
  return a;
};
const named = (a: HTMLAnchorElement, name: string) => {
  a.title = name;
  a.setAttribute('aria-label', name);
  return a;
};

/** At the foot of the menu of the houses, the version and its links; and over them, if there is a newer one, the notice, which the server only gives to administrators. As in `server/account.html`. */
export function setUpAbout() {
  const about = DATA.session?.about;
  if (!about) return;
  const docs = named(link(about.docs, icon('book')), t('Documentation'));
  const foot = document.getElementById('about')!;
  foot.replaceChildren(named(link(about.notes, `v${about.version}`), t('What is new in version {0}', about.version)), docs, named(link(about.source, icon('code')), t('Source code')));
  foot.hidden = false;
  answer ??= fetch('../../api/update').then((r): Promise<Answer> | Answer => (r.ok ? r.json() : NONE)).catch(() => NONE);
  void answer.then(({ docs: theirs, update }) => {
    if (theirs) docs.href = theirs;
    if (!update) return;
    const text = t('New version: {0}', `v${update.version}`);
    const notice = document.getElementById('new-version')!;
    notice.replaceChildren(Object.assign(document.createElement('strong'), { textContent: text }), link(update.notes, t("What's new")), link(update.docs, t('Documentation')));
    notice.hidden = false;
    // The menu is closed: its button has a mark
    const button = document.getElementById('open-plans')!;
    button.classList.add('marked');
    button.title = `${t('Plans of the home')} · ${text}`;
  });
}

/** The first time that someone comes in after an update, what is new. Closing it, in any way, is having seen it. As in `server/account.html`. */
export function tellNews() {
  const news = DATA.session?.news;
  if (!news || told) return;
  told = true;
  const d = document.getElementById('news') as HTMLDialogElement;
  document.getElementById('news-title')!.textContent = t('What is new in version {0}', news.version);
  document.getElementById('news-what')!.replaceChildren(...news.changes.map((x) => Object.assign(document.createElement('li'), { textContent: t(x) })));
  document.getElementById('news-links')!.replaceChildren(link(news.entry, t('See it all')), link(news.before, t('Earlier versions')));
  d.addEventListener('close', () => void fetch('../../api/news', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version: news.version }), keepalive: true }).catch(() => {}), { once: true });
  d.addEventListener('click', (e) => e.target === d && d.close());
  d.showModal();
}
