# Releases

The image is published only with a release. Merging a pull request into `main` publishes nothing.

1. With the first `feat` or `fix` that reaches `main`, [release-please](https://github.com/googleapis/release-please) opens a pull request titled `chore(main): release 2027.1.0`, with [the version](#the-number-of-a-version) and the notes. It keeps it up to date with each change, and on the first of each month.
2. Before merging it, [write what is new and review the documentation](#before-each-release).
3. Merging it creates the tag, the release and then the image, as `2027.1.0` and `latest`. The image is tried before it is published: if something fails, `latest` stays on the previous one. Pull requests do not try it, so a change to the `Dockerfile`, the compose files or `server/` is worth trying with `docker compose up --build` before merging it.

Do not change by hand the version in `package.json`, `CHANGELOG.md` or `.release-please-manifest.json`.

Once per repository, in **Settings → Actions → General**, tick **Allow GitHub Actions to create and approve pull requests**.

## The number of a version

It is the year, the month and a third figure, which starts at 0 and starts again each month: `2027.1.0` is the first of January 2027, and `2027.1.1` the second. The month has no zero in front, because `package.json` does not take it.

It says when it was made, not how much it changes. If an update asks for something to be done, the notes of the release begin with it, under **BREAKING CHANGES**.

The first ones, up to `0.3.0`, were numbered in another way. Any with a year is newer than them. `scripts/next-version.mjs` works out the next one.

## Before each release

Always, before merging the pull request of the release:

1. Read what is new in its notes, and go through the README and `docs/` with the web open. Correct what is no longer so, and write what is missing.
2. Look at the pictures of the README and of the documentation. Take again those that no longer look like the web:

   ```sh
   npm run figures                    # all of them
   npm run figures -- plan walk       # only these
   ```

   It needs Playwright, and ffmpeg for the animations. They are always of the example houses, never of a real home.
3. [Write its news](#the-news).
4. Look at every new picture, and merge all this into `main` before the release. The website is published with what is in the release, so what comes later is not seen until the next one.

A new picture goes in `scripts/figures.mjs`, so that it can be taken again.

## The news

Each release with something to tell has an entry in [What's new](news/index.md), in plain words, for those who use the web and not only for those who install it. An AI can draft it from the notes in the pull request of the release.

1. The entry is a file in `docs/news/` with the number of the version, such as `2027-1-0.md`, and at its top a title, the version, the date and one sentence. If updating asks for something to be done, say it first. Put the main changes, with pictures, and not every one: the link to the whole list is added by itself, as are the list of entries and the feed.
2. `server/news.json` has what the web tells each person the first time they come in after the update: the version of the entry and up to five changes, one sentence each. It replaces that of the release before. Its texts go in every file of `locales/`, as any other, and those of the release before are taken out.
3. Check the version and the date against those of the pull request of the release: the number changes with the month.

If a release has nothing to tell, leave both as they are: nobody is told anything. Whoever skips several versions sees only the last news, with a link to those before.

## Titles of commits and pull requests

They follow [Conventional Commits](https://www.conventionalcommits.org/): `type: description`, with an optional scope, such as `fix(garage): the gate opens fully`. It is checked in each pull request.

| Type | For | Release |
|---|---|---|
| `feat` | Something new in the web or the container | Yes |
| `fix`, `perf`, `revert` | Something put right, made faster or undone | Yes |
| `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore` | What is not noticed when using the web | No |

A `!` before the colon, as in `feat!:`, is for changes that force people to do something when they update, or that lose saved designs. What is written after `BREAKING CHANGE:` in the message of the commit goes at the top of the notes: say there what has to be done.

## This website

It is in `docs/`, made with [VitePress](https://vitepress.dev). The pages are the same files that are read on GitHub.

```sh
npm ci                     # in the root, for the demo
cd docs && npm ci
npm run demo               # the sample house, without saving, for the link to work
npm run dev                # the website, while you write
npm run build              # as it is published, in site/: it fails if a link is broken
```

Each release publishes it in GitHub Pages, with the documentation of the last five versions. What is merged into `main` is seen with the next one. To publish again without a release, run **Actions → Pages → Run workflow**.

In a copy of the repository, nothing is published while it is private. When it is public, choose **GitHub Actions** once in **Settings → Pages → Source**.
