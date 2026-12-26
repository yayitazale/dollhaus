import { cardFaults } from '../server/pieces.mjs';
import { DATA, VIEW_ONLY, type Pack } from './data';
import { deliver } from './downloads';
import { builderOf } from './furniture';
import { t } from './i18n';
import { asPiece, filesOf, idFrom, type Parcel, parcelOf, piecesIn, readParcel, send } from './packs';
import { thumbnailOf } from './thumbnails';
import type { CatalogPiece, Furniture } from './types';
import { addToCatalog, FURNITURE_CATALOG, originalOf, PICTURE_CATALOG } from './variant';
import { zip } from './zip';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const dialog = (id: string) => $<HTMLDialogElement>(id);
const text = (type: string, x: string) => Object.assign(document.createElement(type), { textContent: x });

/** Every home sees every pack, so only administrators write in them. In a page without a server there is nowhere to. */
export const MAY_KEEP = !VIEW_ONLY && !!DATA.session?.me?.admin;
/** The packs there are now, besides that of the program */
const PACKS: Pack[] = [...(DATA.catalog.packs ?? [])];
const LICENSES: [string, string][] = [
  ['CC0-1.0', t('Free for everything (CC0)')], ['CC-BY-4.0', t('Saying whose it is (CC BY)')], ['CC-BY-SA-4.0', t('Saying whose it is, and what comes from it the same way (CC BY-SA)')],
];
const inPack = (id: string) => [...FURNITURE_CATALOG, ...PICTURE_CATALOG].filter((p) => p.id.startsWith(`${id}/`));

