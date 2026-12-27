# Dollhaus

Notes for AI assistants working in this repository.

- **To make or change somebody's home from a plan or photos, follow [docs/ai-guide.md](docs/ai-guide.md).** The home goes in `my-houses/<name>/`, which is not in git. Do not touch the code for that.
- **To change the program, follow [CONTRIBUTING.md](CONTRIBUTING.md).**
- Plans, photos and real homes are never committed, uploaded or used as pictures or textures.
- After changing data: `npm run check -- <name>`. After changing code: `npm test` and `npm run build`.
- Before merging the pull request of a release, always review the documentation and take again the pictures that no longer look like the web: see [Before each release](docs/releases.md#before-each-release).
- The version, `CHANGELOG.md` and `.release-please-manifest.json` are not changed by hand.
- Every issue has a type and at least one `area:` label, always: see [Issues](CONTRIBUTING.md#issues).
