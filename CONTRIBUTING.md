# Contributing

```sh
npm install
npm run dev       # the sample house; HOUSE=<name or path> for another
npm test          # everything, with the sample house
npm run check     # every home in houses/ and my-houses/, and every pack of library/ and my-library/
npm run build     # types, and dist/index.html: a single file with everything inside
```

The documentation is in `docs/`, and is also [a website](docs/releases.md#this-website).

`npm run views` takes pictures to review a home, `npm run figures` takes again those of the documentation (both need Playwright) and `npm run evaluate` measures layouts. They explain their options at the top of their file in `scripts/`.

If what you change is seen in a picture of the documentation, or makes one of its pages wrong, put it right in the same pull request. It is all reviewed again [before each release](docs/releases.md#before-each-release).

To try the server: `npm start`, and the code to create the first user is shown in the terminal.

## Rules

- Code, data and documentation in English. Texts people read in the web go inside `t('…')` and in every file of `locales/`: see [Languages](docs/languages.md).
- **The engine knows no home.** No measurements, ids or names of a particular home in `src/`. Data come from the page, through `src/data.ts`; do not import JSON from `houses/` or `library/`.
- **No real homes, plans or photos** in the repository, in issues or in pull requests. A historical design whose author's rights have ended may be drawn again, with its sources in [credits](docs/credits.md), but its original plans and photos stay out too. Reproduce problems with the sample house.
- What is drawn is made by code. Do not add models or pictures of others without a license that allows it, and write it in [Credits](docs/credits.md).
- Do not change or delete an `id` of the library, or the name of a field: homes and saved designs that already exist use them. If there is no other way, it is a `feat!`.
- The server has no dependencies, and shows each person only their homes. `tests/server.test.mjs` checks it.
- Before calling a visual change good, look at it as a dollhouse, as a plan and from inside.
- Titles of commits and pull requests follow [Conventional Commits](docs/releases.md#titles-of-commits-and-pull-requests).
- Small pull requests, one thing each.

By sending a change you agree to publish it under the [AGPL-3.0](LICENSE).

## Issues

What is left for later is written down as an issue. Every issue has a **type** and at least one label of **area**. If none fits, create the area and add it to this table.

| Type | For | Label |
|---|---|---|
| `Bug` | Something that does not work as it should | `bug` |
| `Feature` | Something new in the web or the container | `enhancement` |
| `Task` | Work that is not noticed when using the web | `documentation`, if it is that |

| Area | For |
|---|---|
| `area: home` | Walls, openings, floors, stairs, roofs and garages |
| `area: furniture` | Furniture, fixtures and the catalogue |
| `area: designs` | Redesigning, layouts, finishes and comparing |
| `area: administration` | Users, permissions, homes and catalogues in the administration |
| `area: deployment` | Repository, releases, Docker and the documentation website |

The templates put the type and its label; the area is added by whoever looks after the repository.

## How it is organised

**Data**: `houses/` (the examples), `tests/houses/` (small ones that try one thing each), `library/`, `locales/`. What each file has: [the files of a home](docs/house-format.md) and [the packs of the catalogue](docs/catalogue.md).

**Server** (`server/`)

| File | |
|---|---|
| `server.mjs` | Serves the web and each home to whoever may see it, and keeps their designs |
| `access.mjs` | Users, groups, invitations, permissions, sessions and view-only links |
| `account.html` | Log in, choose a home and administration |
| `lists.mjs`, `lists.css` | The list all the sections of the administration use, and that of what a design costs: search box, filters, order, groups, selecting several and the card. `account.html` says what each one has of its own |
| `choices.mjs` | The appearance and the language: the same two controls in the homes and in `account.html` |
| `house.mjs` | Reads and checks the files of a home and the library, and puts them in the page. The server, Vite and the tests use it |
| `packs.mjs` | Reads and checks the packs of the catalogue, adds them up, and writes, imports and exports them |
| `deleted.mjs` | The homes deleted in the administration, until they are restored or their time is over |
| `remote.mjs` | Downloads the packs of a link, only from public addresses |
| `zip.mjs` | Reads and writes the `.zip` of a pack |
| `pieces.mjs` | What a pack and its pieces have to be like, for the server and the web |
| `shape.mjs` | The shape a piece describes by itself: what its parts can say and what is wrong in them |
| `curves.mjs` | Works out the curved walls of a home, and the outlines that follow them, when its files are read |
| `i18n.mjs` | Languages, for the web and for `account.html`. The name of the program is here |
| `updates.mjs` | Which version this is, where its documentation is, what is new in it and whether there is a newer one |
| `news.json` | What each person is told after an update: see [The news](docs/releases.md#the-news) |
| `outside.mjs` | Puts right a measure of the outside, in the home and in all that is saved of it. The web uses it too, to say before what will change |
| `floors.mjs` | What is saved, as designs and plans of the whole house, also what was saved floor by floor. The web uses it too |
| `storeys.mjs` | Floors added to a home, removed and renamed, and the stairs put between them. The web uses it too |
| `bare.mjs` | The finishes of an empty home, in the colour of cement |
| `password.mjs` | A new password, from outside |

**Web** (`src/`)

| | |
|---|---|
| The home in 3D | `house.ts` (walls, floors, ceilings), `storey.ts` (the other floors, seen from one), `windows.ts`, `window-types.ts` (those offered in the web), `doors.ts` (how each door opens and what it needs), `fixtures.ts`, `materials.ts`, `paint.ts`, `merge.ts` |
| Furniture | `furniture.ts`, `fitted-furniture.ts`, `fitted-wardrobes.ts`, `kitchen-units.ts`, `bathroom.ts`, `sanitary.ts` (toilets, bidets and baths), `showers.ts`, `workshop.ts`, `vehicles.ts`, `microcars.ts`, `bodywork.ts`, `models.ts` (specific products), `leaves.ts` (fronts that open), `shaped.ts` (pieces that describe their own shape), `inside.ts` (what is behind them) |
| Light | `sun.ts` (its real position), `lights.ts`, `shading.ts`, `realism.ts` |
| Rules | `geometry.ts` (without Three.js), `curves.ts` (curved walls), `walls.ts` (the walls of a plan, and the rooms that come out of them), `draw.ts` (the walls that are drawn on the plan), `to-place.ts` (what no longer fits after building work), `outside.ts` (putting right a measure of the outside), `stairs.ts`, `storeys.ts` (the plan of a new floor, where stairs fit and what is lost with a floor), `fitting.ts` (what fits), `built-in.ts` (what is made to measure for a gap), `wet-room.ts` and `wet-shapes.ts` (screens on their trays), `room-to-open.ts` (how far a front opens), `move.ts`, `wall.ts`, `extendable.ts`, `walk.ts`, `route.ts`, `camera.ts` |
| Designs | `variant.ts` (applies and cleans a design), `works.ts` (plans, and what of a design is building work), `whole.ts` (a design with its part of each floor), `proposals.ts`, `bring-room.ts` (copies rooms from one layout to another), `fixture-changes.ts`, `material-catalog.ts`, `surfaces.ts` (single walls, skirting boards, and what doors and windows are made of), `search.ts` (the search of the catalogue), `finish.ts`, `project-uv.ts`, `existing.ts`, `packs.ts` (saving pieces in a pack), `own-images.ts` (the images people put in their pictures) |
| Checks | `check.ts` (`npm run check`), `evaluate.ts` (`npm run evaluate`) |
| Screen | `start.ts` (what the page is for), `main.ts`, `studio.ts` (the pictures of the pieces, for the administration), `viewer.ts`, `editor.ts`, `handles.ts`, `wall-tools.ts` (drawing and changing walls), `floor-tools.ts` (adding and removing floors), `floor-chooser.ts` (the floors at the top), `gallery.ts`, `shopping.ts` and `shopping-list.ts` (what is in a design and what it costs), `xlsx.ts` (its Excel file), `previews.ts` (the pictures of the layouts, for their cards), `library.ts` (the window to save a piece), `plan.ts`, `dimensions.ts`, `simple-plan.ts` (the home from above with its sizes), `drawings.ts`, `thumbnails.ts`, `about.ts` (the version, at the foot of the menu of the houses, and what is new after an update), `icons.ts`, `notices.ts` |
| Data and files | `data.ts`, `spaces.ts`, `types.ts`, `i18n.ts`, `storage.ts`, `downloads.ts`, `model-export.ts`, `zip.ts`, `person.ts` |

## A new kind of furniture

It is a function in `FURNITURE` (`furniture.ts`, `fitted-furniture.ts`, `workshop.ts` or `vehicles.ts`), and what is built in goes in `CATALOG` (`fixtures.ts`). Both are drawn in local coordinates, with the back at z = 0 and the front towards +z, and have to fill the `size` they are given.

If it hangs on a wall or from the ceiling, add it in `fitting.ts`, where `driving` says how each type moves. Add it to `library/packs/dollhaus`, with its file in `pieces/` and its name in the `order` of `pack.json`, and to the table in [the files of a home](docs/house-format.md#kinds-of-furniture): a test checks that none is missing. If people call it by other names, add them to `search` in the files of `locales/`, and to `src/search.ts` for English. Compare the drawn size with the declared one with `npm run views -- --pieces <id>`.
