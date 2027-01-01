# Install

## Docker

```sh
git clone https://github.com/yayitazale/dollhaus.git
cd dollhaus
docker compose up -d --build
docker compose logs dollhaus
```

The logs show a code. Open <http://localhost:8080>, write it and create your user, who is the administrator. Until then, nobody else can.

To let more people in, see [Users and homes](users.md).

Everything of yours is in the `data` folder: users, saved designs and your homes. To use another port, `PORT=9000 docker compose up -d`.

The address `http://` is not encrypted. Use it only inside your own network and do not open the port in the router. To get in from outside, use [Tailscale](tailscale.md) or a reverse proxy with HTTPS. The proxy has to send the `X-Forwarded-Proto` header, so that the session cookie only travels encrypted.

## Your homes on the server

Each folder in `data/houses` is a home, and its name is its address: `data/houses/flat` is at `/houses/flat/`. Use lowercase letters, numbers and hyphens.

```sh
cp -r my-houses/flat data/houses/
rm -r data/houses/flat/sources      # the plans and photos are not needed there
```

- Changes are seen when the page is reloaded; there is no need to restart.
- As soon as there is one of yours, the sample house is no longer shown.
- If a file is badly written, the web tells the administrator which one and why, and so do the logs. The other homes stay open.
- To delete a home, do it [in the administration](users.md#delete-a-home) and not by hand: that way its designs, links and permissions go with it, and it can be restored for 30 days. It waits in `data/deleted`.
- If it says that it cannot write in the folder, the folder is mounted as read-only or belongs to someone else. When it starts, the container takes the folders of the homes that belong to root: after copying one as root, restart it.
- Do not change the `id` of furniture and rooms once there are saved designs: they use it.

You can also replace what all homes share, file by file. What you put in the data folder is no longer updated with new versions; delete it to go back. The catalogue is different: your packs are added to it.

| Folder | What for |
|---|---|
| `data/library/packs` | Furniture and pictures to add: see [Your own catalogue](catalogue.md) |
| `data/library` | `materials.json`, `palettes.json`, `finishes.json` (colours) |
| `data/locales` | Languages: see [Languages](languages.md) |

To start from what the image has: `docker compose cp dollhaus:/app/library/finishes.json data/library/` (create the folder first).

## Unraid

One container, without Compose. In **Docker → Add Container**:

| Field | Value |
|---|---|
| Name | `dollhaus` |
| Repository | `ghcr.io/yayitazale/dollhaus:latest` |
| WebUI (advanced view) | `http://[IP]:[PORT:8080]/` |
| Network Type | `Bridge` |
| Privileged | Off |

With **Add another Path, Port, Variable, Label or Device**, add a **Path** (container `/data`, host `/mnt/user/appdata/dollhaus`, read/write) and a **Port** (container `8080`, host `8080` or any that is free, TCP).

There is no need to touch the permissions of the folder: the container starts as root, sets it up, and serves the web as a user without privileges.

To get in from outside, on Unraid 7 turn on **Use Tailscale** in the same page: hostname `dollhaus`, userspace networking enabled, **Tailscale Serve** in `Serve` (not `Funnel`, which publishes it on the internet) and Serve Port `8080`, the one of the container. Turn on MagicDNS and HTTPS certificates in Tailscale first. After applying, the logs show a link to authenticate.

## Update and back up

```sh
docker compose pull && docker compose up -d      # or, on Unraid, Force update
```

`latest` is always the last release. To stay on one, write its [number](releases.md#the-number-of-a-version) instead, such as `2027.1.0`.

Back up the data folder: it has everything. On Unraid it also has the identity of the machine in Tailscale.

### What is new

The first time each person comes in after an update, the web tells them the main changes, with a link to [What's new](news/index.md). It is shown once, whatever the device, until it is closed. Whoever creates their user afterwards, or comes with a view-only link, does not see it. What it says comes with the program, so it needs no connection.

### When there is a newer version

The number of the version is at the foot of the home page, of the administration and of the menu that the name of a home opens, at the top left. It opens what is new in that version, and next to it are its documentation and the source code.

When there is a newer one, administrators see it there, with what is new and its documentation. Nobody else is told, because they cannot update. It only tells: you update when you want to, as above.

To know it, the server asks for [a public file](https://yayitazale.github.io/dollhaus/versions.json) of this website, the list of versions. It asks when somebody who has logged in opens the web, at most every two hours; a server nobody opens never asks. It sends nothing about your server, your homes or your people, not even its version; as with any web, GitHub, where the website is, sees the address the request comes from. Without a connection nothing is said, and everything else works the same.

To turn it off, set the variable `UPDATE_CHECK_DISABLED` to `true`: with Compose, in a file called `.env` next to `compose.yaml`; on Unraid, with **Add another Path, Port, Variable, Label or Device**.

## Settings

The image already has them right. They are for running `node server/server.mjs` on your own.

| Variable | What it is | By default |
|---|---|---|
| `PORT` | Port | `8080` |
| `DATA` | Data folder | `data` |
| `WEB` | The built web (`npx vite build --mode image`) | `dist` |
| `HOUSES`, `LIBRARY`, `LOCALES` | What comes with the program | `houses`, `library`, `locales` |
| `UPDATE_CHECK_DISABLED` | `true` to not look whether there is [a newer version](#when-there-is-a-newer-version) | |
