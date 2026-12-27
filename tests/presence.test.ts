import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { getRequestListener } from '@hono/node-server';
import { WebSocket } from 'ws';
import { activityLine, escapeXml, notTrackedCard, presenceCard } from '../src/card.ts';
import { presenceRoutes } from '../src/routes.ts';
import { buildPresence, samePresence } from '../src/snapshot.ts';
import { attachPresenceSocket } from '../src/socket.ts';
import { PresenceTracker } from '../src/tracker.ts';

const USER = { id: '100000000000000001', username: 'testuser', globalName: 'Test User', avatar: null, bot: false };
const OTHER = '100000000000000002';
const NORYX = '1556972010754678807';
const STUDIO = '1463195333692752010';

const spotify = {
  status: 'online',
  clientStatus: { desktop: 'online' },
  activities: [
    { name: 'Spotify', type: 2, details: 'Song', state: 'Artist A; Artist B', syncId: 'track123', assets: { largeImage: 'spotify:ab67', largeText: 'Album' }, timestamps: { start: 1, end: 2 } },
    { name: 'Custom Status', type: 4, state: 'En live ce soir', emoji: { name: '🎮' } },
  ],
};

test('snapshot follows the Lanyard shape', () => {
  const p = buildPresence(USER, spotify, 42);
  assert.equal(p.discord_status, 'online');
  assert.equal(p.discord_user.display_name, 'Test User');
  assert.match(p.discord_user.avatar_url, /^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/\d\.png$/);
  assert.equal(p.active_on_discord_desktop, true);
  assert.equal(p.listening_to_spotify, true);
  assert.deepEqual(p.spotify, { track_id: 'track123',
    track_url: null, song: 'Song', artist: 'Artist A; Artist B', album: 'Album', album_art_url: 'https://i.scdn.co/image/ab67', timestamps: { start: 1, end: 2 } });
  assert.equal(p.custom_status?.text, 'En live ce soir');
  assert.equal(p.activities.length, 2);
});

test('no presence means offline', () => {
  const p = buildPresence(USER, null);
  assert.equal(p.discord_status, 'offline');
  assert.equal(p.spotify, null);
  assert.deepEqual(p.activities, []);
});

test('opt-in: tracked while in NoryxBot or Studio, deleted after leaving both', () => {
  const t = new PresenceTracker();
  const removed: string[] = [];
  t.on('remove', (id) => removed.push(id));
  t.join(USER.id, NORYX, buildPresence(USER, spotify));
  t.join(USER.id, STUDIO, buildPresence(USER, spotify));
  assert.ok(t.get(USER.id));
  t.leave(USER.id, NORYX);
  assert.ok(t.get(USER.id), 'still in the Studio server');
  t.leave(USER.id, STUDIO);
  assert.equal(t.get(USER.id), null);
  assert.deepEqual(removed, [USER.id]);
});

test('presence of people who never joined is ignored', () => {
  const t = new PresenceTracker();
  t.set(OTHER, NORYX, buildPresence({ ...USER, id: OTHER }, spotify));
  assert.equal(t.get(OTHER), null);
});

test('identical presence does not send an update', () => {
  const t = new PresenceTracker();
  let updates = 0;
  t.on('update', () => updates++);
  t.join(USER.id, NORYX, buildPresence(USER, spotify, 1));
  t.set(USER.id, NORYX, buildPresence(USER, spotify, 2));
  assert.equal(updates, 1);
  assert.ok(samePresence(buildPresence(USER, spotify, 1), buildPresence(USER, spotify, 2)));
});