/** The windows of the packs. `onChange` hears when there are new pieces, and `say` gives a short message. */
export function setUpLibrary({ onChange, say }: { onChange(): void; say(x: string): void }) {
  /** Writes in the server and, once done, in the catalogue on show */
  async function write(id: string, parcel: Parcel) {
    await send(id, parcel);
    if (parcel.card) {
      const { name, author, license, version } = parcel.card;
      const at = PACKS.findIndex((p) => p.id === id);
      PACKS.splice(at < 0 ? PACKS.length : at, 1, { id, name, author, license, version });
    }
    addToCatalog(piecesIn(id, parcel));
    onChange();
  }

  // --- What there is, and taking it out ---
  function paint() {
    $('packs-warn').textContent = '';
    $('packs-none').hidden = PACKS.length > 0;
    $('packs-none').textContent = MAY_KEEP ? t('There are none yet. Choose an item in the house and use “Save in the catalogue”.') : t('There are none yet.');
    $('import-pack').hidden = !MAY_KEEP;
    $('packs-list').replaceChildren(...PACKS.map((pack) => {
      const pieces = inPack(pack.id);
      const box = document.createElement('details');
      const title = text('summary', pack.name);
      title.append(text('small', t('{0} · {1} · pieces: {2}', pack.author, pack.license, pieces.length)));
      const out = Object.assign(text('button', ''), { type: 'button' }) as HTMLButtonElement;
      const marks = pieces.map((p) => {
        const mark = Object.assign(document.createElement('input'), { type: 'checkbox', checked: true });
        const photo = document.createElement('span');
        photo.className = 'photo';
        photo.append(thumbnailOf({ ...p, room: '', center: [0, 0], turn: 0 } as unknown as Furniture));
        const row = document.createElement('label');
        row.append(mark, photo, text('span', p.name));
        return { p, mark, row };
      });
      const chosen = () => marks.filter((x) => x.mark.checked).map((x) => originalOf(x.p.id)!);
      const count = () => {
        out.disabled = !chosen().length;
        out.textContent = t('Export: {0}', chosen().length);
      };
      const list = document.createElement('div');
      list.className = 'marks';
      list.append(...marks.map((x) => x.row));
      list.addEventListener('change', count);
      out.addEventListener('click', async () => {
        const some = chosen();
        const name = some.length === 1 ? `${pack.id}-${some[0].id.split('/')[1]}` : pack.id;
        if (await deliver(`${name}.zip`, await zip(filesOf(pack, parcelOf(some))))) $('packs-warn').textContent = t('Exported: {0}', `${name}.zip`);
      });
      count();
      const foot = document.createElement('div');
      foot.className = 'buttons';
      foot.append(out);
      box.append(title, list, foot);
      return box;
    }));
  }
  $('open-packs').hidden = VIEW_ONLY || !(MAY_KEEP || PACKS.length);
  $('open-packs').addEventListener('click', () => {
    paint();
    dialog('packs').showModal();
  });

  // --- Putting in one from someone ---
  let brought: Awaited<ReturnType<typeof readParcel>> | null = null;
  $('import-pack').addEventListener('click', () => $('pack-file').click());
  $('pack-file').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    $('packs-warn').textContent = '';
    try {
      brought = await readParcel(f);
    } catch (err) {
      $('packs-warn').textContent = t('That file is not a pack that can be read: {0}', (err as Error).message);
      return;
    }
    const { id, parcel: { card, pieces } } = brought;
    const before = PACKS.find((p) => p.id === id);
    const there = new Set(inPack(id).map((p) => p.id));
    const again = Object.keys(pieces).filter((k) => there.has(`${id}/${k}`)).length;
    const strange = Object.values(pieces).filter((p) => !builderOf(p as unknown as Furniture)).length;
    $('bring-what').textContent = t('“{0}”, by {1}, with license {2}. Pieces: {3}.', card.name, card.author, card.license, Object.keys(pieces).length);
    $('bring-same').textContent = [
      before && (before.author === card.author ? t('You already have this pack. Pieces that will be replaced: {0}.', again) : t('You already have another pack in a folder with the same name, by {0}. They will be put together, and pieces of yours will be replaced: {1}.', before.author, again)),
      strange && t('This version cannot draw some of them, which will not be seen: {0}.', strange),
    ].filter(Boolean).join(' ');
    $('bring-warn').textContent = '';
    dialog('bring-pack').showModal();
  });
  const yes = $<HTMLButtonElement>('bring-yes');
  yes.addEventListener('click', async () => {
    if (!brought) return;
    yes.disabled = true;
    try {
      await write(brought.id, brought.parcel);
      dialog('bring-pack').close();
      paint();
      $('packs-warn').textContent = t('Imported: {0}. It is in Add.', brought.parcel.card.name);
    } catch (err) {
      console.error(err);
      $('bring-warn').textContent = t('It could not be imported: {0}', t((err as Error).message));
    } finally {
      yes.disabled = false;
    }
  });

  // --- An item of the house ---
  let kept: CatalogPiece | null = null;
  const which = $<HTMLSelectElement>('piece-pack');
  const [name, packName, author, license] = ['piece-name', 'pack-name', 'pack-author', 'pack-license'].map((id) => $<HTMLInputElement>(id));
  license.append(...LICENSES.map(([id, x]) => new Option(x, id)));
  const target = () => {
    const pack = PACKS.find((p) => p.id === which.value);
    const id = pack?.id ?? idFrom(packName.value);
    return { pack, id, key: idFrom(name.value) };
  };
  const look = () => {
    const { pack, id, key } = target();
    $('new-pack').hidden = !!pack;
    packName.required = author.required = !pack;
    const same = pack && inPack(pack.id).find((p) => p.id === `${id}/${key}`);
    $('piece-warn').textContent = same ? t('“{0}” is already in this pack: it will be replaced.', same.name) : '';
  };
  for (const e of [name, which, packName]) e.addEventListener('input', look);
  const form = dialog('keep-piece').querySelector('form')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!kept) return;
    const { pack, id, key } = target();
    const clash = !pack && (id === 'dollhaus' || PACKS.some((p) => p.id === id));
    if (clash) return void ($('piece-warn').textContent = t('There is already a pack with that name.'));
    const card = pack ? undefined : { name: packName.value.trim(), author: author.value.trim(), license: license.value };
    if (card && cardFaults(card).length) return look();
    const save = $<HTMLButtonElement>('piece-save');
    save.disabled = true;
    try {
      const owner = card ?? pack!;
      const called = name.value.trim();
      await write(id, parcelOf([asPiece(kept, `${id}/${key}`, called, `${owner.author} (${owner.license})`)], card));
      dialog('keep-piece').close();
      say(t('“{0}” is now in the catalogue, in the pack “{1}”.', called, owner.name));
    } catch (err) {
      console.error(err);
      $('piece-warn').textContent = t('It could not be saved: {0}', t((err as Error).message));
    } finally {
      save.disabled = false;
    }
  });
  return {
    /** Asks what to call it and where to put it */
    keep(p: CatalogPiece) {
      kept = p;
      name.value = p.name;
      which.replaceChildren(...PACKS.map((x) => new Option(x.name, x.id)), new Option(t('A new pack'), ''));
      which.selectedIndex = 0;
      packName.value = PACKS.length ? '' : t('My pieces');
      author.value ||= DATA.session?.me?.name ?? '';
      look();
      dialog('keep-piece').showModal();
      name.select();
    },
  };
}
