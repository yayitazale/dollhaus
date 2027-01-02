# The files of a home

A home is a folder with JSON files. `houses/sample` is a complete example, `houses/curved-walls` is a small one with [curved walls](#curved-walls), and there are four famous ones: `houses/the-crescent`, with one floor, a gable roof and a garage on the same plan, `houses/red-cube`, with two floors, `houses/the-orchard`, with two floors and a roof of many slopes, and `houses/steiner-house`, with three floors and a curved roof made of flat slopes: the quickest way to start is to have it open next to this page. `npm run check -- <name>` says what is missing or does not add up. The exact definition of each field is in `src/types.ts`.

```
my-houses/flat/
  house.json              what the home is called and where its files are
  home.json               walls, openings, rooms and what is built in
  garage.json             the same for the garage, if there is one
  first-floor.json        the same for another floor, if there is one
  styles/current.json     today's finishes
  styles/<id>.json        other styles, from before: only what changes
  layouts/current.json    today's furniture
  layouts/<id>.json       proposals: only what changes
```

`styles/garage.json` and `layouts/garage.json` are those of the garage. `tests/houses/two-floors` is an example with [several floors](#several-floors), `tests/houses/double-height`, with a [double height](#double-heights), `tests/houses/split-level`, with [split levels](#split-levels), and `tests/houses/villa-garage`, with [two garages](#garages).

- [Coordinates](#coordinates)
- [house.json](#housejson): [several floors](#several-floors), [garages](#garages)
- [home.json](#homejson): [walls](#walls), [openings](#openings), [rooms](#rooms-and-terraces), [double heights](#double-heights), [split levels](#split-levels), [fixtures](#fixtures), [stairs](#stairs), [lights](#lights)
- [Styles](#styles)
- [Layouts](#layouts)
- [Kinds of furniture](#kinds-of-furniture)
- [Library](#library)

## Coordinates

Everything is in **metres**, seen from above as in a plan.

- `x` grows to the right and `z` **downwards**. The origin is the outer corner at the top left.
- A point is `[x, z]`. A rectangle is `[x0, z0, x1, z1]`, with the smaller values first.
- Heights go apart: `elevation`, `sill`, `lintel`, `y`, `ceiling`.
- Heights under a sloping roof are those of its lower side: what you would measure from the floor to the ceiling.
- Walls follow `x` or `z`, or are part of a circle. There are no slanted ones.
- `turn` is in degrees and says where the front of an item faces:

| `turn` | Faces | `front` of a fixture |
|---|---|---|
| 0 | the bottom of the plan (+z) | `S` |
| 90 | the right (+x) | `E` |
| 180 | the top (−z) | `N` |
| 270 | the left (−x) | `W` |

`N`, `S`, `E` and `W` are sides of the plan, not of the world. The world comes in with `site.planUpAzimuth`.

An `id` has lowercase letters, numbers and hyphens, and is not repeated. Saved designs use the ids of rooms and furniture: once there are designs, do not change them.

## house.json

```json
{
  "name": "Sample house",
  "current": "Current house",
  "spaces": [
    {
      "id": "home", "name": "Home", "title": "Sample house",
      "current": "Current house", "date": "2026-12-24", "whole": "The whole house",
      "data": "home.json", "style": "styles/current.json", "layout": "layouts/current.json"
    }
  ]
}
```

`name` is what the home is called, and `description`, which can be left out, a few words about it for the home page. If they have been changed in the [administration](users.md#what-each-person-can-do), what was written there is shown.

`id` is `home` (required), that of [another floor](#several-floors) or that of [a garage](#garages). `current` and `whole` are what the web calls today's layout and the whole space. With several floors or a garage, designs are of the whole house, and the `current` over `spaces`, which can be left out, is what today's is called. `data`, `style` and `layout` are paths inside the folder. `date` is the day today's layout is from: the web shows it as “Current, 24 Dec 2026”. Without `style` and `layout`, the home is only a plan: it opens empty and in the colour of cement. Every other file in `styles/` and `layouts/` is found on its own by its `base`.

### Several floors

Each floor is one more space, with its own plan and its own furniture:

```json
{
  "id": "first-floor", "name": "First floor", "elevation": 2.9, "title": "Two-floor house",
  "current": "Current first floor", "whole": "The whole first floor",
  "data": "first-floor.json", "style": "styles/current.json", "layout": "layouts/first-floor.json"
}
```

- `home` is the floor you arrive at. `elevation` is how high the floor of each of the others is above it, in metres: `clearHeight` plus the thickness of the slab, usually 2.7 to 3.1. It is negative in a basement, which also has `"underground": true` in its plan.
- **All the plans share one origin**, so that a wall that goes up through the house has the same coordinates on every floor. The smaller floor does not start at 0 if it is set back.
- The `id` can be any, except `whole`. It does not change once there are designs: they keep what is of each floor under it.
- Floors can share a style file: then its `rooms` has those of all of them. Layouts are one per floor, each with its own `id`.
- `entrance` is where you start: on the other floors, the room where the stairs come out. `roof` is what is over that floor, `slab` what is under it, and `terraces` can be on top of the rooms below.
- Two spaces cannot be at the same height. What is on one level goes in one plan.

### Garages

A garage is one more space, with its own plan, and there can be several. The one with the `id` `garage` is one without saying so; the others have `"garage": true`:

```json
{
  "id": "basement-garage", "name": "Garage under the house", "garage": true, "elevation": -2.8, "title": "House over its garage",
  "current": "Current garage", "whole": "The whole garage",
  "data": "basement-garage.json", "style": "styles/current.json", "layout": "layouts/basement-garage.json"
}
```

- **With `elevation`** it is one more floor: it is drawn under or over the others, with the same origin, and can be joined to them by [stairs](#stairs).
- **Without `elevation`** it is on its own, as a garage across the street or down the block: it is reached with the button with the car, and its plan has its own origin.

Either way, the plans and layouts of the house cover it. A garage at the same height as the home and next to it is drawn in the plan of the home, as one more room with its `gate`. `tests/houses/villa-garage` has one of each kind: one under the house, with stairs, and another on its own.

## home.json

| Field | |
|---|---|
| `clearHeight` | Height from floor to ceiling |
| `entrance` | `id` of the room where the walk starts. Its `view` should be next to the front door |
| `map` | Rectangle in which daylight is worked out: the home and its terraces with half a metre around |
| `site` | `latitude`, `longitude`, `planUpAzimuth` (compass bearing the top of the plan points to: 0 north, 90 east) and `timeZone`, such as `Europe/London`. Two decimals are enough for the sun, and do not give the address away |
| `framing` | `center` to turn around and `outline`, the outer corners that must always be seen |
| `slab`, `roof` | Rectangles of the floor and roof slabs: usually, the outline of the home |
| `walls` | [Below](#walls) |
| `rooms`, `terraces` | [Below](#rooms-and-terraces) |
| `fixtures`, `lights` | [Below](#fixtures) |
| `railings` | Lines of points around terraces: `[[[0, 8], [0, 10.4], [5.7, 10.4]]]`. What they look like goes in the [`railing`](#railings) of each terrace |
| `dividers` | Pairs of points: screens between neighbouring terraces |
| `bulkheads` | Lowered ceilings, or beams: `{ "id", "room", "rect", "elevation", "color"? }`. `elevation` is the height of the lower side. Without `color`, like the ceiling |
| `neighbours` | Nearby buildings that cast a shadow or are seen from inside: `{ "rect", "height", "start"?, "color"? }` |
| `bounds` | Lines that cannot be crossed on foot where there is no wall, such as the edge of a driveway |
| `excluded` | Rectangles inside `map` that are neither the home nor open air, such as the stairwell |
| `underground` | `true` without daylight, as in a basement garage |
| `measure` | What is compared between layouts: see [below](#measure) |
| `origin`, `source` | Notes for people: where the measurements come from. The web does not read them |

`walls`, `rooms`, `terraces`, `bulkheads`, `fixtures`, `lights`, `neighbours`, `railings`, `dividers`, `roof` and `slab` have to be there even if they are empty (`[]`).

### Walls

```json
{ "id": "hall-study", "type": "partition", "rect": [5.4, 0.3, 5.5, 3.4], "openings": [] }
```

- `type`: `facade`, `partition`, `party-wall` (with the neighbours), `pillar` or `shaft`.
- `rect` is the real thickness of the wall, seen from above. Its long side is the direction of the wall.
- Walls touch but do not overlap. In a corner, one of them takes the corner and the other ends where it begins.

#### Curved walls

A wall that is part of a circle has `arc` instead of `rect`:

```json
{ "id": "corner", "type": "facade", "arc": { "center": [8.5, 2.5], "inner": 2.2, "outer": 2.5, "from": 90, "to": 180 } }
```

- `center` is that of the circle, and `inner` and `outer` the distances from it to the two faces of the wall. The thickness is what there is between them.
- `from` and `to` are the angles where it starts and ends, in degrees, like [`turn`](#coordinates): 0 is the bottom of the plan, 90 the right, 180 the top and 270 the left. `to` is always the greater: from the left to the bottom is `270` to `360`. A round room is `0` to `360`.
- **In the polygon of a room**, put the `id` of the wall between the two points where its curve starts and ends. The web works out the points in between: `[[6.6, 0.3], [8.5, 0.3], "corner", [10.7, 2.5], [10.7, 4.4], [6.6, 4.4]]`. Both points have to be on the same face of the wall. In a whole circle, one point is enough: `[[5, 3], "ring"]`.
- `slab` and `roof` are still rectangles: the web cuts from them what is outside a curved façade.
- The end of a curve goes against a straight wall, with no gap. If a curve and a straight wall meet at an angle, one of them can go into the other.
- **They have no `openings` yet.** Put a window or a door in a straight stretch, with a curve at each side, as in the bow window of the example.
- Nothing can be hung on them, and furniture is not drawn towards them. `pitchedRoofs` do not follow them either: they are always over a rectangle.

`houses/curved-walls` has a round corner, a bow window and a curved partition.

### Openings

They go inside their wall:

```json
{ "id": "v-study", "name": "Study window", "type": "window", "from": 6.3, "to": 7.7, "sill": 0.9, "lintel": 2.3, "leaves": 2, "hinges": ["from", "to"] }
```

| Field | |
|---|---|
| `type` | `window`, `balcony-door`, `door`, `entrance` (front door) or `gate` (garage) |
| `from`, `to` | Start and end, as **coordinates of the plan** along the wall, not as distances from its start |
| `sill`, `lintel` | Height of the bottom and of the top. In doors, `sill` is 0 |
| `name` | Shown in the list of doors and windows |
| `hinge` | In doors: the hinges are at `from` or at `to` |
| `opens` | In doors: `1` if it opens towards greater coordinates (right or down), `-1` towards smaller ones. In a window, only if it has a room on each side |
| `action` | In doors: [how it opens](#doors), if it is not one leaf that turns |
| `design` | In doors: [what its leaf looks like](#doors) |
| `sliding` | The same as `"action": "pocket"` |
| `leaves`, `hinges` | In windows and balcony doors: how many leaves and [how each one opens](#how-a-window-opens) |
| `slim` | Fixed panes with only a thin profile around them, as in a wall of glass, and no shutter box over it |
| `bars` | Glazing bars, `[panes across, panes up]` in each leaf |
| `paneRatios` | Relative width of each leaf, if they are not equal |
| `doorHandle` | Leaf that has the handle, from 0, or `all` |
| `fixedBottom` | Height of a fixed pane at the bottom |
| `translucent` | Frosted glass |
| `stainedGlass`, `panes` | The same as `"design": "glazed"`, and how many panes it is split into |
| `color`, `architrave` | If different from the joinery of the style |

#### How a window opens

`hinges` has one word for each leaf, in the order of the coordinates:

| | |
|---|---|
| `fixed` | It does not open |
| `from`, `to` | It turns inwards, with its hinges on that side |
| `tilt-from`, `tilt-to` | Tilt and turn: it turns like the ones above and also tilts |
| `slide-from`, `slide-to` | It slides that way, over the leaf beside it, which has to be `fixed` |
| `top` | Hung from the top, it opens outwards |
| `bottom` | It tilts inwards from the bottom |
| `sash` | Two halves, and the lower one goes up |

- Two sliding leaves: `["slide-to", "fixed"]`. Four that open in the middle: `["fixed", "slide-from", "slide-to", "fixed"]`.
- A large window: `"sill": 0`, `"hinges": ["fixed", "fixed"]` and `"slim": true`. If it is a way out to a terrace, it is a `balcony-door` with a leaf that turns or slides: nobody walks through a `window`.

#### Doors

| `action` | |
|---|---|
| `swing` | One leaf that turns. Without `action`, this one |
| `double` | Two leaves, one at each side |
| `pocket` | It slides into the wall, towards the side of `hinge` |
| `barn` | It hangs from a rail and slides along the face of the wall, on the side of `opens` and towards that of `hinge` |
| `folding` | Two halves that fold against the side of `hinge` |
| `none` | Only the frame, with no door |

`design` is `flush` (without it, this one), `panels`, `grooved`, `louvred`, `glazed` (frosted), `half-glazed`, `panes` (small and clear), `steel` (black, with clear glass) or `glass` (nothing but glass). Light goes through the last five when they are closed. An `entrance` only turns, and can have any `design`.

### Rooms and terraces

```json
{ "id": "kitchen", "name": "Kitchen", "surface": 10.8, "ceiling": 2.5,
  "polygon": [[0.3, 0.3], [3.9, 0.3], [3.9, 3.3], [0.3, 3.3]],
  "view": { "pos": [3.6, 3], "lookAt": [1.2, 0.9] } }
```

- `polygon` goes around the room **along the inner faces of its walls**, exactly. Along a [curved one](#curved-walls), it names it. That is how each wall knows which room it belongs to.
- `surface` is the floor area the plan gives. The checker compares it with the polygon: it is the best way to find a wrong measurement.
- `view` is where you stand when you enter the room, and what you look at. Not inside a piece of furniture.
- `ceiling` is the height of the ceiling. Terraces have none.
- `lightsWith`: `id` of the room it shares its light with, if there is no wall between them. The two polygons share that side.
- `label`: where its name goes, if the middle is not a good place.
- `shared`: a common area of the building. It can be walked but not furnished.
- `openBelow`: `true` for a room with no floor, open to the floor below: see [double heights](#double-heights).
- `level`: how much higher its floor is than the rest, in metres; negative, sunken. See [split levels](#split-levels).

#### Double heights

A room that is as high as two floors is drawn on both. On the floor below it is a room like any other, with its usual `ceiling`. **On the floor above**, the part with no floor is one more room, with `openBelow`:

```json
{ "id": "living-void", "name": "Upper part of the living room", "openBelow": true, "surface": 21.06, "ceiling": 2.5,
  "polygon": [[3.8, 0.3], [7.7, 0.3], [7.7, 5.7], [3.8, 5.7]],
  "view": { "pos": [3.4, 3], "lookAt": [7, 3] } }
```

- All of it has to be over rooms of the floor below. Those are left without a ceiling there, and reach the ceiling of this one.
- Its walls are those of the floor above, with their windows, and they are drawn down to the ceiling of the floor below. It needs its entry in the style, as any room: its wall colour is that of the upper part.
- Where it meets another room with no wall, there is a railing. `railing` says [what it looks like](#railings).
- Nobody walks in it. Furniture cannot stand on it, but lamps hang from its ceiling and pictures go on its walls. A lamp that belongs to the room below, in that layout, hangs from the ceiling up there too.
- `surface` is that of its outline, and does not count in that of the home.

#### Split levels

A part of a floor that is higher or lower than the rest is a room of its own, with `level`, and the steps up to it:

```json
{ "id": "study", "name": "Study", "level": 0.54, "surface": 7.4, "ceiling": 2.8,
  "polygon": [[4, 0.3], [7.7, 0.3], [7.7, 2.3], [4, 2.3]],
  "view": { "pos": [7.3, 1.9], "lookAt": [4.4, 0.6] } }
```

```json
{ "id": "study-steps", "type": "steps", "room": "dining-room", "rect": [6.2, 2.3, 7.4, 2.86], "front": "S" }
```

- **Heights of the building are measured from the base of the floor**, as in the other rooms: `ceiling`, the `sill` and `lintel` of its windows and the `elevation` of lamps. So the study above has 2.26 m from its floor to its ceiling. **What stands in a room is measured from its own floor**: the `y` of the furniture.
- `level` goes from -1.5 to 1.5, and a room needs 2 m from its floor to its ceiling. Only the lowest floor can have sunken rooms.
- The two rooms can be open to each other, with their polygons sharing a side: the floor ends there in a step of that height. Or there can be a wall between them.
- The `steps` go **in the lower room**, against the higher one. `front` is the side of the first step. Their number comes out of the height, and each one needs 22 cm of depth in `rect`. Up to 20 cm is walked over with no steps.
- A room at another height only has windows: doors go between rooms at the height of the floor. Stairs do not start or end in it, and it cannot be under a sloping ceiling.

### Fixtures

What is built in and has no piece of the catalogue: radiators, stairs, fireplaces, the installations of a garage.

Kitchens, bathrooms and built-in wardrobes written here, as homes had them before, still work: the web shows each one as the pieces of the catalogue it is made of, and what was saved of it goes with them. In a new home, write them as pieces in [the layout](#layouts), with `"locked": true`.

```json
{ "id": "sink-worktop", "type": "base-units", "room": "kitchen", "rect": [0.3, 0.3, 3.2, 0.9], "front": "S", "modules": ["plain", "dishwasher", "plain", "drawers"], "sink": true }
```

`rect` is the space it takes, and `front` the side it faces. `onCeiling: true` if it hangs from the ceiling.

| `type` | Options |
|---|---|
| `base-units` | `modules`: list of `plain`, `drawers`, `oven`, `washer`, `dishwasher`, `robot`; `widths` of each; `worktop`; `splashback`; `plate` (hob), `sink`; nothing can be left on the sink |
| `wall-units` | `modules` (how many), `end`, `microwave`, `led: true` with a light under them |
| `fridge`, `built-in-fridge`, `oven-tower`, `pantry`, `pantry-cupboard` | `fridge`: `white`. `fridge` and `built-in-fridge`: `hinge: "right"` if their doors open from the left; otherwise the hinges are on the left, seen from the front |
| `wardrobe`, `modular-wardrobe`, `door-wardrobe` | `modular-wardrobe`: `modules` (from left to right: `left-door`, `right-door`, by the side of their hinges, or, without a door, `bar` or `shelves`), `widths`, `height`, `color`. `door-wardrobe`: `leaves`, `plain`, `topCupboard`. With `led: true`, a light inside that goes on when they are opened; not in a `modular-wardrobe` with columns that have no door |
| `washbasin`, `wall-basin`, `wall-hung-basin` | `washbasin`: `item` (`oak`, `terracotta`), `basin`, `mirror`, `sideShelf` |
| `toilet`, `bathtub`, `shower` | `shower`: `glass` |
| `radiator`, `vertical-radiator`, `towel-rail` | [Below](#radiators) |
| `boiler`, `washer` | |
| `fireplace` | `color` of the chimneypiece, `tiles`: colour of the surround and the hearth. The hearth is part of `rect` |
| `shelf-panel`, `folding-table`, `lattice` | `shelf-panel`: `panel`, `baskets`. `lattice`: `vertical`, upright slats up to `end`, in `color` |
| `stairs` | [Below](#stairs) |
| `steps` | [Split levels](#split-levels). `color` of the risers |
| `light-tube`, `duct`, `downpipe`, `gate-motor`, `sensor`, `alarm`, `stripes`, `charging-cable`, `car-charger` | For the garage |

### Radiators

```json
{ "id": "radiator-study", "type": "radiator", "room": "study", "rect": [7.8, 0.3, 8.6, 0.4], "front": "S", "design": "columns", "color": "#26292c", "height": 0.75 }
```

- `design`: `sections` (aluminium ones side by side; without it, this one), `panel` (ribbed steel with a grille on top), `flat` (a smooth plate), `columns` (rows of tubes), `cast-iron` (the old ones, on feet), `slats` (upright bars), `horizontal` (lying ones) or `convector` (a low box with a grille). A `towel-rail` has its own: `rungs` (narrow bars; without it, this one), `flat-rungs` or `bent` (one tube back and forth).
- `height`: how high its top is above the floor. Without it, 0.75 m, or 2.1 m in a `vertical-radiator`.
- `color`: without it, white.

### Stairs

They are written once, on the floor they start from. The hole in the floor above, with its railing, comes out on its own (inside the program it is a fixture of the type `stairwell`: do not write it).

```json
{ "id": "stairs", "type": "stairs", "room": "hall", "rect": [4.6, 0.3, 7.2, 2.3], "front": "W", "shape": "u", "toward": "left", "steps": 16 }
```

| Field | |
|---|---|
| `rect` | What they take, seen from above |
| `front` | Side of the **first step**, where you stand before going up |
| `shape` | `straight` (without it, this one), `l` (a landing in the corner), `u` (there and back, with a landing) or `spiral` |
| `toward` | In the ones that turn: `right` (without it, this one) or `left`, as seen going up |
| `steps` | How many risers, counting the last one, onto the floor above. Without it, one every 18 cm |
| `railing` | What its [railing](#railings) looks like, also around the hole above |
| `width` | In `l` and `u`: width of the flights |
| `angle` | In `spiral`: how much they turn, in degrees. Without it, 270 |
| `color` | Of everything but the treads, which are like the floor of the room |

They come out opposite the first step if they are straight, to one side in `l`, and next to where they started in `u`. There has to be a room or a terrace there on the floor above, and nothing in the way at either end. Furniture up to the height of the steps can go under them.

### Sloping roofs

`pitchedRoofs` is a list, in the plan of the floor right under the roof. It works for an attic with rooms under the slope and for a home with flat ceilings and an empty loft above.

```json
"pitchedRoofs": [
  {
    "id": "main-roof", "rect": [0, 0, 9.6, 7.4], "shape": "gable", "along": "x", "eaves": 0.9, "ridge": 3.9,
    "skylights": [{ "id": "s-bedroom", "name": "Bedroom roof window", "rect": [1.6, 5.3, 2.4, 6.2] }]
  }
]
```

| Field | |
|---|---|
| `rect` | From outer face to outer face of the walls it rests on, without the eaves that stick out |
| `shape` | `gable` (two slopes), `hip` (four), `shed` (one) or `flat` |
| `eaves` | Height over the **outer face** of the low walls. If you measured the inner height of the low wall, take away wall thickness × slope |
| `ridge` | Height of the highest line. Not in `flat` |
| `parapet` | In `flat`: how far the wall goes up around it. Without it, 0.3; `0` for none |
| `along` | In `gable` and `hip`: `x` or `z`, the way the ridge runs. Without it, `x` |
| `ridgeAt` | Coordinate of the ridge across it, if it is not in the middle |
| `high` | In `shed`: the high side, `N`, `S`, `E` or `W` |
| `overhang` | How far the eaves stick out: a number, or by side, `{ "N": 0.4, "E": 0 }`. Without it, 0.4, or nothing in a `flat` one |
| `skylights` | Roof windows. `rect` is the hole **seen from above**, which is shorter than the window: its length × the cosine of the slope. `fixed: true` if it does not open |

- **Rooms under the slope**: `clearHeight` reaches the ridge, and each room says in `ceiling` the height of its flat part, or that of the ridge if it is open to the top. The ceiling is the lowest of the two at each point. Walls are cut by the slope on their own.
- **Flat ceilings and a loft that is not used**: `clearHeight` as always, and `eaves` at that height or a little more.
- Where several roofs meet, in an L-shaped home, write one for each wing and let them overlap: the highest one wins at each point.
- `surface` of a room is still that of its whole floor. The web also gives the usable one, where the ceiling is 1.5 m high or more.
- The tiles are the material that `roof` names in the style. Without it, clay ones.
- **A flat roof nobody walks on** is `flat`, with `eaves` at `clearHeight` or a little more. It is covered with gravel.
- **A roof terrace** is not written here: it is one more floor, with its `elevation`, a terrace in `terraces`, its `railings` and the small room where the stairs come out. That room can have its own `flat` roof.
- **Chimneys** go in `chimneys`, next to `pitchedRoofs`: `{ "id", "rect", "top", "color"?, "pots"? }`. `top` is the height of the stack, measured like `ridge`, and `pots` how many it has in a line: 1 without it, `0` for none. Without `color` they are like the façade.
- **A curved roof** is several `shed` ones in a row, each starting at the height where the one before ends, as in `houses/steiner-house`.
- There are no dormers. The older `roof` list only closes the home on top, to stop the light. It is not drawn under a `pitchedRoofs` one.

| Example | Roof |
|---|---|
| `tests/houses/attic` | Two slopes, with an attic under them |
| `tests/houses/roof-shed` | One slope, with the rooms open to it |
| `tests/houses/roof-hip` | Four slopes, over flat ceilings |
| `tests/houses/roof-l-shape` | Two roofs that cross, in an L-shaped home |
| `tests/houses/roof-flat` | Flat, with its parapet |
| `tests/houses/roof-terrace-house` | Flat, with a terrace the stairs lead to |

### Lights

Ceiling spotlights, strips and lit mirrors. Lamps are furniture and light up on their own.

```json
{ "id": "spotlights-hall", "name": "Hall spotlights", "room": "hall", "points": [[4.7, 1.4], [4.7, 3.4]], "elevation": 2.5, "strength": 1.5 }
```

`strength` goes from about 0.5 (accent) to 3 (a garage tube). `strip` draws a strip, `cool` is white light, `downward: false` shines all around, and `fixture` is the `id` of the fixture that already draws it.

The light under the wall units of a kitchen is not one of these: it is `led: true` in the [fixture](#fixtures), and so is the one inside a wardrobe. A `strip` under some `wall-units`, as homes had it before, is read as theirs.

A light, and any lamp of a layout, can have a `glow`: `{ "color": "#ffd5a3", "level": 0.6 }`. `color` is that of its light and `level` how bright it is: 1 is how it comes, from 0.05 to 2. In the web both are changed on its card.

### measure

```json
"measure": {
  "routes": [{ "name": "Bed to bathroom", "from": { "item": "bed", "side": 1 }, "to": { "fixture": "toilet" } }],
  "fronts": ["wardrobe", "fridge"],
  "floor": ["living-room"]
}
```

- `routes`: everyday trips. Each end is `{ "entrance": id }`, `{ "balconyDoor": id }`, `{ "fixture": id }` or `{ "item": id }`; with `side` (`1` or `-1`), only that side of the item.
- `fronts`: fixtures or furniture that need free space in front.
- `floor`: rooms whose free floor is compared.

## Styles

`styles/current.json` is complete:

```json
{
  "id": "current", "name": "Current finishes",
  "materials": {
    "white": { "type": "plain", "color": "#f3f1ec" },
    "oak-floor": { "name": "Oak floor", "type": "wood", "color": "#a98660", "plank": [1.4, 0.18] }
  },
  "joinery": { "doors": "#f3f1ec", "windows": "#5b6b62", "skirting": "#f3f1ec" },
  "facade": "white",
  "rooms": { "study": { "floor": "oak-floor", "turn": 90, "wall": "white", "ceiling": "white", "skirting": true } }
}
```

Optional, for what is not like the rest:

| | |
|---|---|
| `skirtingMaterial`, `skirtingHeight` | In a room, an id of `materials` and a height in metres. Without them, the colour of `joinery` and 0.08 |
| `walls` | In a room, the material of a single wall: `{ "hall-study:E": "green" }`. The id of the wall and the way it looks: `N`, `S`, `E` or `W`; on a curved one, `in` or `out`. Several walls in line count as the first of them |
| `openings` | In the style, the material of a door or a window by its id: `{ "p-study": "oak-veneer" }` |

Every room and terrace needs its entry; a terrace, only `floor`. `turn` is how much the planks of that room are turned. With 0, their long side is horizontal in the plan.

A material has `type` (`plain`, `wood`, `veneer`, `tile`, `brick`, `concrete`, `marble`, `granite`, `terrazzo`, `fabric`, `leather`, `carpet`) and `color`. A `fabric` also says its `weave`: `linen`, `wool`, `boucle`, `velvet` or `corduroy`. A `carpet` says its `pile`: `cut`, `loop`, `ribbed` or `long`; with `piece` it comes in tiles. Optional: `plank` `[length, width]`, `piece` `[long side, short side]`, `joint` (colour), `staggered`, `variation` (0 to 1), `roughness` (0 mirror to 1 matte), `metal`, `turn`, `herringbone`. If it has a `name`, the web also offers it for other rooms.

The web no longer offers other styles to choose from: colours and materials are changed one by one. A home can still have them in its files, and it needs those that its saved designs use, so that they look the same. Do not delete them. Each says only what changes:

```json
{
  "id": "dusk", "name": "Dusk", "base": "current",
  "walls": { "painted": "#c9bfb2", "bedroom": "#7f8b93" },
  "floors": { "wood": "walnut" },
  "worktops": { "all": "granite" },
  "fronts": { "all": "walnut-veneer" },
  "furniture": { "sofa": { "color": "#4f5b66" } }
}
```

In `walls` go colours; `painted` stands for all the walls without tiles. In the others go ids of [the library](#library): `wood` stands for every floor that is wood today, and `all` for every worktop or front.

## Layouts

`layouts/current.json` has all the furniture there is today:

```json
{ "id": "sofa", "name": "Sofa", "type": "modular-sofa", "room": "living-room", "center": [2.2, 6.2], "size": [2.35, 0.95, 0.71], "turn": 90, "color": "#7c8b7e", "modules": [0.7, 0.7, 0.7], "arm": 0.25 }
```

| Field | |
|---|---|
| `center` | Middle of the item in the plan |
| `size` | `[width, depth, height]` **looking at it from the front**, before it is turned |
| `turn` | Where its front faces: see [Coordinates](#coordinates) |
| `y` | Height of its base, for what hangs or stands on something |
| `color` | Main colour. Other parts have their own option, such as `legs` |
| `finish` | `id` of a material of the library, for furniture that takes it |
| `mirror` | `true` for the same piece made for the other side: a chaise longue, the arm of a sofa, the ladder of a bunk bed |
| `cluster` | The same word in a table and its chairs lets them overlap, and makes the chairs move with the table |
| `footprint` | Rectangles, around its centre, if it is not a rectangle, such as a corner sofa. With `overhang`, only what touches the floor: the rest is in the air, as in an arc lamp |
| `closed`, `open` | Both lengths of an extending table |

Something against the wall has its back exactly on it: for a wall that ends at `x = 0.3` and an item 40 cm deep that faces right, `center` is at `x = 0.5`.

A proposal says only what changes:

```json
{
  "id": "study-guests", "name": "Study with a guest bed", "base": "current",
  "reason": "A sofa bed goes in the recess and guests can stay. In exchange, the study has no other sofa.",
  "furniture": { "desk": { "center": [6.45, 1.7], "turn": 90 }, "study-sofa": { "removed": true } },
  "added": [],
  "fixtures": { "changes": { "wardrobe": { "rect": [6.2, 5.4, 6.8, 7.3] } }, "added": [] }
}
```

`reason` is read in the web: what is gained and what is lost. `fixtures` is for building work: `changes` for what is built in, and `railings` for the look of the railing of a terrace or of the stairs, by `id`, and `openings` for doors and windows, each with the fields that change (`from`, `to`, `sill`, `lintel` and, in windows, `leaves`, `hinges`, `paneRatios`, `slim`, `bars`, or in doors, `action`, `design`, `hinge`, `opens`). The web groups proposals by room and lets people combine them, so make one per room.

A plan saved in the web can also have `walls` in its building work, by `id`: `{ "rect": […] }` for one that is new or has moved, with its `arc` too if it is [curved](#curved-walls), and `{ "removed": true }` for one that has gone. `limits` are the boundaries between rooms that open onto each other, by `id`: a `line` along the plan, as a `rect` with no thickness, and `"removed": true` if it is one that the home has there and is no more. A new opening in `openings` has its `wall`, `type` and `name`, and one that has been closed up, `"removed": true`. In `rooms`, `at` is a point inside each room and `from` the room a new one comes from. Outer walls are not of a plan: what a file says about them is not read. A measure of the outside that is [put right in the web](redesign.md) does not touch the files of the home: it is kept in `homes.json`, in the data folder, as `outside`, and applied when they are read. Once the files say the right measure, it changes nothing more in them. In a saved plan or layout, `outside` is how many of those measures it already has.

In a layout, `"waiting": true` on a piece of `furniture`, or on one of the `fixtures` of its `plan`, means that it no longer fits where it was: it is not drawn, and the web lists it in **To place**. `"removed": true` on one of the `fixtures` of the `plan` means that it has been taken away in that design: the home still has it. Radiators, and what does not move, such as a duct or a light tube, are saved with the plan; the rest, with the layout. Stairs are not taken away.

### Designs of the whole house

In a house with [several floors](#several-floors), a design can change several of them at once, such as other stairs, or the same ones in another place. It has `floors` instead of `base`, with what changes on each one written as in a proposal:

```json
{
  "id": "spiral-stairs", "name": "Spiral stairs",
  "reason": "They take half the space, and a desk fits on the landing. In exchange, large furniture does not go up.",
  "floors": {
    "home": { "fixtures": { "changes": { "stairs": { "shape": "spiral", "rect": [4.6, 0.3, 6.4, 2.1] } } } },
    "first-floor": { "added": [{ "id": "landing-desk", "name": "Desk", "type": "desk", "room": "landing", "center": [5.2, 3.2], "size": [1, 0.5, 0.75], "turn": 180 }] }
  }
}
```

Stairs are changed only on the floor they start from: the hole above them moves on its own. The floors that are not named stay as they are. It is chosen from any floor, in **Whole house**, and it is put on and undone on all of them together. When a design is saved with it, it is part of its plan, as the rest of the building work. `npm run check` looks at every floor: the stairs have to start and come out in a room, go through no wall and have nothing in the way.

In `layouts/current.json`, `retired` is a list of furniture that is no longer there but that saved designs may still use.

## Kinds of furniture

Each `type` is drawn by code to the `size` it is given. Take the closest one: a type with the right size and colour looks better than a new one that is half done.

| | `type` (options) |
|---|---|
| Sofas and seats | `sofa` (`design`: `nordic`, `straight`, `curved`, `tube`; `seats`: from 1, an armchair, to 4), `sofa-module` (`design`: `plush`, `raised`; `module`: `seat`, `left-arm`, `right-arm`, `corner`, `chaise`, `pouf`), `modular-sofa` (`arm`, `depth`, `modules`: width of each seat), `straight-sofa` (`seat`, `seats`, `tufted`, `cushions`), `armchair` (`design`: `outdoor`), `easychair`, `reclined-armchair`, `pouf`, `chair` (`design`: `cafe`, `slatted`, `ladder`, `windsor`, `upholstered`, `shell`, `cantilever`; `folding` and `stacking` for outside), `bar-stool`, `rush-chair`, `office-chair` (`design`: `high`, `low`; `arms`), `rod-seat`, `booth`, `stool` |
| Tables | `table` (`design`: `tapered`, `extending`, `oval`, `trestle`, `tube`, `outdoor`; `legs`, `stone`), `round-table` (`design`: `pedestal`, `bistro`; `fourLegs`), `coffee-table` (`design`: `outdoor`), `desk` (`design`: `simple`, `drawers`, `trestle`, `standing`, `secretary`; `liftable`, `legs`, `radius`, `monitor`, `screenColor`), `drawer-table`, `bar` (`design`: `island`, or `corner`, a high one in an L, with its `footprint`; `top`: colour of the top) |
| Beds | `bed` (`design`: `platform`, `slats`, `upholstered`, `storage`, `steel`, `canopy`, `daybed`, `bunk`; or `mattress`, without a design), `made-bed` (`headboard`, `clothes`, `bedspread`, `pillows`), `nightstand` (`design`: `cube`, `drawer`, `two-drawers`, `round`), `wall-nightstand` |
| Storage | `bookcase` (`design`: `tall`, `low`, `tube`; without a design it has a back), `built-in-bookcase` (`units`), `dresser` (`design`: `three`, `six`, `tall`, `legs`), `sideboard` (`design`: `doors`, `sliding`, `middle`), `glass-cabinet` (`design`: `tall`, `low`), `wall-glass-cabinet`, `wardrobe` (`design`: `one`, `two`, `three`), `fitted-wardrobe` (built in; `design`: `hinged`, `sliding`, `mirror`; `doors`: how many, or by its width without it; `led: true`: a light inside), `coat-stand`, `wall-coat-rack`, `drawer-unit` (`design`: `mobile`, `fixed`, `filing`), `tall-cabinet`, `shoe-cabinet`, `tv-unit` (`design`: `legs`, `shelves`; `tabletop`), `wall-tv-unit`, `panelled-unit` (`rows`, `baskets`, `lift`), `wall-shelving`, `wall-shelves` (`n`), `resin-cabinet`, `pegboard` |
| Lamps | `pendant` (`design`: `dome`, `globe`, `paper`, `linear`, `cluster`, `flared`), `floor-lamp` (`design`: `tripod`, `arc`, `reading`, `paper`), `shade-lamp`, `reading-lamp`, `table-lamp` (`design`: `fabric`, `globe`, `articulated`, `mushroom`), `ellipse-lamp`, `ceiling-light`, `ceiling-lamp`, `linear-lamp`, `spotlights`, `wall-light`, `wall-strip` (a LED strip set into a wall, upright if it is taller than wide) |
| Fixed to the ceiling | `ceiling-fitting` (`design`: `recessed`, `downlight`, `square`, `strip`, `surface`, `disc`, `panel`, `rail`) |
| Sockets and switches | `socket` (`gangs`: 1 to 3; `design`: `usb`, `data`), `switch` (`gangs`: 1 to 3; `design`: `dimmer`) |
| Rugs and textiles | `rug` (`design`: `blocks`, `border`, `arches`, with `colors`), `curtain` (`design`: `pair`, `sheer`), `round-rug`, `block-rug`, `diamond-rug`, `blind` (`y`, the height of its case; `end`, how far down it comes; `opaque`, `rail`), `shower-curtain` (without a `design` it stays where it is) |
| On the walls | `picture` (`motif`: `fields`, `moon`, `hills`, `mist`, `arches`, `cutouts`, `fern`, `vase`, `horizon`, `grid`, `quarters`, `steps`, `rings`, `balance`, `bars`, `sails`; `colors`, `frame`, `frameWidth`, 0 without one, `mount` and `mountWidth`; `blank` draws nothing; `leans` if it stands, with its `y`, with its top against the wall), `leaning-frame`, `floor-mirror`, `television` (`feet` if it stands), `split` |
| Plants | `plant` (`leaf`: `wide`, `tree`, `spear`; `leaves`, `pot`, `square`) |
| Small things | `toaster`, `coffee-maker`, `soundbar`, `pedal-bin`, `litter-box`, `scratching-post` |
| Kitchen units | `kitchen-base` (`design`: `doors`, `drawers`, `sink`, `corner`, in an L with its `footprint`, `blind`, `open`, `bottles`, `three` drawers, `washer`, `dishwasher`, `robot` for the dock of a robot vacuum; `top`: colour of the worktop, which is part of its height), `kitchen-wall` (`design`: `doors`, `glass`, `lift`, `open`, `microwave`; `led: true`: a light under it), `kitchen-tall` (`design`: `larder`, `pull-out`, `ovens`, `brooms`, `drawers`), `inset-sink` (on a worktop, with the `y` of it), `splashback`, `boiler`, `folding-table`, `shelf-panel` (`baskets`; `panel`: width of the panel), `wall-basin`, `kitchen-trolley` (`top`). |
| Bathroom | `vanity` (`design`: `doors`, `open`), `wall-vanity` (`design`: `drawers`, `double`, `small`, `board`, `slab`, `wall-tap`; `top`: colour of the slab of a `slab` one), `bathroom-mirror` (`design`: `round`, `rectangular`, `capsule`, which are also lamps, and `plain`, without a light), `mirror-cabinet`, `bathroom-cabinet` (`design`: `tall`, `laundry`), `wall-bathroom-cabinet`, `over-toilet-shelves` (with the `footprint` of its two sides), `towel-ladder`, `laundry-basket`. The height of a vanity ends at its top: the tap is above |
| Toilets and bidets | `toilet` (`design`: `classic`, `one-piece`, `back-to-wall`, `hung`, `panel`, on a low wall in its `color` or, with `likeWall: true`, with the finish of the wall; `washes: true` for a Japanese seat), `bidet` (`design`: `floor`, `hung`). |
| Showers | `shower-tray` (`design`: `smooth`, `stone`, `slats`, `quadrant`), `shower-screen` (`design`: `fixed`, `grid`, `hinged`, `sliding`, `corner`, `sides`, `quadrant`, `bath`; `color` is that of its profiles and `y` the height of its tray or bath), `shower-curtain` (`design`: `straight`, `corner`, `hoop`; `legs`: the rod), `shower-fitting` (`design`: `column`, `rail`, `concealed`, `mixer`) |
| Baths | `bathtub` (`design`: `panel`, `oval`, `clawfoot`, `corner`), `bath-filler`. They have no taps of their own |
| Appliances | `refrigerator` (`design`: `combi`, `american`, `retro`, `low`, `wine`), `dishwasher`, `cooker` (`design`: `single`, `wide`), `hob` (`design`: `glass`, `gas`), `oven` (in its kitchen unit), `wall-hood`, `island-hood`; all take `steel: true` for brushed metal. With `integrated: true`, a `combi` or `low` refrigerator and a `dishwasher` go behind fronts like those of a kitchen, and `top` is the colour of the worktop, as in an `oven`. |
| Laundry and cleaning | `washing-machine`, `dryer` (both take `integrated: true`), `laundry-tower`, `top-loader`, `robot-vacuum`, `stick-vacuum`, `ironing-board`, `clothes-horse`, `canvas-laundry-basket` |
| Small appliances | `microwave`, `mini-oven`, `air-fryer`, `portable-hob`, `espresso-machine`, `filter-coffee`, `toaster` (`design`: `slots`), `kettle`, `blender`, `stand-mixer`, `juicer`; give them the `y` of what they stand on. A `microwave` with `integrated: true` is a kitchen wall unit with the microwave below, and its `y` is that of its underside |
| Climate | `standing-fan`, `table-fan`, `ceiling-fan` (hangs from the ceiling; `blades` is the colour of its blades), `split` (`design`: `flat`), `console-ac`, `outdoor-unit` (`design`: `twin`; on brackets from the wall when it has `y`), `portable-ac`, `air-purifier`, `dehumidifier`, `electric-radiator` |
| Computers and security | `computer` (`design`: `tower`, `all-in-one`, `laptop`), `monitor` (`design`: `standard`, `ultrawide`), `keyboard`, `printer`, `wifi-router`, `nas`, `network-rack` on a wall; `ceiling-antenna`, `wall-antenna`, `table-antenna`; `ceiling-camera`, `wall-camera`, `table-camera` |
| Television, sound and games | `television` (`design`: `wall`, `stand` with `feet: true`, `tripod`; without one, a plain black screen), `soundbar` (`design`: `cloth`), `speaker` (`design`: `shelf`, `floor`, `satellite`, `satellite-stand`, `subwoofer`), `wall-speaker`, `turntable`, `projector`, `projection-screen` from the ceiling, `console` (`design`: `home`, `handheld`, `retro`) |
| Children | `cot` (`design`: `bars`, `bedside`; `cover`), `changing-unit` (`cover`), `toy-cupboard`, `toy-chest`, `play-set` |
| Terrace | `lounger` (`design`: `wheels`, `canvas`; `legs`), and the tables and chairs above whose `design` is for outside; `pergola` (`design`: `canopy`, a flat slab on two posts with the colour in `legs`) |
| Garage | `workbench`, `tool-panel`, `workshop-shelf`, `workshop-shelves`, `pine-shelving` (`contents`: `boxes`, `narrow`, `doors`, `helmets`, `motorbike-cases`), `pine-cabinet`, `cardboard-box`, `top-case`, `cabin-cases`, `bag`, `3d-printer`, `welder`, `router`, `ladder`, `cover` |
| Vehicles | `car`, `coupe`, `sedan`, `suv`, `van`, `moped`, `sport-bike`, `trail-bike`, `custom-bike`, `motorbike`, `scooter`, `smart-2`, `microlino`, `microverdi` |

The size of a bed with a `design` includes its frame, and the mattress is what is left. In the web, the mattress of those beds and the size of nightstands and of tables, desks, drawer units, pendants, appliances, kitchen and bathroom furniture, bar cots, changing units, toy chests and storage with a `design` can be changed (built-in wardrobes also have a button to fill the gap they are in), and so can that of wall units.

A `pendant` or an `island-hood` hangs from the ceiling: its height is measured from the bottom of the piece to the ceiling, cable included, and its `y` is the height of the ceiling minus that.

What hangs on a wall can also be on the outer walls that a terrace has in front.

A `ceiling-fitting` goes against the ceiling in the same way, and so do a `ceiling-antenna` and a `ceiling-camera`. A `socket` or a `switch` is on a wall: its `y` is its lower edge, about 0.3 for a socket and 1.05 for a switch, and furniture can go in front of it. A `wall-strip` is the same. `ceiling-light`, `spotlights` and `linear-lamp` are taken as part of the home, and are not moved in the web until their padlock is opened.

`locked: true` keeps an item where it is until someone opens its padlock.

A `curtain` hangs in front of a window: its `y` is where its bottom is, and its size includes the rod. The web makes it to measure for the window it is put on.

Every type takes `color`. The other options are colours, metres or `true`; the pieces of `library/packs/dollhaus` and the sample house have examples of most.

`model` draws a specific product instead of the generic type: `vikhammer`, `nymane-table`, `vihals`, `markus`, `spelbredd`.

## Library

What all homes share, in `library/`:

- `packs/`: furniture and pictures that can be added from the web, one file each: see [Your own catalogue](catalogue.md). What is in the home today is added on its own. The photos of `packs/dollhaus/pictures` are listed in the [credits](credits.md).
- `materials.json`: floors, carpets, tiles, worktops, fronts, fabrics and leathers. Each has `kind` (its group), `appliesTo` (`floor`, `wall`, `worktop`, `fronts`, `item` for hard furniture, `upholstery` for seats and upholstered beds) and `def`, as in the materials of a style. Those of a shop product have `mark`, `reference` and `link`.
- `palettes.json`: six colours each, for walls, sofa, light textiles, chairs, accent and dark. They are only for designs saved with one: the web no longer offers them.
- `finishes.json`: loose colours for walls, woods, stones, carpets and joinery (doors, windows and skirting boards).

Do not change or delete an `id` that has been published: saved designs use it.
