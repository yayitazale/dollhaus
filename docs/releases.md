# Releases

The image is published only with a release. Merging a pull request into `main` publishes nothing.

1. With the first `feat` or `fix` that reaches `main`, [release-please](https://github.com/googleapis/release-please) opens a pull request titled `chore(main): release X.Y.Z`, with the version and the notes. It keeps it up to date with each change.
2. Merging it creates the tag, the release and then the image, as `X.Y.Z` and `latest`. The image is tried before it is published: if something fails, `latest` stays on the previous one.

Do not change by hand the version in `package.json`, `CHANGELOG.md` or `.release-please-manifest.json`.

Once per repository, in **Settings → Actions → General**, tick **Allow GitHub Actions to create and approve pull requests**.

## Titles of commits and pull requests

They follow [Conventional Commits](https://www.conventionalcommits.org/): `type: description`, with an optional scope, such as `fix(garage): the gate opens fully`. It is checked in each pull request.

| Type | For | Version |
|---|---|---|
| `feat` | Something new in the web or the container | Second figure |
| `fix`, `perf`, `revert` | Something put right, made faster or undone | Third figure |
| `docs`, `style`, `refactor`, `test`, `build`, `ci`, `chore` | What is not noticed when using the web | No release |

A `!` before the colon, as in `feat!:`, is for changes that force people to do something when they update, or that lose saved designs. It raises the first figure, or the second while the version is 0.x.