test('API: tracked, not tracked, invalid id, open CORS', async () => {
  const t = new PresenceTracker();
  t.join(USER.id, NORYX, buildPresence(USER, spotify));
  t.ready = true;
  const app = presenceRoutes(t);
  const ok = await app.request(`/users/${USER.id}`, { headers: { Origin: 'https://example.com' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), '*');
  const body = (await ok.json()) as { success: boolean; data: { discord_user: { id: string } } };
  assert.equal(body.success, true);
  assert.equal(body.data.discord_user.id, USER.id);
  const missing = await app.request(`/users/${OTHER}`);
  assert.equal(missing.status, 404);
  assert.equal(((await missing.json()) as { error: { code: string } }).error.code, 'user_not_monitored');
  assert.equal((await app.request('/users/abc')).status, 400);
});

test('card escapes names and texts', async () => {
  const evil = buildPresence({ ...USER, globalName: '<script>alert(1)</script>' }, { status: 'dnd', activities: [{ name: 'Game "&" <b>', type: 0 }] });
  const svg = await presenceCard(evil, 'fr');
  assert.doesNotMatch(svg, /<script>/);
  assert.match(svg, /&lt;script&gt;/);
  assert.match(svg, /Ne pas déranger/);
  assert.equal(escapeXml(`<>&'"`), '&lt;&gt;&amp;&apos;&quot;');
  assert.match(notTrackedCard('en'), /Presence not tracked/);
});

test('activity line: Spotify first, then games, then custom status', () => {
  assert.equal(activityLine(buildPresence(USER, spotify), 'fr'), 'Écoute Song · Artist A, Artist B');
  assert.equal(activityLine(buildPresence(USER, { status: 'online', activities: [{ name: 'Minecraft', type: 0 }] }), 'en'), 'Playing Minecraft');
  assert.equal(activityLine(buildPresence(USER, { status: 'online', activities: [] }), 'en'), 'Nothing going on');
});

test('WebSocket: hello, INIT_STATE, live PRESENCE_UPDATE and REMOVE', async () => {
  const t = new PresenceTracker();
  t.join(USER.id, NORYX, buildPresence(USER, spotify));
  const server = createServer(getRequestListener(() => new Response('ok')));
  const sock = attachPresenceSocket(server, t);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  const ws = new WebSocket(`ws://127.0.0.1:${port}/socket`);
  const messages: { op: number; t?: string; d: any }[] = [];
  const next = () => new Promise<(typeof messages)[number]>((resolve) => ws.once('message', (m) => resolve(JSON.parse(String(m)))));

  const hello = await next();
  assert.equal(hello.op, 1);
  assert.ok(hello.d.heartbeat_interval > 0);

  ws.send(JSON.stringify({ op: 2, d: { subscribe_to_ids: [USER.id, OTHER] } }));
  const init = await next();
  assert.equal(init.t, 'INIT_STATE');
  assert.deepEqual(Object.keys(init.d), [USER.id], 'only tracked people are sent');

  const update = next();
  t.set(USER.id, NORYX, buildPresence(USER, { status: 'idle', activities: [] }));
  const u = await update;
  assert.equal(u.t, 'PRESENCE_UPDATE');
  assert.equal(u.d.discord_status, 'idle');

  const removal = next();
  t.leave(USER.id, NORYX);
  assert.deepEqual((await removal).d, { user_id: USER.id });

  const closed = new Promise<number>((r) => ws.once('close', (code) => r(code)));
  ws.send(JSON.stringify({ op: 2, d: { subscribe_to_ids: Array.from({ length: 51 }, (_, i) => String(100000000000000000n + BigInt(i))) } }));
  assert.equal(await closed, 4006, 'more than 50 people is refused');

  sock.close();
  await new Promise<void>((r) => server.close(() => r()));
});

test('card options: theme, accent, compact size and hidden parts', async () => {
  const { parseCardOptions } = await import('../src/card.ts');
  const q = (s: string) => parseCardOptions(new URLSearchParams(s));
  const d = q('');
  assert.deepEqual([d.lang, d.theme, d.accent, d.size, d.hide.size], ['en', 'dark', 'lime', 'card', 0]);
  const o = q('lang=en&theme=light&accent=blue&size=compact&hide=spotify,art,nope');
  assert.deepEqual([o.lang, o.theme, o.accent, o.size, [...o.hide]], ['en', 'light', 'blue', 'compact', ['spotify', 'art']]);
  assert.equal(q('theme=<x>&accent=red').theme, 'dark', 'unknown values fall back to the defaults');

  const p = buildPresence(USER, spotify);
  const light = await presenceCard(p, q('theme=light'));
  assert.match(light, /#FAFAF7/);
  const compact = await presenceCard(p, q('size=compact&lang=en'));
  assert.match(compact, /width="340" height="64"/);
  const hidden = await presenceCard(p, q('hide=spotify'));
  assert.doesNotMatch(hidden, /Song/);
  const nothing = await presenceCard(p, q('hide=activity'));
  assert.doesNotMatch(nothing, /Song|Nothing going on/);
  assert.match(notTrackedCard(q('size=compact')), /width="340"/);
});

test('Spotify card: the song with its progress, or a calm message when nothing plays', async () => {
  const { parseCardOptions } = await import('../src/card.ts');
  const q = (s: string) => parseCardOptions(new URLSearchParams(s));
  assert.equal(q('size=spotify').size, 'spotify');
  const playing = buildPresence(USER, { ...spotify, activities: [{ ...spotify.activities[0]!, timestamps: { start: Date.now() - 65_000, end: Date.now() + 120_000 } }] });
  const svg = await presenceCard(playing, q('size=spotify&lang=fr'));
  assert.match(svg, /width="460" height="112"/);
  assert.match(svg, /EN ÉCOUTE SUR SPOTIFY/);
  assert.match(svg, /Song/);
  assert.match(svg, /Artist A, Artist B/);
  assert.match(svg, />1:0[45]</, 'elapsed time');
  const quiet = await presenceCard(buildPresence(USER, { status: 'idle', activities: [] }), q('size=spotify&lang=en'));
  assert.match(quiet, /Not listening to anything/);
  assert.match(quiet, /Idle/);
  assert.doesNotMatch(await presenceCard(playing, q('size=spotify&hide=elapsed')), />1:0[45]</);
});

test('Spotify card: the album, and a time and a bar that keep moving by themselves until the song ends', async () => {
  const { parseCardOptions } = await import('../src/card.ts');
  const { renderCard } = await import('../src/card-render.ts');
  const o = parseCardOptions(new URLSearchParams('size=spotify&lang=en'));
  const now = 1_000_000_000_000;
  const song = (album: string | null, start: number, end: number) => ({
    discord_user: { display_name: 'Test', avatar_url: '' }, discord_status: 'online' as const, custom_status: null, activities: [],
    spotify: { song: 'Song', artist: 'Artist A; Artist B', album, album_art_url: null, timestamps: { start, end } },
  });
  // 1 min 05.4 s played of 3 min 05: the next second starts 0.6 s later, the last one is 3:05
  const svg = renderCard(song('Album', now - 65_400, now + 119_600), o, { avatar: null, art: null }, now);
  assert.match(svg, /Artist A, Artist B · Album/);
  assert.ok(svg.includes('>1:05<set attributeName="visibility" to="hidden" begin="0.60s"/>'), 'the time drawn first hides when its second is over');
  assert.ok(svg.includes('visibility="hidden">1:06<set attributeName="visibility" to="visible" begin="0.60s" dur="1s"/>'));
  assert.ok(svg.includes('visibility="hidden">3:05<set attributeName="visibility" to="visible" begin="119.60s"/>'), 'the last second stays');
  assert.doesNotMatch(svg, />3:06</);
  assert.match(svg, /<animate attributeName="width" from="[0-9.]+" to="324" dur="119[.]60s" fill="freeze"/);
  // A single named after its song: the album adds nothing
  assert.doesNotMatch(renderCard(song('song ', now - 1000, now + 5000), o, { avatar: null, art: null }, now), /·/);
  // A song that is over: nothing left to count
  assert.doesNotMatch(renderCard(song(null, now - 9000, now - 1000), o, { avatar: null, art: null }, now), /<set |<animate /);
  // A very long track counts 15 minutes ahead, not hours
  const long = renderCard(song(null, now, now + 3 * 3_600_000), o, { avatar: null, art: null }, now);
  assert.equal(long.match(/<set /g)!.length, 901);
  // The full card's bar moves too
  assert.match(renderCard(song(null, now - 1000, now + 5000), { ...o, size: 'card' }, { avatar: null, art: null }, now), /<animate attributeName="width"/);
});

test('cards are kept 30 seconds by browsers, 5 when a song is counting on them', async () => {
  const t = new PresenceTracker();
  t.join(USER.id, NORYX, buildPresence(USER, { status: 'online', activities: [{ name: 'Minecraft', type: 0 }] }));
  const app = presenceRoutes(t);
  assert.equal((await app.request(`/users/${USER.id}/card.svg`)).headers.get('cache-control'), 'public, max-age=30');
  t.set(USER.id, NORYX, buildPresence(USER, { ...spotify, activities: [{ ...spotify.activities[0]!, timestamps: { start: Date.now() - 1000, end: Date.now() + 60_000 } }] }));
  assert.equal((await app.request(`/users/${USER.id}/card.svg?size=spotify`)).headers.get('cache-control'), 'public, max-age=5');
});

test('PNG card: a real PNG image, also for people who are not tracked', async () => {
  const t = new PresenceTracker();
  t.join(USER.id, NORYX, buildPresence(USER, { status: 'online', activities: [{ name: 'Minecraft', type: 0 }] }));
  const app = presenceRoutes(t);
  const ok = await app.request(`/users/${USER.id}/card.png?lang=fr`);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'image/png');
  const png = new Uint8Array(await ok.arrayBuffer());
  assert.deepEqual([...png.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.equal(new DataView(png.buffer).getUint32(16), 920, 'drawn at twice the card width');
  const missing = await app.request(`/users/${OTHER}/card.png`);
  assert.equal(missing.status, 200, 'an image that explains, never a broken one');
  assert.deepEqual([...new Uint8Array(await missing.arrayBuffer()).subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test('overlay: transparent page that redraws the card, locked down by its own CSP', async () => {
  const app = presenceRoutes(new PresenceTracker());
  const res = await app.request(`/users/${USER.id}/overlay?size=spotify&lang=fr&accent=blue`);
  assert.equal(res.status, 200);
  const csp = res.headers.get('content-security-policy') ?? '';
  const nonce = csp.match(/'nonce-([^']+)'/)?.[1];
  assert.ok(nonce, 'scripts and styles need the nonce');
  assert.match(csp, /default-src 'none'/);
  const html = await res.text();
  assert.match(html, /background: transparent/);
  assert.match(html, /card\.svg\?lang=fr&amp;accent=blue&amp;size=spotify|card\.svg\?lang=fr&accent=blue&size=spotify/);
  assert.ok(html.includes(`nonce="${nonce}"`));
  // It listens to the live socket for that person only, and the CSP lets it reach this host's socket and nothing else
  assert.match(html, /subscribe_to_id: id/);
  assert.ok(html.includes(`var id = "${USER.id}";`));
  assert.match(csp, /connect-src 'self' wss:[/][/][a-z0-9.:-]+ ws:[/][/][a-z0-9.:-]+;/);
  assert.equal((await app.request('/users/abc/overlay')).status, 400);
});

test('PNG: emoji the font cannot draw are left out, the rest of the name stays', async () => {
  const { withoutEmoji } = await import('../src/png.ts');
  assert.equal(withoutEmoji('<text>Test User 🌑</text>'), '<text>Test User</text>');
  assert.equal(withoutEmoji('<text>Zoé ❤️ 🇨🇦</text>'), '<text>Zoé</text>');
  assert.equal(withoutEmoji('<image href="data:image/png;base64,AAAA"/>'), '<image href="data:image/png;base64,AAAA"/>');
});

test('social banner: networks in the address order, repeated accounts, a line under the name, limits', async () => {
  const { parseSocialOptions, MAX_ENTRIES } = await import('../src/widgets/socials.ts');
  const o = parseSocialOptions(new URLSearchParams('youtube=Main|Chaîne principale&twitch=YourName&youtube=Replays&nope=x&every=12&lang=fr&id=123'));
  assert.deepEqual(o.entries.map((e) => [e.network, e.handle, e.line]), [['youtube', 'Main', 'Chaîne principale'], ['twitch', 'YourName', null], ['youtube', 'Replays', null]]);
  assert.equal(o.every, 12);
  assert.equal(o.lang, 'fr');
  assert.equal(o.id, null, 'an ID that is not a Discord ID is ignored');
  assert.equal(parseSocialOptions(new URLSearchParams('')).every, 20, '20 s by default');
  assert.equal(parseSocialOptions(new URLSearchParams('every=2')).every, 20, 'too fast falls back to the default');
  assert.equal(parseSocialOptions(new URLSearchParams('every=300')).every, 300, 'up to 5 minutes');
  assert.equal(parseSocialOptions(new URLSearchParams('every=301')).every, 20, 'longer than 5 minutes falls back to the default');
  const many = parseSocialOptions(new URLSearchParams(Array.from({ length: 20 }, (_, i) => ['x', `n${i}`])));
  assert.equal(many.entries.length, MAX_ENTRIES);
  assert.equal(parseSocialOptions(new URLSearchParams(`x=${'a'.repeat(80)}`)).entries[0]!.handle.length, 40);
});

test('social banner page: texts from the address never become HTML, own CSP, fonts served from the service', async () => {
  const app = presenceRoutes(new PresenceTracker());
  const res = await app.request('/widgets/socials?twitch=%3C/script%3E%3Cscript%3Ealert(1)%3C/script%3E&discord=Le%20QG&lang=fr&id=100000000000000001');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.doesNotMatch(html, /<\/script><script>alert/);
  assert.match(html, /\u003c\/script>/);
  assert.match(html, /"name":"Twitch"/);
  assert.match(html, /"name":"Spotify"/, 'with an ID, the Spotify icon comes along for the song slide');
  const csp = res.headers.get('content-security-policy') ?? '';
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src 'self'/);
  const font = await app.request('/fonts/Poppins-Bold.ttf');
  assert.equal(font.status, 200);
  assert.equal(font.headers.get('content-type'), 'font/ttf');
  assert.equal((await app.request('/fonts/secret.env')).status, 404);
  const empty = await (await app.request('/widgets/socials?lang=fr')).text();
  assert.match(empty, /noryxbot\.com\/fr\/presence/);
});

test('social banner: every part works alone (one network, Spotify only, Discord only)', async () => {
  const { parseSocialOptions, socialsPage } = await import('../src/widgets/socials.ts');
  const q = (s: string) => parseSocialOptions(new URLSearchParams(s));
  assert.deepEqual(q('id=100000000000000001').live, ['discord', 'spotify'], 'both by default');
  const spotifyOnly = q('id=100000000000000001&live=spotify');
  assert.deepEqual([spotifyOnly.entries.length, spotifyOnly.live], [0, ['spotify']]);
  const html = socialsPage(spotifyOnly).html;
  assert.match(html, /"live":\["spotify"\]/);
  assert.match(html, /"name":"Spotify"/);
  assert.doesNotMatch(html, /"name":"Discord"/, 'only the icons in use are sent');
  assert.deepEqual(q('youtube=YourName').entries.map((e) => e.network), ['youtube']);
  assert.deepEqual(q('id=100000000000000001&live=discord').live, ['discord']);
});

test('a wide or long name is cut by what it takes on the card, never in the middle of a character', async () => {
  const { clip } = await import('../src/card-render.ts');
  assert.equal(clip('yukomifps', 24), 'yukomifps');
  assert.ok([...clip('W'.repeat(24), 24)].length < 18, 'capitals take more room');
  assert.ok([...clip('日本語'.repeat(8), 24)].length <= 13, 'wide characters count double');
  const cut = clip('😀'.repeat(30), 10);
  assert.ok(!cut.includes('�') && cut.endsWith('…'));
  assert.equal(escapeXml('a\u0000b\u0008c'), 'abc');
});

test('the Spotify card of someone who is not tracked keeps the Spotify size', () => {
  const svg = notTrackedCard({ lang: 'en', theme: 'dark', accent: 'lime', size: 'spotify', hide: new Set() });
  assert.match(svg, /width="460"/);
  assert.match(svg, /height="112"/);
});

test('reading a server again removes whoever left meanwhile', async () => {
  const { PresenceTracker } = await import('../src/tracker.ts');
  const { buildPresence } = await import('../src/snapshot.ts');
  const tracker = new PresenceTracker();
  const person = (id: string) => buildPresence({ id, username: `u${id}`, globalName: null, avatar: null, bot: false }, null);
  tracker.join('111111111111111111', 'g1', person('111111111111111111'));
  tracker.join('222222222222222222', 'g1', person('222222222222222222'));
  tracker.join('222222222222222222', 'g2', person('222222222222222222'));
  tracker.join('333333333333333333', 'g1', person('333333333333333333'));
  const removed: string[] = [];
  tracker.on('remove', (id) => removed.push(id));
  tracker.syncGuild('g1', new Set(['111111111111111111']));
  assert.deepEqual(removed, ['333333333333333333']);
  assert.ok(tracker.get('222222222222222222'), 'still in another allowed server');
  assert.equal(tracker.get('333333333333333333'), null);
});

test('the live socket survives anything a client sends', async () => {
  const { createServer } = await import('node:http');
  const { WebSocket } = await import('ws');
  const { connect } = await import('node:net');
  const { attachPresenceSocket } = await import('../src/socket.ts');
  const { PresenceTracker } = await import('../src/tracker.ts');
  const server = createServer();
  const live = attachPresenceSocket(server, new PresenceTracker());
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const closedWith = (payload: string) =>
    new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/socket`);
      ws.on('open', () => ws.send(payload));
      ws.on('close', (code) => resolve(code));
      ws.on('error', reject);
    });
  try {
    assert.equal(await closedWith('null'), 4002);
    assert.equal(await closedWith('[]'), 4002);
    assert.equal(await closedWith('{"op":2,"d":null}'), 4002);
    assert.equal(await closedWith('{"op":2,"d":{"subscribe_to_ids":[]}}'), 4006);
    // An upgrade for another address, or one that can't be read, is closed right away
    for (const target of ['/other', '//']) {
      const answer = await new Promise<string>((resolve, reject) => {
        const s = connect(port, '127.0.0.1', () => s.write(`GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n`));
        let got = '';
        s.on('data', (d) => (got += d));
        s.on('close', () => resolve(got));
        s.on('error', reject);
      });
      assert.match(answer, /^HTTP\/1\.1 404/);
    }
    // Too many messages in a row
    const flood = await new Promise<number>((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/socket`);
      ws.on('open', () => {
        for (let i = 0; i < 40; i++) ws.send('{"op":3}');
      });
      ws.on('close', (code) => resolve(code));
      ws.on('error', reject);
    });
    assert.equal(flood, 4008);
  } finally {
    live.close();
    await new Promise((r) => server.close(r));
  }
});

const person = (over: object = {}) => buildPresence(USER, { status: 'online', activities: [], ...over });
const CUSTOM = { name: 'Custom Status', type: 4, state: 'Hello' };
const GAME = { name: 'Minecraft', type: 0 };

test('two servers that show different things: what one hides is taken from the other, and nothing outlives it', () => {
  const t = new PresenceTracker();
  let updates = 0;
  t.on('update', () => updates++);
  t.join(USER.id, NORYX, person({ activities: [CUSTOM, GAME] }));
  // Studio's server: Discord leaves the custom status out, and activity sharing is off there
  t.join(USER.id, STUDIO, person());
  assert.equal(t.get(USER.id)!.custom_status?.text, 'Hello');
  assert.ok(t.get(USER.id)!.activities.some((a) => a.name === 'Minecraft'));
  assert.equal(updates, 1, 'nothing changed for whoever looks at the card');
  // A new game replaces the old one, whichever server says it first
  t.set(USER.id, STUDIO, person({ activities: [{ name: 'Rust', type: 0 }] }));
  assert.deepEqual(t.get(USER.id)!.activities.map((a) => a.name), ['Custom Status', 'Rust']);
  // Music from the other server comes with everything that describes it
  t.set(USER.id, STUDIO, person());
  t.set(USER.id, NORYX, person({ activities: spotify.activities }));
  t.set(USER.id, STUDIO, person());
  assert.equal(t.get(USER.id)!.spotify?.song, 'Song');
  assert.equal(t.get(USER.id)!.listening_to_spotify, true);
  // Going offline hides everything at once
  t.set(USER.id, STUDIO, person({ status: 'offline' }));
  assert.equal(t.get(USER.id)!.spotify, null);
  t.set(USER.id, STUDIO, person());
  assert.ok(t.get(USER.id)!.custom_status);
  // Leaving the server that showed it takes it away
  t.leave(USER.id, NORYX);
  assert.equal(t.get(USER.id)!.custom_status, null);
  assert.equal(t.get(USER.id)!.spotify, null);
});

test('a card with nothing to show says what it can mean, in both languages, and the line can be removed', async () => {
  const { isQuiet, parseCardOptions } = await import('../src/card.ts');
  const q = (s: string) => parseCardOptions(new URLSearchParams(s));
  assert.match(await presenceCard(person(), q('lang=fr')), /Rien en cours, ou masqué par les réglages Discord/);
  assert.match(await presenceCard(person(), q('lang=en')), /hidden in Discord settings/);
  assert.match(await presenceCard(person({ status: 'offline' }), q('lang=fr')), /en mode invisible/);
  assert.match(await presenceCard(person(), q('lang=fr&size=spotify')), /la musique est masquée dans Discord/);
  assert.doesNotMatch(await presenceCard(person(), q('lang=en&hide=hint')), /hidden in Discord/);
  assert.doesNotMatch(await presenceCard(person({ activities: [GAME] }), q('lang=en')), /hidden in Discord/);
  assert.equal(isQuiet(person(), q('')), true);
  assert.equal(isQuiet(person({ activities: [CUSTOM] }), q('')), false);
  assert.equal(isQuiet(person({ activities: [CUSTOM] }), q('size=spotify')), true);
});

test('just restarted: "starting" instead of "not tracked", and never kept by browsers', async () => {
  const t = new PresenceTracker();
  const app = presenceRoutes(t);
  const api = await app.request(`/users/${OTHER}`);
  assert.equal(api.status, 503);
  assert.equal(((await api.json()) as { error: { code: string } }).error.code, 'starting');
  const card = await app.request(`/users/${OTHER}/card.svg?lang=fr`);
  assert.equal(card.headers.get('x-presence'), 'starting');
  assert.equal(card.headers.get('cache-control'), 'no-store');
  assert.match(await card.text(), /Le service redémarre/);
  t.ready = true;
  const after = await app.request(`/users/${OTHER}/card.svg?lang=fr`);
  assert.equal(after.headers.get('x-presence'), 'not_tracked');
  assert.match(await after.text(), /Présence non suivie/);
});

test('themes and any accent colour: always valid, readable, and written back in the address', async () => {
  const { accentColor, cardQuery, parseCardOptions, THEMES } = await import('../src/card-render.ts');
  const q = (s: string) => parseCardOptions(new URLSearchParams(s));
  const app = presenceRoutes(new PresenceTracker());
  for (const theme of THEMES) {
    assert.equal(q(`theme=${theme}`).theme, theme);
    for (const size of ['card', 'compact', 'spotify']) {
      const res = await app.request(`/example/card.svg?theme=${theme}&size=${size}&accent=ff8800`);
      assert.equal(res.status, 200);
      assert.doesNotMatch(await res.text(), /undefined|NaN/);
    }
  }
  assert.equal(q('accent=ff8800').accent, '#FF8800');
  assert.equal(q('accent=%23ff8800').accent, '#FF8800');
  assert.equal(q('accent=ff88"0').accent, 'lime');
  assert.equal(cardQuery(q('accent=ff8800&theme=glass')), 'lang=en&theme=glass&accent=FF8800');
  assert.equal(accentColor('#FF8800', 'dark'), '#FF8800', 'a readable colour is kept as is');
  for (const c of ['#000000', '#FFFFFF', '#0000FF', '#FFFF00'] as const) for (const theme of THEMES) assert.match(accentColor(c, theme), /^#[0-9A-F]{6}$/);
  assert.notEqual(accentColor('#000000', 'dark'), '#000000');
  assert.notEqual(accentColor('#FFFFFF', 'light'), '#FFFFFF');
});

test('overlay: autohide only when asked', async () => {
  const app = presenceRoutes(new PresenceTracker());
  assert.match(await (await app.request(`/users/${USER.id}/overlay`)).text(), /var autohide = false/);
  assert.match(await (await app.request(`/users/${USER.id}/overlay?autohide=1`)).text(), /var autohide = true/);
});

test('home page: for people only, in their language, locked down by its own CSP', async () => {
  const { createApp } = await import('../src/app.ts');
  const { homeLang } = await import('../src/home.ts');
  const app = createApp(new PresenceTracker());
  assert.equal((await app.request('/')).headers.get('location'), '/v1', 'programs still get the service information');
  const res = await app.request('/', { headers: { accept: 'text/html,*/*', 'accept-language': 'fr-CA,fr;q=0.9,en;q=0.8' } });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /<html lang="fr-CA">/);
  const nonce = (res.headers.get('content-security-policy') ?? '').match(/script-src 'nonce-([^']+)'/)?.[1];
  assert.ok(nonce && html.includes(`<script nonce="${nonce}">`));
  assert.doesNotMatch(html, /@@nonce@@|undefined/);
  assert.equal(homeLang('en', 'fr'), 'en');
  assert.equal(homeLang(undefined, 'de,en;q=0.5,fr;q=0.7'), 'fr');
  assert.equal(homeLang(undefined, undefined), 'en');
});

