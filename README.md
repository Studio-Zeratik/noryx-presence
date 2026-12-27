# NoryxBot Presence

<p align="center">
  <img src=".github/media/banner.png" alt="NoryxBot Presence: your live Discord status on your website, GitHub profile or stream" width="100%">
</p>

[![CI](https://github.com/Studio-Zeratik/noryx-presence/actions/workflows/ci.yml/badge.svg)](https://github.com/Studio-Zeratik/noryx-presence/actions/workflows/ci.yml)
[![Licence: AGPL-3.0](https://img.shields.io/badge/licence-AGPL--3.0-c6f432)](LICENSE)
[![Service status](https://studiozeratik.com/api/status/badge.svg)](https://studiozeratik.com/status/)

**Your live Discord status on your website, in one line.** Online status, games, Spotify and custom
status, updated in real time. Free, no sign-up, no API key: your Discord account is enough.

By [Studio Zératik](https://studiozeratik.com), part of the [NoryxBot](https://noryxbot.com) family.
Hosted in Québec, Canada. Documentation: **[noryxbot.com/presence](https://noryxbot.com/presence/)** ·
Status: **[studiozeratik.com/status](https://studiozeratik.com/status/)**

```html
<img src="https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID/card.svg" alt="My Discord status" width="460" height="128">
```

## What it looks like

Examples with a made-up person, drawn by the service itself. Your card shows your name, your avatar and what
you are doing, and updates by itself.

| Card (dark, lime) | Card (light, blue) |
| --- | --- |
| <img src=".github/media/card.svg" alt="Card: online, playing Valorant for 1 hour 12" width="420"> | <img src=".github/media/card-light.svg" alt="Light card: listening to Midnight City by M83 on Spotify" width="420"> |
| **Spotify card** (`size=spotify`) | **Compact badge** (`size=compact`) |
| <img src=".github/media/spotify.svg" alt="Spotify card: Midnight City by M83, with the progress bar" width="420"> | <img src=".github/media/compact.svg" alt="Compact badge: playing Valorant" width="320"> |
| **Glass** (`theme=glass`, for streams) | **Midnight**, with your own colour (`theme=midnight&accent=ff8800`) |
| <img src=".github/media/glass.svg" alt="See-through card: listening to a song on Spotify" width="420"> | <img src=".github/media/midnight.svg" alt="Midnight card with an orange accent: playing Minecraft" width="420"> |

The same cards also come as PNG (`card.png`), as a live overlay for OBS, and inside the animated social banner.

---

## Why NoryxBot Presence

| | Usual presence APIs | NoryxBot Presence |
| --- | --- | --- |
| **Switching** | — | Same response format and live socket: change one address |
| **Ready-to-embed card** | Needs a separate tool | Built in: themes, accent colour, compact size, Spotify card, SVG or PNG, English or French |
| **Streaming** | — | A live overlay for OBS and other streaming software |
| **Images** | You build the addresses yourself | Ready-to-use avatar, game and album art URLs, plus display name and custom status |
| **Hosting** | Mostly the United States | Québec, Canada (Law 25) |
| **Privacy** | Varies | Memory only: nothing written to disk, no logs of who you are |
| **Reliability** | Rarely public | Checked every minute on a [public status page](https://studiozeratik.com/status/) |
| **Support** | English | English and French, by a real studio |
| **Price** | Free | Free, no sign-up or key: your Discord account is enough |

## Get started

1. **Join** the [NoryxBot](https://discord.gg/7mTwmWcfcc) or [Studio Zératik](https://discord.com/invite/asgZwmh9dT) Discord server.
   That turns it on. Leave both and tracking stops: your data is gone right away.
2. **Copy your Discord ID** (Discord settings → Advanced → Developer Mode, then right-click your name → Copy User ID).
3. **Use it**: open **[presence.noryxbot.com](https://presence.noryxbot.com)** to see your card live, choose its look and copy the line.
   Or read on for the card, the API and the live socket.

## The card

```html
<img src="https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID/card.svg?lang=en" alt="My Discord status" width="460" height="128">
```

Markdown (GitHub profile README):

```md
![My Discord status](https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID/card.svg)
```

| Option | Values | Default |
| --- | --- | --- |
| `lang` | `en`, `fr` | `en` |
| `theme` | `dark`, `light`, `midnight`, `glass` (see-through), `clear` (no background) | `dark` |
| `accent` | `lime`, `coral`, `blue`, `violet`, `pink`, `cyan`, or any colour as six characters (`ff8800`), adjusted when it would be unreadable | `lime` |
| `size` | `card`, `compact`, `spotify` (only the music, 460 × 112) | `card` |
| `hide` | any of `activity`, `spotify`, `elapsed`, `art`, `custom`, `hint` (the line that explains an empty card), comma-separated | — |
| `style` | `panel`: the theme, colour and hidden parts you saved on [your dashboard](https://app.noryxbot.com/#/presence) | — |

**Change it once, everywhere.** With `style=panel`, the card follows what you save on your NoryxBot dashboard, wherever you pasted it
(the overlay too, within seconds, without touching OBS). What the address itself says still wins, so one place can keep its own `theme`.

To see every look without an ID: `/v1/example/card.svg`, with the same options plus `show` (`game`, `spotify`, `custom`, `quiet`).

**Light and dark on GitHub.** The card can follow the reader's theme:

```html
<picture>
  <source media="(prefers-color-scheme: light)" srcset="https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID/card.svg?theme=light">
  <img src="https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID/card.svg" alt="My Discord status">
</picture>
```

### Something is missing from my card

[presence.noryxbot.com](https://presence.noryxbot.com) shows what Discord sends for your ID, line by line. The usual reasons:

- **Custom status**: since September 2026, Discord [leaves it out](https://docs.discord.com/developers/change-log) of what bots receive
  when your [profile privacy](https://support.discord.com/hc/articles/38859942749463) is "Friends Only" (or "Friends & Small Servers Only", in a server of more than 200 members).
  Discord doesn't tell bots that it did: the card can't know a hidden status from no status.
- **Games and Spotify**: not affected by that change, but they follow your [activity sharing](https://support.discord.com/hc/articles/7931156448919) settings, which are also set server by server.
  Sharing in one of the two servers is enough.
- **Everything**: offline and invisible look the same, and Discord then shares nothing else.

**PNG.** Some places refuse SVG images (forums, some site builders and chat apps). Use `card.png` instead of
`card.svg`, with the same options: the same card, drawn at twice its size so it stays sharp.

```html
<img src="https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID/card.png?size=spotify" alt="What I'm listening to" width="460" height="112">
```

## Overlay for OBS

A page with a transparent background that shows the card and redraws it the moment something changes
(a new song, a game that starts), with a short fade. With Spotify, the time and the bar keep moving by
themselves, second by second. In OBS (or Streamlabs), add a **Browser source** with this address, then set its width
(460 for the card, 340 for `compact`): the card fills it.

```text
https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID/overlay?size=spotify
```

It takes the same options as the card (`lang`, `theme`, `accent`, `size`, `hide`), plus `autohide=1`: the card steps aside while there
is nothing to show (no music with `size=spotify`), and comes back by itself. `theme=glass` and `theme=clear` let the game show through.
If the service restarts, the last card stays on screen.

For your music to show: link Spotify to Discord (Settings → Connections → Spotify, with "Display Spotify as your
status" on), keep your activity visible, and keep Discord open while you stream. No app to create and no key.
In invisible mode your music stays private and the card shows "Not listening to anything".

## Social banner for streams

A free animated banner for OBS (or Streamlabs) that shows your networks one after the other, on a transparent
background. Keep only what you want: a single network works, and so does Spotify alone. No account: everything is in the address, nothing is stored. Add it as a **Browser source**
(about 500 × 130).

```text
https://presence.noryxbot.com/v1/widgets/socials?twitch=YourName&youtube=YourName|Main channel&discord=Your server&every=20
```

| Option | Values |
| --- | --- |
| `twitch`, `kick`, `youtube`, `tiktok`, `instagram`, `x`, `facebook`, `discord`, `threads`, `bluesky`, `github`, `steam` | Your name on that network, in the order you want. Repeat one for several accounts. `Name\|Line` adds a small line under it. Up to 12. |
| `every` | Seconds before the next network, 5 to 300 (up to 5 minutes, default 20) |
| `lang` | `en` or `fr` |
| `id` | Optional: your Discord ID. The banner then also shows you live on Discord (status or game) and the song you're listening to on Spotify. |
| `live` | With `id`: `discord` or `spotify` to keep only one. Spotify alone makes a music widget that steps aside when nothing plays. |

The [banner builder](https://noryxbot.com/presence/#socials) on the site prepares the address. Brand icons come
from [Simple Icons](https://simpleicons.org) (CC0); brand names and logos belong to their owners.

## The API

```http
GET https://presence.noryxbot.com/v1/users/YOUR_DISCORD_ID
```

```json
{
  "success": true,
  "data": {
    "discord_user": { "id": "…", "username": "…", "display_name": "…", "avatar_url": "https://cdn.discordapp.com/…" },
    "discord_status": "online",
    "custom_status": { "text": "…", "emoji": { "name": "…" } },
    "activities": [ … ],
    "listening_to_spotify": true,
    "spotify": { "track_url": "https://open.spotify.com/track/…", "song": "…", "artist": "…", "album": "…", "album_art_url": "https://…", "timestamps": { … } },
    "active_on_discord_desktop": true,
    "active_on_discord_mobile": false,
    "active_on_discord_web": false,
    "updated_at": 1794240000000
  }
}
```

The response format is compatible with Lanyard's, so an existing integration keeps working when you
change the address. Someone who hasn't joined one of the servers gets a `404` with `user_not_monitored`. For a few seconds after a restart, someone not loaded yet gets a `503` with `starting`.

Cards always answer `200`, even to say that someone is not tracked, so the explanation shows everywhere. The `X-Presence` header
tells which it is: `active`, `quiet` (only the status), `not_tracked` or `starting`.

| Endpoint | Returns |
| --- | --- |
| `GET /v1/users/:id` | The person's presence |
| `GET /v1/users/:id/card.svg` | The embeddable card |
| `GET /v1/users/:id/card.png` | The same card as a PNG image |
| `GET /v1/users/:id/overlay` | Live overlay for OBS (transparent page) |
| `GET /v1/example/card.svg` | The card of a made-up person, to see the options |
| `GET /v1/widgets/socials` | Social banner for streams |
| `GET /v1` | Service information |
| `GET /v1/fonts/:file` | The font the overlays use (Poppins, OFL) |
| `GET /health` | `{ "ok": true, "ready": true, "tracked": 73 }`, for monitoring (`ready`: the members have been read) |
| `WS /socket` | Live updates |

## Real time (WebSocket)

```js
const ws = new WebSocket('wss://presence.noryxbot.com/socket');
let beat;
ws.onmessage = ({ data }) => {
  const { op, t, d } = JSON.parse(data);
  if (op === 1) {
    // Hello: subscribe, then send a heartbeat at the interval asked
    ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: 'YOUR_DISCORD_ID' } }));
    beat = setInterval(() => ws.send(JSON.stringify({ op: 3 })), d.heartbeat_interval);
  }
  if (t === 'INIT_STATE' || t === 'PRESENCE_UPDATE') console.log(d.discord_status, d.activities);
};
ws.onclose = () => clearInterval(beat);
```

| Direction | Message |
| --- | --- |
| server → client | `{ "op": 1, "d": { "heartbeat_interval": 30000 } }` (hello) |
| client → server | `{ "op": 2, "d": { "subscribe_to_id": "ID" } }` or `{ "subscribe_to_ids": ["ID", …] }` |
| server → client | `{ "op": 0, "t": "INIT_STATE", "d": … }`, then `PRESENCE_UPDATE` on every change |
| server → client | `{ "op": 0, "t": "PRESENCE_REMOVE", "d": { "user_id": "ID" } }` when someone stops being tracked |
| client → server | `{ "op": 3 }` heartbeat, at least every `heartbeat_interval` |
| client → server | `{ "op": 4, "d": { "unsubscribe_from_id": "ID" } }` |

Close codes: `4001` heartbeat timeout, `4002` invalid message, `4004` unknown op, `4006` invalid subscription, `4008` too many messages (more than 30 in 10 seconds). A 21st connection from the same address is refused with HTTP 429.
More in [`examples/`](examples/).

## Limits

- 180 requests per minute per address on the API.
- Up to 50 people per socket connection, and 20 connections per address.
- Open CORS (any website can call it), no cookies.

## Privacy

Only people who joined one of the two servers are tracked, by their own choice. What is kept: Discord ID,
username, display name, avatar, status, devices in use, activities, Spotify track and custom status.
**In memory only**: nothing is written to disk, and it is gone as soon as the person leaves both servers.

On [your NoryxBot dashboard](https://app.noryxbot.com/#/presence), you can hide your games, your music or your custom status
everywhere at once (API, socket, cards, overlays), or turn your presence off without leaving the server: to everyone, you are then the
same as someone who is not tracked. NoryxBot keeps these choices; this service reads them every ten seconds and holds them in memory.

Visitor addresses are used in memory for the rate limits, never stored. Full policy:
[noryxbot.com/bot/privacy](https://noryxbot.com/bot/privacy/).

## Run it yourself

The official service at `presence.noryxbot.com` is free to use. To run your own instance (under your own
name, see [TRADEMARKS.md](TRADEMARKS.md)), you need a Discord application with **Server Members Intent**
and **Presence Intent** turned on, invited to the servers that turn tracking on (permission: View
Channels). It leaves any other server it is added to.

**With Docker**

```bash
cp .env.example .env    # then fill in PRESENCE_BOT_TOKEN and PRESENCE_GUILD_IDS
docker build -t presence .
docker run -d --name presence --env-file .env -e HOST=0.0.0.0 -p 127.0.0.1:3007:3007 --restart unless-stopped presence
```

**With Node.js 24+**

```bash
npm install
cp .env.example .env    # then fill in PRESENCE_BOT_TOKEN and PRESENCE_GUILD_IDS
npm run dev             # http://localhost:3007/v1
npm run demo            # the same with made-up people, without Discord nor a token
npm test
npm run build && npm start
```

The home page can fill in people's Discord ID for them ("Continue with Discord"): add your address in the Discord Developer
Portal (OAuth2 → Redirects) and set `PRESENCE_CLIENT_ID`. The browser asks Discord directly; the service never sees that access.

The choices made on NoryxBot's dashboard (`style=panel`, hidden parts) need a private link with it (`PRESENCE_LINK_SECRET`, see
`src/choices.ts`). Without it, everyone has the defaults and everything else works.

Put it behind a reverse proxy with HTTPS: forward WebSocket upgrades on `/socket`, and always set
`CF-Connecting-IP` to the visitor's address (the rate limits use it), so nobody can choose their own.

## Contributing and security

Ideas and fixes are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security issue, please
don't open a public issue: see [SECURITY.md](SECURITY.md).

## Licence

The code is free software under the **GNU Affero General Public License v3.0** ([LICENSE](LICENSE)): you
can use, study, change and share it. If you run a changed version as a network service for others, you
must offer them its source code under the same licence. Using the public API or the card is not affected.

"NoryxBot", "NoryxBot Presence", "Studio Zératik" and their logos are trademarks of Studio Zératik inc.
and are not covered by the licence: see [TRADEMARKS.md](TRADEMARKS.md).

© 2026 Studio Zératik inc.
