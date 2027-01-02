# From a plan and photos to a home

This guide is for an AI assistant with access to this repository. The person gives it a floor plan and photos, and it writes the files of their home. Whoever reads it can also follow it by hand.

The result is a folder in `my-houses/<name>/`. No code is touched. Keep [the files of a home](house-format.md) and `houses/sample` open: the first says what each field is, and the second is a whole example that works.

## Rules

- **The plan and photos stay in `my-houses/`.** It is left out of git. Do not copy them anywhere else, do not upload them, and do not use them as pictures or textures in the home. They are only for looking at.
- **No personal details in the files.** No names, addresses or number plates. Give coordinates with two decimals.
- **Do not make measurements up in silence.** Each one comes from the plan, from the person, or is an estimate. Write down which.
- **Ask little and well.** Go ahead with a reasonable estimate, write it down, and ask at the end about those that matter, all together.
- **Do not change the engine to make a home fit.** If the home has something it cannot do (a dormer, a slanted wall, a window in a curved one), say so and draw the closest thing.

## 1. Look at everything first

Look at the plan and at every photo. Make a list with:

- the rooms, and which openings connect them;
- the measurements written on the plan: lengths, floor areas, heights, thickness of the walls;
- in which photos each room is seen, and from where;
- which way is north.

If the plan has no measurements, you need at least one real one to know the scale: the length of a wall, or the width of a door (inner doors are usually 0.7 to 0.8 m wide and 2.03 to 2.1 m high). Ask for it.

If something is not in the plan, or the photos do not match it (a wall knocked down, a kitchen opened up), the photos win: they are what is there today. Say it.

## 2. Notes

Create `my-houses/<name>/measurements.md` with a table: what, value, where it comes from (`plan`, `person`, `photo`, `estimated`). It is what lets anyone correct a number months later.

## 3. The plan: `home.json`

Copy `houses/sample` as a start (`cp -r houses/sample my-houses/<name>`), delete what is not needed, such as the garage and the proposals, and take it out of `house.json` too. Take out `style` and `layout` as well until you get to them: meanwhile the home opens empty and in the colour of cement, and the person can already walk through it. Then:

