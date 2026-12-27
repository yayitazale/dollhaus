# Releases

The image is published only with a release. Merging a pull request into `main` publishes nothing.

1. With the first `feat` or `fix` that reaches `main`, [release-please](https://github.com/googleapis/release-please) opens a pull request titled `chore(main): release X.Y.Z`, with the version and the notes. It keeps it up to date with each change.
2. Before merging it, [review the documentation](#before-each-release).
3. Merging it creates the tag, the release and then the image, as `X.Y.Z` and `latest`. The image is tried before it is published: if something fails, `latest` stays on the previous one.

Do not change by hand the version in `package.json`, `CHANGELOG.md` or `.release-please-manifest.json`.

Once per repository, in **Settings → Actions → General**, tick **Allow GitHub Actions to create and approve pull requests**.

## Before each release

Always, before merging the pull request of the release:

1. Read what is new in its notes, and go through the README and `docs/` with the web open. Correct what is no longer so, and write what is missing.
2. Look at the pictures of the README and of the documentation. Take again those that no longer look like the web:

   ```sh
   npm run figures                    # all of them
   npm run figures -- plan walk       # only these
   ```

   It needs Playwright, and ffmpeg for the animations. They are always of the example houses, never of a real home.
3. Look at every new picture, and merge all this into `main` before the release. The website is published with what is in the release, so what comes later is not seen until the next one.

A new picture goes in `scripts/figures.mjs`, so that it can be taken again.

## Titles of commits and pull requests

They follow [Conventional Commits](https://www.conventionalcommits.org/): `type: description`, with an optional scope, such as `fix(garage): the gate opens fully`. It is checked in each pull request.

| Type | For | Version |
|---|---|---|
| `feat` | Something new in the web or the container | Second figure |
| `fix`, `perf`, `revert` | Something put right, made faster or undone | Third figure |
| `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore` | What is not noticed when using the web | No release |

A `!` before the colon, as in `feat!:`, is for changes that force people to do something when they update, or that lose saved designs. It raises the first figure, or the second while the version is 0.x.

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
