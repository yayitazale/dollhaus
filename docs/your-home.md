# Your home, from a plan and photos

On a server, an administrator can [draw a home in the web](redesign.md#draw-a-home): its walls with their measurements, its doors and its windows. For everything else, such as several floors, a terrace or a kitchen as it really is, a home is a folder of text files with measurements in metres, and your AI assistant writes them. You give it the material, look at the result and ask for corrections.

## What you need

- An AI assistant that can read and write files on your computer, such as Claude Code.
- Node 24 and a copy of the repository: see [Without Docker](getting-started.md#without-docker).
- **A floor plan** with at least one real measurement. A photo of it on paper is enough.
- **Photos of every room**, by day, from two opposite corners if possible. Include one towards each window and each door.

::: warning Your plan and photos
`my-houses` is left out of git and of the Docker image, so they do not leave your computer through this repository. Your AI assistant does read them: check what its provider does with them.
:::

## Ask for it

1. Create the folder `my-houses/flat/sources/` and put the plan and photos in it. Instead of `flat`, use the name you like, with lowercase letters, numbers and hyphens.
2. Open the repository with your assistant and ask:

   > Make my home from the plan and photos in `my-houses/flat/sources`, following `docs/ai-guide.md`

3. It works through [the guide](ai-guide.md): walls first, then what is built in, finishes and furniture. After each part it runs a checker, which finds rooms that do not close, furniture that goes through a wall and doors that cannot open.
4. At the end it tells you which measurements it has estimated. Measure the ones it says matter most.

## Look at it and correct it

```sh
HOUSE=flat npm run dev
```

Open <http://localhost:5173>. Say what is wrong as you would to a person:

- *"The bathroom door opens outwards and has its hinges on the left."*
- *"The sofa is 2.10 m wide and is against the other wall."*
- *"The kitchen fronts are matt white, not grey."*

You can also ask for new things: another layout for the living room, the colours of photos you like, or a piece of furniture from a shop.

To check the files without an assistant:

```sh
npm run check -- flat
```

## Put it on your server

Copy the folder to `data/houses/` on the server, without the plans and photos, and reload the page: see [Your homes on the server](install.md#your-homes-on-the-server).

## What cannot be drawn yet

- Several floors, joined by stairs, share the same origin and each has its own plan. There are no split levels or double heights.
- Flat roofs, roof terraces, sloping roofs with one, two or four slopes, attics and roof windows. There are no dormers, and roof windows have no blinds.
- Walls that follow the two directions of the plan, or curved ones that are part of a circle: no slanted ones, and no doors or windows in the curved ones. Furniture does turn to any angle.
- A home can have several garages: [under the house or over it](house-format.md#garages), joined by stairs as one more floor, or on their own. Two buildings are not seen together.