1. **Fix the origin** in the outer corner at the top left. Write, for each wall that goes down the page, its two `x`; for each one that goes across, its two `z`. Work out everything in this list of coordinates, adding up walls and rooms from left to right and from top to bottom, before writing any JSON.
2. **Check that it adds up**: the rooms and walls in a row have to give the total. If they do not, find out why before going on. Rounding on a plan gives 1 or 2 cm; 20 cm is a mistake.
3. **Walls.** Without measurements: 0.25 to 0.35 m outside, 0.1 m inside, 0.2 m next to a neighbour.
   A round wall is a [curved one](house-format.md#curved-walls): look for its centre, which is usually in line with where the straight walls end, and check that its distance to three points of the curve is the same. An ellipse or a free curve is not possible: use the arc that looks most like it, or two in a row, and say so.
4. **Rooms**, with their polygon along the inner faces of the walls and the `surface` the plan gives.
5. **Openings.** The common heights: doors 2.03 to 2.1 m; windows from 0.9 to 2.1 or 2.3 m; in a kitchen or bathroom they start higher. Look at the photos to see which side the hinges are on.
6. **The roof**: `pitchedRoofs`, on the top floor. If it is flat, `shape` is `flat` and the ceiling height is enough; if people go up to it, it is one more floor (`tests/houses/roof-terrace-house`). If it slopes, you need the height of the low wall, that of the ridge and which way it runs. If the plan has no section, ask for them: from the floor to the ceiling at the lowest and at the highest point. A dashed line on the plan of an attic is usually where the ceiling is 1.5 m high.
7. **The rest**: `map`, `slab`, `roof`, `framing`, `site`, `railings`.

**If there are several floors**, each has its own plan file and its own entry in `house.json`, with its `elevation`. Copy `tests/houses/two-floors` instead of `houses/sample`, and:

- Use **one origin for all of them**. Look for what goes up straight through the house (outer walls, the stairs, a chimney, the pipes of the bathrooms) and check that it has the same coordinates on every plan. If the plans are drawn at different scales or do not line up, sort that out first.
- Work out the thickness of the slab: height from floor to floor less the ceiling. If nobody knows it, 0.3 m.
- Put the [stairs](house-format.md#stairs) on the floor they start from. The plan has their outline and an arrow that goes **up**: `front` is the side where the arrow begins. Count the steps on the plan or in a photo: there is one more riser than treads. The next floor's plan shows the same stairs, seen from above: do not write them again.
- Look at the joined house and at each floor: `npm run views -- --views whole,apart`, and `--space <id>` for the rooms of another floor.

Run the checker and do not go on until the plan is right:

```sh
npm run check -- <name>
```

The two most useful messages are *"its polygon measures … and surface says …"*, which finds wrong measurements, and *"… of its outline with no wall"*, which finds gaps in the corners.

Look at it, with the original next to it:

```sh
HOUSE=<name> npm run views -- --views plan,dollhouse --output /tmp/views
```

`views` needs Playwright: `npm i --no-save playwright && npx playwright install chromium`. Without it, ask the person to open `HOUSE=<name> npm run dev` and send you a screenshot. Check that the home is **not mirrored**, that doors open to the right side, and that the windows are where they should be.

## 4. What is built in, and `lights`

Kitchen, bathrooms, wardrobes and radiators, from the photos. Standard measurements help: base units are 0.6 m deep and 0.6 m wide each, wall units 0.35 m deep, a wardrobe 0.6 m, a shower 0.7 to 0.8 m, a toilet about 0.37 × 0.68 m. A row of cupboards in a photo gives the length of the wall: count the doors.

**Kitchens, bathrooms and built-in wardrobes are pieces of the catalogue**, as the rest of the furniture is, so that their size and look can be changed in the web. Write them in the `furniture` of [the layout](#6-furniture-layoutscurrentjson), not in `home.json`:

- Take the piece that looks most like each one from `library/packs/dollhaus/pieces/`: copy its `type`, `design`, `color`, `top` and other options, and give it your `size`.
- Add `"locked": true`, so that nobody moves it by accident while decorating.
- A kitchen is a run of pieces side by side: base units (`base-unit-doors`, `base-unit-three-drawers`, `base-unit-dishwasher`…), with an `inset-sink` and a `glass-hob` on them (their `y` is 0.89), a `splashback` behind, wall units (`wall-unit-doors`, with `y` 1.45) and tall ones (`larder-unit`, `oven-column`, `combi-fridge`).
- A bathroom: a `wall-vanity-drawers` with a `round-lit-mirror` over it, a `close-coupled-toilet`, and for a shower a `shower-tray`, a `sliding-screen` and a `shower-column`.
- A wardrobe: `built-in-wardrobe-hinged`, `-sliding` or `-panelled`, with the number of `doors`.

```json
{ "id": "sink-unit", "name": "Sink unit", "type": "kitchen-base", "design": "doors", "room": "kitchen", "center": [0.6, 0.6], "size": [0.6, 0.6, 0.89], "turn": 0, "color": "#f2f2ef", "top": "#39332f", "locked": true }
```

In [`fixtures`](house-format.md#fixtures) of `home.json` goes only what has no piece of its own: radiators and towel rails, stairs, fireplaces, lattices and the installations of a garage. Everything there, except the stairs, can be taken away in the web, and put back.

## 5. Finishes: `styles/current.json`

Put `"style": "styles/current.json"` back in `house.json`.

- Take colours from the photos in a part with daylight and no shadow. Photos at night are orange: correct them. Walls that look grey in a photo are usually white or cream.
- Look at the size of the tiles and the direction of the planks. `turn` of each room gives that direction.
- Every room needs its entry, and every terrace its floor.

## 6. Furniture: `layouts/current.json`

Put `"layout": "layouts/current.json"` back in `house.json`, and next to it the `date` of the photos, such as `"date": "2026-12-24"`. That is what makes the **Current** layout, with its date, next to the empty one every home has.

Go room by room, with two photos from different sides if there are any.

1. Choose the [`type`](house-format.md#kinds-of-furniture) that looks most like it.
2. For the size, look for the product if you know the shop, or compare it with something you know: a door, a tile, a base unit. A double bed is 1.35 to 1.6 m wide and about 2 m long; a dining chair, 0.45 m; a two-seat sofa, 1.6 to 1.8 m.
3. Place it against its wall, exactly, with `turn` towards where it faces.
4. Give names a person would use: "Bed", "Desk by the window".

Leave out clutter: clothes, cables, papers, toys. It is a tidy version of the home. Pictures are drawn with the `motif` that looks most like them and colours of their own: do not copy a work.

Run the checker again. If something does not fit by a few centimetres, look at which is wrong, the furniture or the wall. Do not shrink furniture just to silence it: a sofa that does not fit is often a wall in the wrong place.

## 7. Look at it room by room

```sh
HOUSE=<name> npm run views -- --output /tmp/views
```

Compare each picture with a photo from the same side. To imitate the photo, change the `view` of the room. Check, in this order: the shape of the room, windows and doors, the large furniture, colours, and the small things.

## 8. Hand it over

Tell the person, briefly:

- what is ready and how to open it: `HOUSE=<name> npm run dev`;
- which measurements are estimated and matter, from most to least: ask them to measure those;
- what is not as in the real home and why.

To put it on their server, see [Your homes on the server](install.md#your-homes-on-the-server).

## Other things people ask for

**A change in the real home** (a new table, a painted wall): change `home.json`, `styles/current.json` or `layouts/current.json`. Keep the `id` if the thing is the same, and put the day of the change in `date`, in `house.json`. If the person had saved changes on **Current** in the web, those still go on top: **Back to the original**, in **Saved variants**, removes them. If a piece of furniture goes away and there are saved designs, move it to `retired`.

**Another layout**: a file in `layouts/` with `"base": "current"`, for one room. Think first about what annoys them today, and measure the result:

```sh
HOUSE=<name> npm run evaluate -- <id>
```

It compares trips, narrow passages, free space in front of wardrobes and free floor. Leave 0.6 m to pass and 0.8 m on the main ways, 0.9 m in front of a wardrobe, and 0.75 m behind a chair. In `reason`, say also what is lost. If it does not improve anything, say so.

**Other stairs, or anything that changes several floors**: a file in `layouts/` with `floors` instead of `base`. See [Designs of the whole house](house-format.md#designs-of-the-whole-house). Say in `reason` what each floor gains and loses.

**The look of photos they like**: a design with only colours and materials, which the person opens with **Menu → Open a design** and saves if they like it. Take from the photos the proportion of each colour, not only the colours: one for the walls, one for the large pieces, one for the details. Do not change where things are, nor `styles/current.json`, which is the home as it is today.

```json
{
  "id": "", "name": "Dusk",
  "rooms": {
    "living-room": { "wall": { "color": "#c9bfb2" }, "floor": { "material": "walnut" } },
    "kitchen": { "worktop": { "material": "granite" }, "fronts": { "material": "walnut-veneer" } }
  },
  "furniture": { "sofa": { "color": "#4f5b66" } }
}
```

In `rooms` and `furniture` go ids of the home, and in `material`, those of [the library](house-format.md#library). Look at it with `npm run views -- --variant <file>`. For the garage or another floor, add `"space"` with its id. To change several at once, `rooms` and `furniture` go inside `floors`, under the id of each: `{ "id": "", "name": "Dusk", "space": "whole", "floors": { "home": { "rooms": {…} }, "garage": { "furniture": {…} } } }`. The floors that are not named stay as they are today.

**A piece of furniture from a shop**: make a file for it in a pack of theirs, `my-library/packs/<pack>/pieces/<id>.json`, with its real measurements, following [Your own catalogue](catalogue.md). If no type looks like it, give it [a shape of its own](catalogue.md#a-shape-of-its-own). Check it with `npm run check -- <pack>` and `npm run views -- --pieces <pack>/<id>`. On a server, the pack goes in `data/library/packs/`.
