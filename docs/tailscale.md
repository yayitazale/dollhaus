# Reaching it from outside with Tailscale

A second container connects Dollhaus to [Tailscale](https://tailscale.com) as a machine of its own. You can share your homes without giving access to the computer they run on. No port is opened and nothing is published on the internet, and the connection is encrypted.

On Unraid there is no need for this file: see [Install](install.md#unraid).

## Start it

1. In [DNS](https://login.tailscale.com/admin/dns), turn on MagicDNS and **HTTPS Certificates**. The name of the machine and that of your network are written in a public register of certificates; the web is not.
2. In [Keys](https://login.tailscale.com/admin/settings/keys), create a one-off key, without tags.
3. In the folder of the repository:

   ```sh
   cp .env.example .env          # and paste the key
   docker compose -f compose.tailscale.yaml up -d
   ```

4. Open `https://dollhaus.<your-network>.ts.net`. The first time it takes a few seconds to get its certificate. If it does not open, look at `docker compose -f compose.tailscale.yaml logs tailscale`.
5. In [Machines](https://login.tailscale.com/admin/machines), in the menu of `dollhaus`, choose **Disable key expiry**. The key in `.env` is no longer needed.

## Share it

In [Machines](https://login.tailscale.com/admin/machines), in `dollhaus`, click **Share** and send the invitation. Whoever accepts needs Tailscale and an account, and sees only that machine. Then [invite them in the web](users.md#invite-someone), from the `https://` address: the link carries the address you have open.

## Show it to someone without Tailscale

A [view-only link](users.md#show-a-home-without-a-user) needs no user, but whoever opens it has to reach your server. There are two ways:

- **Share the machine**, as above. The other person installs Tailscale and creates an account. Nothing is published.
- **[Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel)**, which publishes an address on the internet that anyone can open. Everything a link needs is under `/view`, so that path can be published on its own, on another port, without the log-in page or the administration. Do it only if you accept having something of yours on the internet.

Dollhaus never publishes anything by itself.
