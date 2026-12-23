# Install

## Docker

```sh
git clone https://github.com/yayitazale/dollhaus.git
cd dollhaus
docker compose up -d --build
docker compose logs dollhaus
```

The logs show a code. Open <http://localhost:8080>, write it and create your user, who is the administrator. Until then, nobody else can.

Everything of yours is in the `data` folder: users, saved designs and your homes. To use another port, `PORT=9000 docker compose up -d`.

The address `http://` is not encrypted. Use it only inside your own network and do not open the port in the router. To get in from outside, use [Tailscale](tailscale.md) or a reverse proxy with HTTPS. The proxy has to send the `X-Forwarded-Proto` header, so that the session cookie only travels encrypted.

## Users, groups and homes

1. In **Menu → Houses and account → Administration → People**, click **Invite**: choose their homes or groups and send them the link. When they open it, they choose their own username and password. The link works once and expires after 7 days.
2. On the page of a home, you can give access to several people and groups at once, either to only view, or to view and save. Those who can only view can open the designs and try changes, but not save them.
3. A group gives the same homes to several people. Between what someone has and what their groups have, the greater permission wins.

A session lasts 90 days on each device. Changing a password closes it on the others.

If someone forgets theirs, their page has a button that creates a link, valid for 24 hours, to set another. If it is the administrator who forgets it:

```sh
docker compose exec dollhaus node server/password.mjs <username>
```

## Your homes on the server

Each folder in `data/houses` is a home, and its name is its address: `data/houses/flat` is at `/houses/flat/`. Use lowercase letters, numbers and hyphens.

```sh
cp -r my-houses/flat data/houses/
rm -r data/houses/flat/sources      # the plans and photos are not needed there
```

- Changes are seen when the page is reloaded; there is no need to restart.
- As soon as there is one of yours, the sample house is no longer shown.
- If a file is badly written, the web tells the administrator which one and why, and so do the logs. The other homes stay open.
- Do not change the `id` of furniture and rooms once there are saved designs: they use it.

You can also replace what all homes share, file by file. What you put in the data folder is no longer updated with new versions; delete it to go back.

| Folder | What for |
|---|---|
| `data/library` | `catalog.json` (furniture and pictures to add), `materials.json`, `palettes.json`, `finishes.json` (colours) |
| `data/locales` | Languages: see [Languages](languages.md) |

To start from what the image has: `docker compose cp dollhaus:/app/library/palettes.json data/library/` (create the folder first).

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

`latest` is always the last release. To stay on one, write its number instead.

Back up the data folder: it has everything. On Unraid it also has the identity of the machine in Tailscale.

## Settings

The image already has them right. They are for running `node server/server.mjs` on your own.

| Variable | What it is | By default |
|---|---|---|
| `PORT` | Port | `8080` |
| `DATA` | Data folder | `data` |
| `WEB` | The built web (`npx vite build --mode image`) | `dist` |
| `HOUSES`, `LIBRARY`, `LOCALES` | What comes with the program | `houses`, `library`, `locales` |
