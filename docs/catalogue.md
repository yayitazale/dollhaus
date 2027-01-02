# Your own catalogue

The furniture and pictures of **Add** come in **catalogues**. Dollhaus brings one, and yours are added to it: they never replace it, so you still get the new pieces of each version. Each catalogue is a folder, called a *pack* in the files. To share it, export it, put it in a repository or [send it to Dollhaus](#send-a-pack-to-dollhaus).

```
packs/my-pieces/
  pack.json                what it is called, whose it is and its license
  pieces/green-sofa.json   one file for each piece
  pictures/print.jpg       the images of its pictures, if it has any
```

A pack has only data, never code: using somebody else's runs nothing on your server.

## Manage the catalogues

**Administration → Catalogues** lists what the server has loaded: how many pieces each one has, how many times they are used, whose it is, its license, whether it is on, whether it comes with Dollhaus or from a link, and whether any of its files is wrong. Only administrators see it. They can be seen as a list, which is a table, or as a grid of cards. Each one has its switch, to turn it off or on whole. Tick several to do it at once, or to remove them.

Open one to see its **pieces**:

- as a **list** or as a **grid** with their pictures, grouped by kind or not, whichever you prefer: this device remembers it, and also which kinds you leave open;
- search them as in **Add**, and filter them by one or several kinds, by whether they are on, and by whether any design uses them;
- order them by name, by how much they are used or by size;
- tick them one by one, by kind or **all** of those found, to turn them off or on, export them as a `.zip` or remove them.

**See card** opens the card of a piece on the right, or from below on a phone: the piece, which you can turn by dragging it, its measurements, its supplier, and in which homes and designs it is used, and how many times. **Edit** changes its name, its kind, its description, its supplier, its price and the link of its page. The price goes with the piece when it is exported.

**About the catalogue** has what is done with all of it: turn it off, export it, change its details or remove it, and see where it comes from and, if it was a link, whether there is anything new in it.

### Turn off or remove

| | In **Add** | In the designs that already have it |
|---|---|---|
| **Off** | It is not offered, in any home | It stays, and can be changed as always |
| **Removed** | It is not there | They open without it, and it comes back if it is imported again. Before removing, it says which ones they are |

The catalogue of Dollhaus, **Dollhaus Basics**, cannot be removed, but it can be turned off, whole or piece by piece. What is already in a home today is still offered in that home, whatever is off. What you change in the cards of the pieces of Dollhaus is kept apart, in `data/library/shelf.json` with what is off, so the pieces are still updated with each version. It is not exported, since everybody already has it.

The times used are counted in the saved designs, not in those that come in the files of a home.

To make a piece without writing files, an administrator chooses an item in a home and uses **Save in the catalogue**, on its card. It keeps the size and the colours it has at that moment.

## Import a catalogue

In **Administration → Catalogues**, click **Import**. There are two ways:

| | |
|---|---|
| **From a file** | The `.zip` of a pack: the one the web exports, or a folder like the one above, zipped by hand |
| **From a link** | A public repository of GitHub or GitLab, one of its folders, or a `.zip` anywhere else |

First it shows what is there, with its author, its license and how many pieces of yours it would replace. Nothing is written until you accept, and you can leave out the ones you do not want. A pack with a mistake is not imported, and it says why.

Importing a pack you already have replaces the pieces with the same name and adds the new ones. Those that are no longer in it stay: remove them by hand if you do not want them.

These links work:

| Link | What it takes |
|---|---|
| `https://github.com/ada/furniture` | Every pack of the repository, from its main branch |
| `https://github.com/ada/furniture/tree/main/packs/my-pieces` | Only what is in that folder, from that branch |
| `https://gitlab.com/ada/furniture`, `https://gitlab.com/ada/furniture/-/tree/main/packs` | The same, in GitLab |
| `https://example.com/my-pieces.zip` | That file |

- For a branch with a `/` in its name, use the main one or import the `.zip`.
- For a private repository, or one inside your home network, download its `.zip` and import it as a file. The server only goes to public addresses, over `https://`, and does not ask for passwords.
- The download can be up to 32 MB, with everything else in the repository.

## Publish a catalogue

1. Export it from **Administration → Catalogues** and unzip it. You get its folder.
2. Put that folder in a public repository. The usual place is `packs/<name>/`, and there can be several. The rest of the repository does not matter: a `README.md` with a picture helps.
3. Give people the link of the repository. They import it as above, and **See if there is anything new** brings what you change later.

```
furniture/                 the repository
  README.md
  packs/
    my-pieces/
      pack.json
      pieces/…
      pictures/…
    garden/
      pack.json
      pieces/…
```

A repository can also be a single pack, with `pack.json` at the top. It is then called as the repository when it is imported from its link, and as the file when it is imported from a `.zip`: with a folder of its own it is always the same one.

**An exported design takes its pieces with it.** Another server draws them even without the catalogue, and they stay in the design when it is saved there. They are not offered in **Add** until the catalogue is imported.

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
- `source` is the link it was imported from. The server writes it.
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
- `type` says what it is and what draws it, and has to be one of the [kinds of furniture](house-format.md#kinds-of-furniture). For something that looks like none of them, give it [a shape of its own](#a-shape-of-its-own).
- `size` is `[width, depth, height]` in metres, each of less than 5.
- `category` is where it is in **Add**. Use one that is already there, in English, for it to be translated; a new one makes a new category.
- `againstWall` puts its back against a wall when it is added. `y` is its height, if it hangs.
- `description`, `maker` (its supplier: who makes or sells it) and `web` (the link of its page) are optional, and so is `price`, a number, with its `currency`, as `"EUR"`. They are seen in its card.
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

It has no `category`. `image` is a `.jpg` in the folder `pictures` of the pack, of up to 500 kB, and `credit` says whose it is and its license. Images go inside the page, so make them small: 800 pixels on the long side are enough. It fills its frame without being stretched, and what is left over is cut on both sides. `frameWidth` (0 without a frame), `mountWidth` and `mount`, its colour, go around it.

### A shape of its own

A piece can describe what it looks like, part by part, in its `shape`. It is only data, like the rest of the pack: nothing in it is ever run. You can write it by hand, or ask an AI for it with a description, its measurements and this page.

```json
{
  "name": "Hall cabinet",
  "category": "Storage",
  "type": "sideboard",
  "size": [1.2, 0.42, 0.85],
  "color": "#2f5d50",
  "legs": "#b9bcbe",
  "takes": "item",
  "againstWall": true,
  "resize": [[0.9, 1.8], [0.3, 0.6], [0.7, 1.1]],
  "shape": [
    { "form": "tube", "points": [[0.04, 0, 0.05], [0.04, 0.188, 0.05], [0.04, 0.188, "d - 0.06"], [0.04, 0, "d - 0.06"]], "radius": 0.012, "paint": "legs", "surface": "metal", "repeat": 2, "step": ["w - 0.08", 0, 0] },
    { "form": "cabinet", "x": [0, "w/2"], "y": [0.2, "h - 0.025"], "z": [0, "d - 0.04"], "shelves": 1, "holds": "crockery" },
    { "form": "cabinet", "x": ["w/2", "w"], "y": [0.2, "h - 0.025"], "z": [0, "d - 0.04"] },
    { "form": "box", "x": [0, "w"], "y": ["h - 0.025", "h"], "z": [0, "d"], "paint": "oak", "round": 0.006 },
    { "form": "door", "opens": "left", "x": [0.003, "w/2 - 0.002"], "y": [0.203, "h - 0.028"], "z": ["d - 0.04", "d - 0.022"],
      "parts": [{ "form": "cylinder", "axis": "z", "x": ["w/2 - 0.06", "w/2 - 0.035"], "y": ["h - 0.16", "h - 0.135"], "z": ["d - 0.022", "d"], "paint": "chrome" }] },
    { "form": "door", "opens": "out", "holds": "clothes", "x": ["w/2 + 0.002", "w - 0.003"], "y": [0.203, "h/2 + 0.085"], "z": ["d - 0.04", "d - 0.022"],
      "parts": [{ "form": "box", "x": ["0.75*w - 0.08", "0.75*w + 0.08"], "y": ["h/2 + 0.03", "h/2 + 0.045"], "z": ["d - 0.022", "d"], "paint": "chrome" }] },
    { "form": "door", "opens": "out", "x": ["w/2 + 0.002", "w - 0.003"], "y": ["h/2 + 0.09", "h - 0.028"], "z": ["d - 0.04", "d - 0.022"],
      "parts": [{ "form": "box", "x": ["0.75*w - 0.08", "0.75*w + 0.08"], "y": ["h - 0.09", "h - 0.075"], "z": ["d - 0.022", "d"], "paint": "chrome" }] },
    { "form": "box", "led": "under", "x": [0.05, "w - 0.05"], "y": [0.19, 0.2], "z": ["d - 0.14", "d - 0.12"] }
  ]
}
```

**Where things go.** Each part fills a box: `x` from left to right seen from the front, `y` from the floor up and `z` from the back to the front, each one as `[start, end]` in metres. A measurement is a number or a text that adds and subtracts from the size of the piece: `"w - 0.02"`, `"h/2"`, `"0.75*w + 0.08"`, where `w`, `d` and `h` are its width, depth and height. There are no brackets. All the parts have to stay inside `size` and, together, fill it.

| `form` | What it is | Its own fields |
|---|---|---|
| `box` | A block or a board | `round`: radius of its corners |
| `cylinder` | Fills its box, oval if it is not square across | `axis`: `"y"` (upright, without it), `"x"` or `"z"`. `taper`: `[start, end]`, how wide each end is, from 0 to 1: a cone is `[1, 0]` |
| `ball` | Fills its box, as an egg if it is not a cube | |
| `panel` | A flat outline with a thickness: gables, arches, odd tops | `face`: `"front"`, `"top"` or `"side"`, where the outline is seen from. `outline`: points `[across, up]`, from 0 to 1 of its box. Seen from the top, up is towards the front; from the side, across is towards the front |
| `tube` | A bent rod, for legs and frames. It has no `x`, `y`, `z` | `points`: `[x, y, z]` of its axis. `radius`, and `bend`, the radius of its corners. It is `radius` thick around those points and ends flat: a leg can start at `y` 0, and a stretch along an edge stays a radius inside |
| `cabinet` | A hollow body open at the front | `shelves`: how many. `thick`: of its boards. `holds`: `"crockery"`, `"boxes"` or `"nothing"` |
| `door` | A front that opens: a board filling its box | `opens`: `"left"` or `"right"` (hinged on that side), `"up"`, `"down"`, `"out"` (a drawer), `"slide-left"` or `"slide-right"`. `parts`: what moves with it, such as its handle. `holds`, of a drawer: `"crockery"`, `"clothes"`, `"bathroom"` or `"nothing"` |

What is behind a door has to be hollow: use a `cabinet`, or boards, never a solid box. A sliding door needs piece left on the side it goes to, and two that cross go one in front of the other.

Any part also takes:

- `paint`: without it, the `color` of the piece. It can be another colour of the piece (`legs`, `top`, `cover`, `frame`, `mount`, `ceiling`, `blades`, which it then has to have), a fixed colour such as `"#5d7052"`, or `steel`, `chrome`, `black`, `white`, `glass`, `mirror`, `wood`, `oak`, `light-oak`, `fabric`, `porcelain` or `wicker`. The colours of the piece are the ones that can be changed in the web.
- `surface`: `"satin"` (without it), `"matt"`, `"gloss"` or `"metal"`.
- `repeat` and `step`: that many copies, each one `step` (`[x, y, z]`) from the one before.
- `light: true`: it glows and lights the room, as a lamp. `down: true` if it only shines downwards.
- `led: "under"` or `"inside"`: a strip of light that is only there when somebody adds it, with the button on the card of the piece. One inside goes on with the doors.

And the piece:

- `type`: the kind it behaves like, for where it goes and how it is found: a `sofa`, a `table-lamp` (as much light as one), a `kitchen-wall`… For what is none of them, `"custom"`.
- `moves`: `"wall"` if it hangs on a wall (with its `y`), `"ceiling"` if it hangs from it, `"on"` if it stands on furniture. Of a `custom` one, or when its type says otherwise.
- `resize`: between which measurements it can be changed, as `[width, depth, height]`, each `[least, most]` or `null`. Without it, it only has one size. Write positions with `w`, `d` and `h` so that they follow.
- `takes`: `"item"` (woods, stones and lacquers) or `"upholstery"` (fabrics and leathers), the materials that can be chosen for what is painted with `color`; `"none"`, none. Without it, what its type takes.

If it looks different in a mirror, it can also be chosen for the other side. `npm run check -- <pack>` says which part is wrong and why, also at the ends of `resize`, and `npm run views -- --pieces <pack>/<id>` takes its picture. A shape has up to 200 parts.

## Check it

```sh
npm run check -- my-pieces
npm run views -- --pieces my-pieces/green-sofa
```

The first one says what is wrong and in which file. The second one takes its picture and compares the drawn size with the one it says.

On a server, a piece with something wrong is left out, and **Administration → Catalogues** and the logs say why. The rest of the catalogue and the homes still open.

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
