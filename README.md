<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/public/wordmark-dark.svg">
    <img src="docs/public/wordmark.svg" alt="Dollhaus" height="64">
  </picture>
</h1>

[![Tests](https://github.com/yayitazale/dollhaus/actions/workflows/publish.yml/badge.svg?branch=main)](https://github.com/yayitazale/dollhaus/actions/workflows/publish.yml)
[![Release](https://img.shields.io/github/v/release/yayitazale/dollhaus?sort=semver)](https://github.com/yayitazale/dollhaus/releases/latest)
[![Docker image](https://img.shields.io/badge/ghcr.io-yayitazale%2Fdollhaus-2496ED?logo=docker&logoColor=white)](https://github.com/yayitazale/dollhaus/pkgs/container/dollhaus)
[![Docs](https://img.shields.io/badge/docs-yayitazale.github.io-0B6E78?logo=readthedocs&logoColor=white)](https://yayitazale.github.io/dollhaus/)
[![Status: work in progress](https://img.shields.io/badge/status-work_in_progress-F5A623)](#work-in-progress)
[![License: AGPL-3.0](https://img.shields.io/github/license/yayitazale/dollhaus)](LICENSE)

![The sample house seen from above, with furniture in every room](docs/public/dollhouse.jpg)

Your home as a dollhouse in your browser. Walk around it, move the furniture, try other colours, floors and layouts, and compare them with what you have today.

📖 **[Documentation](https://yayitazale.github.io/dollhaus/)** · 🏠 **[Try the demo](https://yayitazale.github.io/dollhaus/demo/)**

## Work in progress

> [!WARNING]
> Dollhaus is still being made. It works and it can be tried, but it changes often, and an update may ask you to change something in the files of your home or in your saved designs. Keep a copy of your data folder before updating.

## What it is

There is no editor to draw walls with. A home is a folder of plain JSON files, in metres, and **you do not need to write them by hand**: give your AI assistant your floor plan and some photos, and it writes them following [the guide](docs/ai-guide.md). A checker then says exactly what does not add up, until everything fits.

- **See it**: from above as a dollhouse, as a plan with dimensions, and in first or third person. Daylight comes in through the windows according to the date, the time and where the home is.
- **Change it**: move, turn and add furniture; paint walls; change floors, tiles and worktops. Everything is checked: nothing goes through a wall or keeps a door from opening.
- **Compare it**: layouts proposed for a room can be brought together and measured, with walking distances, narrow passages and free floor.
- **Share it**: users, groups and invitation links. Each person sees only the homes they have been given.
- **Several homes** in a single container, all of them in files that you can edit.

| Walk around it | Change it | Any day, any hour |
| --- | --- | --- |
| ![Going from the living room to the bedroom on foot](docs/images/walk.gif) | ![Trying another layout, a wall colour and a floor](docs/images/redesign.gif) | ![The sun going round the house on a summer day](docs/images/light.gif) |

It comes with an invented house to try it with.

## Try it

With Docker:

```sh
docker compose up -d --build
docker compose logs dollhaus     # shows the code to create the first user
```

Open <http://localhost:8080>. More in [Install](docs/install.md), also for Unraid and to reach it from outside with Tailscale.

Without Docker, with Node 24:

```sh
npm install
npm run dev                      # the sample house in http://localhost:5173, without users
```

## Your own home

1. Clone this repository and open it with your AI assistant (Claude Code, or any other that can read and write files).
2. Put your plan and photos in `my-houses/<name>/sources/`. `my-houses` is left out of git and of the image, so they do not leave your computer through this repository. Your AI assistant does read them: check what its provider does with them.
3. Ask for it: *"Make my home from the plan and photos in `my-houses/flat/sources`, following `docs/ai-guide.md`"*.
4. Look at it with `HOUSE=flat npm run dev`, and ask for corrections.
5. Copy the folder to the server, in `data/houses/`. It is there when you reload the page.

## Documentation

| | |
| --- | --- |
| [Getting started](docs/getting-started.md) | Trying it, with and without Docker |
| [Install](docs/install.md) | Docker, Unraid, your homes on the server, updates and copies |
| [Tailscale](docs/tailscale.md) | Reaching it from outside, encrypted and without opening ports |
| [Look around](docs/look-around.md), [Redesign](docs/redesign.md), [Save and compare](docs/designs.md) | Using it |
| [Users and homes](docs/users.md) | Invitations, groups and permissions |
| [Your home](docs/your-home.md) | What to give your AI, what to ask for and how to correct it |
| [Guide for your AI](docs/ai-guide.md) | From a plan and photos to a home, step by step |
| [Your own catalogue](docs/catalogue.md) | Packs of furniture and pictures, to keep, share or send to Dollhaus |
| [Files of a home](docs/house-format.md) | Every file, with its fields and the kinds of furniture there are |
| [Languages](docs/languages.md) | English and Spanish today, and how to add yours |
| [Contributing](CONTRIBUTING.md) | How the code is organised and how to send changes |
| [Credits](docs/credits.md) | Inspiration, products and brands |

## What it does not do yet

- Several floors, joined by stairs, share the same origin and each has its own plan. A room can be [open to the floor above](docs/house-format.md#double-heights), with its railing. Part of a floor can be [higher or lower than the rest](docs/house-format.md#split-levels), with its steps.
- Flat roofs, roof terraces, sloping roofs with one, two or four slopes, attics and roof windows. There are no dormers, and roof windows have no blinds.
- Walls that follow the two directions of the plan, or curved ones that are part of a circle: no slanted ones, and no doors or windows in the curved ones. Furniture does turn to any angle.
- A home can have several garages: [under the house or over it](docs/house-format.md#garages), joined by stairs as one more floor, or on their own. Two buildings are not seen together.

> 🤖 This project has been developed together with [Claude](https://claude.ai).

## Credits

Dollhaus is inspired by [Petal Row Studio](https://petal-row-studio.openai.chatgpt.site/). It has no relation with it or with any of the brands named in the catalogue, and nobody pays for appearing in it. The furniture that looks like a real product is our own drawing: see [Credits](docs/credits.md).

## License

[AGPL-3.0](LICENSE). You can use it, change it and share it. If you let others use a version you have changed, also over a network, you have to offer them its code under the same license. Your homes are yours: the license is about the program.

© 2026 [Joseba Egia](https://josebaegia.me/). What others have made is listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