test('home page: Discord only when it is set up', async () => {
  const { createApp } = await import('../src/app.ts');
  const page = async (clientId?: string) => {
    const res = await createApp(new PresenceTracker(), clientId).request('/', { headers: { accept: 'text/html' } });
    return { html: await res.text(), csp: res.headers.get('content-security-policy') ?? '' };
  };
  const off = await page();
  assert.doesNotMatch(off.html, /id="discord"|discordReturn\(env/);
  assert.doesNotMatch(off.csp, /discord\.com/);
  const on = await page('123456789012345678');
  assert.match(on.html, /id="discord"/);
  assert.match(on.csp, /connect-src [^;]*https:\/\/discord\.com/);
});

test('coming back from Discord: only the answer asked for, once, and the address is cleaned', async () => {
  const { DISCORD_RETURN } = await import('../src/home.ts');
  const run = new Function(`return ${DISCORD_RETURN}`)();
  const back = async (hash: string, asked: unknown, answer: unknown = { id: USER.id }, ok = true, lang = 'fr') => {
    const log: string[] = [];
    let stored: string | null = asked ? JSON.stringify(asked) : null;
    const env = {
      location: { hash, replace: (u: string) => log.push(`goto ${u}`) },
      sessionStorage: { getItem: () => stored, removeItem: () => (stored = null) },
      history: { replaceState: (_: unknown, __: string, u: string) => log.push(`clean ${u}`) },
      fetch: async (url: string, o: { headers: { Authorization: string } }) => (log.push(`${url} ${o.headers.Authorization}`), { ok, json: async () => answer }),
    };
    run(env, lang, (id: string) => log.push(`id ${id}`), () => log.push('fail'));
    await new Promise((r) => setTimeout(r, 5));
    return log;
  };
  const me = 'https://discord.com/api/v10/users/@me Bearer tok';
  const asked = { state: 'abc', lang: 'fr' };
  assert.deepEqual(await back('', asked), [], 'an ordinary visit');
  assert.deepEqual(await back('#access_token=tok&state=abc', asked), ['clean /?lang=fr', me, `id ${USER.id}`]);
  assert.deepEqual(await back('#access_token=tok&state=other', asked), ['clean /?lang=fr', 'fail'], 'not the one asked for');
  assert.deepEqual(await back('#access_token=tok&state=abc', null), ['clean /?lang=fr', 'fail'], 'nothing was asked');
  assert.deepEqual(await back('#error=access_denied&state=abc', asked), ['clean /?lang=fr'], 'cancelled');
  assert.deepEqual(await back('#access_token=tok&state=abc', asked, {}, false), ['clean /?lang=fr', me, 'fail']);
  assert.deepEqual(await back('#access_token=tok&state=abc', asked, { id: '<b>' }), ['clean /?lang=fr', me, 'fail']);
  assert.deepEqual(await back('#access_token=tok&state=abc', asked, undefined, true, 'en'), ['goto /?lang=fr#access_token=tok&state=abc'], 'back in the right language first');
});

test('overlay on a slow connection: a late answer is still shown, and never over a newer one', async () => {
  const vm = await import('node:vm');
  const { overlayPage } = await import('../src/overlay.ts');
  const { parseCardOptions } = await import('../src/card.ts');
  const script = overlayPage(parseCardOptions(new URLSearchParams('')), USER.id).html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)![1]!;
  const shown: string[] = [];
  const asked: ((text: string) => void)[] = [];
  let now = 1_000_000;
  let tick = () => {};
  let socket: { onmessage?: (e: { data: string }) => void } = {};
  const box = { children: [], appendChild: (x: { text: string }) => shown.push(x.text), classList: { contains: () => false, toggle: () => {} } };
  const context: Record<string, unknown> = {
    document: { getElementById: () => box, importNode: (x: unknown) => x },
    DOMParser: class { parseFromString(text: string) { return { documentElement: { nodeName: 'svg', text } }; } },
    fetch: () => new Promise((resolve) => asked.push((text) => resolve({ ok: true, headers: { get: () => 'active' }, text: async () => text }))),
    Date: { now: () => now },
    setInterval: (f: () => void) => { tick = f; return 0; },
    // Only the short wait before a redraw runs here, not the 20-second limit
    setTimeout: (f: () => void, ms: number) => { if (ms === 150) f(); return 0; },
    clearTimeout: () => {}, clearInterval: () => {},
    location: { protocol: 'https:', host: 'x' },
    WebSocket: class { constructor() { socket = this as typeof socket; } },
    AbortController,
  };
  context.window = context;
  vm.runInNewContext(script, context);
  const settle = () => new Promise((r) => setImmediate(r));
  for (let i = 0; i < 12; i++) { now += 1000; tick(); }
  assert.equal(asked.length, 1, 'the answer on its way is waited for, not asked again');
  asked[0]!('first');
  await settle();
  assert.deepEqual(shown, ['first'], '12 seconds late, and still shown');
  now += 6000;
  tick();
  assert.equal(asked.length, 2, 'then the refresh goes on');
  // The presence changes while the refresh is on its way: the newer answer arrives first and stays
  socket.onmessage!({ data: JSON.stringify({ op: 0, t: 'PRESENCE_UPDATE', d: {} }) });
  assert.equal(asked.length, 3, 'a change never waits');
  asked[2]!('newest');
  await settle();
  asked[1]!('old');
  await settle();
  assert.deepEqual(shown, ['first', 'newest']);
});

