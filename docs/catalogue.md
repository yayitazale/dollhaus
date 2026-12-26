# Your own catalogue

The furniture and pictures of **Add** come in **packs**. Dollhaus brings one, and yours are added to it: they never replace it, so you still get the new pieces of each version. A pack is a folder. To share it, send the folder, put it in a repository or [send it to Dollhaus](#send-a-pack-to-dollhaus).

```
packs/my-pieces/
  pack.json                what it is called, whose it is and its license
  pieces/green-sofa.json   one file for each piece
  pictures/print.jpg       the images of its pictures, if it has any
```

A pack has only data, never code: using somebody else's runs nothing on your server.

## From the web

An administrator can do all this without touching files, in **Redesign**:

- **Save in the catalogue**, on the card of an item, makes a piece with the size and the colours it has now. Say what to call it and in which pack, or make a new one. Saving it again with the same name, in the same pack, replaces it.
- **Add → Packs: import and export** has the packs there are. Open one and **Export** saves it as a `.zip`; untick what you do not want to take only some pieces.
- **Import a pack** puts in the `.zip` someone gave you. Before writing anything it says whose it is, its license and how many pieces of yours it would replace.

The `.zip` is the folder of the pack, just as described below: unzip it in a repository to publish it, or zip a folder of yours to import it. Whoever can redesign but is not an administrator can export, and not save or import.

**An exported design takes its pieces with it.** Another server draws them even without the pack, and they stay in the design when it is saved there. They are not offered in **Add** until the pack is imported.

## Where it goes

| | |
|---|---|
| On your server | `data/library/packs/<name>/` |
| On your computer, in a copy of the repository | `my-library/packs/<name>/`, which is left out of git and of the image |

Reload the page to see it. **Every home of the server sees every pack**, also in its view-only links: do not put in a pack what only some people may know.

## pack.json

```json
{
  "name": "My pieces",
  "author": "Ada",
  "license": "CC0-1.0",
  "version": "1.0"
}
```

- `name`, `author` and `license` are required: without them nobody else could use it. `license` is its [short name](https://spdx.org/licenses/), such as `CC0-1.0` (do what you like with it) or `CC-BY-4.0` (say whose it is).
- `version` is a note for people. The web does not read it.
- `order` is a list with the names of the pieces, in the order you want them in the catalogue. Those it does not name go after, by the name of their file. You can leave it out.

The name of the folder tells your pack from others. It has up to 40 lowercase letters, numbers and hyphens.

## A piece

```json
{
  "name": "Green sofa",
  "category": "Sofas",
  "type": "sofa",
  "design": "nordic",
  "seats": 3,
  "size": [2.1, 0.88, 0.8],
  "color": "#5d7052",
  "againstWall": true
}
```

- **The name of the file is its id**, with the same rules as that of the pack. Designs save it as `my-pieces/green-sofa`, so two people can use the same one. Once there are designs with it, do not change it, nor the name of the folder.
- `type` says what draws it, and has to be one of the [kinds of furniture](house-format.md#kinds-of-furniture). Another shape needs [code](https://github.com/yayitazale/dollhaus/blob/main/CONTRIBUTING.md).
- `size` is `[width, depth, height]` in metres, each of less than 5.
- `category` is where it is in **Add**. Use one that is already there, in English, for it to be translated; a new one makes a new category.
- `againstWall` puts its back against a wall when it is added. `y` is its height, if it hangs.
- The rest depends on the type. The quickest way is to copy a piece of the same type from [`library/packs/dollhaus/pieces`](https://github.com/yayitazale/dollhaus/tree/main/library/packs/dollhaus/pieces).

### A picture

```json
{
  "name": "Boats",
  "type": "picture",
  "size": [0.5, 0.03, 0.7],
  "frame": "#1b1b1b",
  "image": "boats.jpg",
  "credit": "Ada, 2026 (CC0)"
}
```

It has no `category`. `image` is a `.jpg` in the folder `pictures` of the pack, of up to 500 kB, and `credit` says whose it is and its license. Images go inside the page, so make them small: 800 pixels on the long side are enough.

## Check it

```sh
npm run check -- my-pieces
npm run views -- --pieces my-pieces/green-sofa
```

The first one says what is wrong and in which file. The second one takes its picture and compares the drawn size with the one it says.

On a server, a piece with something wrong is left out, and the logs say why. The rest of the catalogue and the homes still open.

## If a piece goes away

A design that uses a piece that is no longer in the catalogue opens without it, and says which one is missing. The piece is kept in the design with its place and its colours, and comes back when its pack does. To forget it, use **Remove them from the design**, in **Add**.

The same happens with a design exported before designs took their pieces with them: put its pack in your server first.

## Change a piece of the main pack

Put a file with the same name in `packs/dollhaus/pieces/` of your library. Only that one is replaced.

If you had your own `catalog.json` in `data/library`, it still works: its pieces keep their ids and go on top of those of Dollhaus. The difference is that it no longer hides the rest, so the pieces you had taken out of it are seen again.

## Send a pack to Dollhaus

Put it in `library/packs/<name>/` and open a pull request:

- Everything in it is yours, or its license lets anyone share it: `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0` or `AGPL-3.0-only`. List the images in the [credits](credits.md).
- Names are in English, with their translation in each file of `locales/`.
- `npm run check` and `npm test` have to pass.

To add a loose piece to the main pack, put its file in `library/packs/dollhaus/pieces/` and its name in the `order` of its `pack.json`, beside those like it.
