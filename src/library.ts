import { cardFaults, MAX_PICTURE } from '../server/pieces.mjs';
import { DATA, VIEW_ONLY, type Pack } from './data';
import { t } from './i18n';
import { inside } from './own-images';
import { asPiece, idFrom, type Parcel, parcelOf, piecesIn, send } from './packs';
import type { CatalogPiece } from './types';
import { addToCatalog, FURNITURE_CATALOG, PICTURE_CATALOG } from './variant';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const dialog = (id: string) => $<HTMLDialogElement>(id);

/** Every home sees every pack, so only administrators write in them. In a page without a server there is nowhere to. */
export const MAY_KEEP = !VIEW_ONLY && !!DATA.session?.me?.admin;
/** The packs there are now, besides that of the program */
const PACKS: Pack[] = [...(DATA.catalog.packs ?? [])];
const LICENSES: [string, string][] = [
  ['CC0-1.0', t('Free for everything (CC0)')], ['CC-BY-4.0', t('Saying whose it is (CC BY)')], ['CC-BY-SA-4.0', t('Saying whose it is, and what comes from it the same way (CC BY-SA)')],
];
const inPack = (id: string) => [...FURNITURE_CATALOG, ...PICTURE_CATALOG].filter((p) => p.id.startsWith(`${id}/`));

/** Saving an item of the house in the catalogue. The rest is in the administration. `onChange` hears when there are new pieces, and `say` gives a short message. */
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
    $('piece-warn').textContent = same ? t('“{0}” is already in this catalogue: it will be replaced.', same.name) : '';
  };
  for (const e of [name, which, packName]) e.addEventListener('input', look);
  const form = dialog('keep-piece').querySelector('form')!;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!kept) return;
    const { pack, id, key } = target();
    const clash = !pack && (id === 'dollhaus' || PACKS.some((p) => p.id === id));
    if (clash) return void ($('piece-warn').textContent = t('There is already a catalogue with that name.'));
    const card = pack ? undefined : { name: packName.value.trim(), author: author.value.trim(), license: license.value };
    if (card && cardFaults(card).length) return look();
    const save = $<HTMLButtonElement>('piece-save');
    save.disabled = true;
    try {
      const owner = card ?? pack!;
      const called = name.value.trim();
      const { image } = kept;
      // In a pack it is a file of its own, apart from those of the designs
      const piece = image ? { ...kept, image: await inside(image as string, MAX_PICTURE) } : kept;
      await write(id, parcelOf([asPiece(piece, `${id}/${key}`, called, `${owner.author} (${owner.license})`)], card));
      dialog('keep-piece').close();
      say(t('“{0}” is now in the catalogue “{1}”.', called, owner.name));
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
      which.replaceChildren(...PACKS.filter((x) => !x.off).map((x) => new Option(x.name, x.id)), new Option(t('A new catalogue'), ''));
      which.selectedIndex = 0;
      packName.value = which.options.length > 1 ? '' : t('My pieces');
      author.value ||= DATA.session?.me?.name ?? '';
      look();
      dialog('keep-piece').showModal();
      name.select();
    },
  };
}