test('long titles use all the room there is, and never more', async () => {
  const { fit, textWidth, renderCard } = await import('../src/card-render.ts');
  const { parseCardOptions } = await import('../src/card.ts');
  assert.equal(fit('Souldia · Ad Vitam Aeternam (Pour toujours)', 324, 12), 'Souldia · Ad Vitam Aeternam (Pour toujours)', 'it was cut although it fits');
  for (const text of ['W'.repeat(80), 'i'.repeat(200), 'é'.repeat(80), '日本語'.repeat(30), '😀'.repeat(40)]) {
    const cut = fit(text, 324, 16, 'bold');
    assert.ok(cut.endsWith('…') && !cut.includes('\uFFFD') && textWidth(cut, 16, 'bold') <= 324, cut);
    assert.ok(textWidth(cut, 16, 'bold') > 290, 'the room is used');
  }
  assert.equal(textWidth('é', 100), textWidth('e', 100));
  const p = (song: string) => ({ discord_user: { display_name: 'T', avatar_url: '' }, discord_status: 'online' as const, custom_status: null, activities: [], spotify: { song, artist: 'A; B', album: null, album_art_url: null, timestamps: null } });
  const draw = (song: string, q: string) => renderCard(p(song), parseCardOptions(new URLSearchParams(q)), { avatar: null, art: null });
  assert.match(draw('Short', 'size=spotify'), /font-size="16" font-weight="800"[^>]*>Short</);
  assert.match(draw('Bohemian Rhapsody - Remastered 2011 Version', 'size=spotify'), /font-size="1[345]" font-weight="800"[^>]*>Bohemian Rhapsody - Remastered 2011 Version</);
  assert.match(draw('Short', 'size=card'), />Short<\/tspan><tspan>&#160;· A, B</);
});

test('the song has a link to its page, except a file played from the computer', () => {
  const link = (syncId?: string) => buildPresence(USER, { status: 'online', activities: [{ name: 'Spotify', type: 2, details: 'S', state: 'A', syncId }] }).spotify!.track_url;
  assert.equal(link('5wd8lk4IpsqJomwYuzpCCy'), 'https://open.spotify.com/track/5wd8lk4IpsqJomwYuzpCCy');
  assert.equal(link(), null);
  assert.equal(link('../evil'), null);
});

test('a slow cover never holds the overlay back; an image waits for it; the lighter cover is the one fetched', async () => {
  const real = globalThis.fetch;
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(String(url));
    if (String(url).startsWith('https://i.scdn.co/')) await new Promise((r) => setTimeout(r, 1_100));
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } });
  }) as typeof fetch;
  try {
    const t = new PresenceTracker();
    t.join(USER.id, NORYX, buildPresence(USER, { status: 'online', activities: [{ name: 'Spotify', type: 2, details: 'Slow', state: 'A', assets: { largeImage: 'spotify:ab67616d0000b273slowslow' }, timestamps: { start: Date.now() - 1000, end: Date.now() + 60_000 } }] }));
    const app = presenceRoutes(t);
    const began = Date.now();
    const [first, image] = await Promise.all([app.request(`/users/${USER.id}/card.svg?size=spotify&patient=0`).then((r) => ({ r, ms: Date.now() - began })), app.request(`/users/${USER.id}/card.svg?size=spotify`)]);
    assert.ok(first.ms < 1_050, `${first.ms} ms`);
    assert.equal(first.r.headers.get('x-picture'), 'late');
    assert.equal(first.r.headers.get('cache-control'), 'no-store');
    assert.match(await first.r.text(), />Slow</);
    assert.equal(image.headers.get('x-picture'), null);
    assert.match(await image.text(), /<image /);
    const again = await app.request(`/users/${USER.id}/card.svg?size=spotify&patient=0`);
    assert.equal(again.headers.get('x-picture'), null);
    assert.match(await again.text(), /<image /);
    assert.deepEqual(asked.filter((u) => u.includes('scdn')), ['https://i.scdn.co/image/ab67616d00001e02slowslow'], 'fetched once, in 300 px');
  } finally {
    globalThis.fetch = real;
  }
});
