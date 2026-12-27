import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { getRequestListener } from '@hono/node-server';
import { WebSocket } from 'ws';
import { createApp } from '../src/app.ts';
import { followChoices, readChoices, type Choices } from '../src/choices.ts';
import { buildPresence } from '../src/snapshot.ts';
import { attachPresenceSocket } from '../src/socket.ts';
import { PresenceTracker } from '../src/tracker.ts';

const ID = '100000000000000001';
const USER = { id: ID, username: 'testuser', globalName: 'Test User', avatar: null, bot: false };
const GUILD = '1556972010754678807';
const busy = {
  status: 'online',
  activities: [
    { name: 'Spotify', type: 2, details: 'Secret song', state: 'Artist' },
    { name: 'Apple Music', type: 2, details: 'Other song' },
    { name: 'Secret game', type: 0 },
    { name: 'Custom Status', type: 4, state: 'Secret words' },
  ],
};
const none = { off: false, games: false, music: false, status: false };
const plain = { theme: 'dark', accent: 'lime', hide: '' };
const choice = (hidden: Partial<Choices['hidden']>, look: Partial<Choices['look']> = {}) => new Map([[ID, { look: { ...plain, ...look }, hidden: { ...none, ...hidden } }]]);
const tracked = () => {
  const t = new PresenceTracker();
  t.join(ID, GUILD, buildPresence(USER, busy));
  t.ready = true;
  return t;
};
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), 'waited too long');
};

test('what is hidden is gone everywhere: API, card, PNG and overlay', async () => {
  const t = tracked();
  const app = createApp(t);
  const text = async (path: string) => (await app.request(`/v1/users/${ID}${path}`)).text();
  assert.match(await text(''), /Secret song.*Other song.*Secret game.*Secret words/);
  assert.match(await text('/card.svg'), /Secret song/);
  const png = Buffer.from(await (await app.request(`/v1/users/${ID}/card.png`)).arrayBuffer());

  t.setChoices(choice({ music: true }));
  assert.doesNotMatch(await text(''), /song|Spotify/);
  assert.equal(t.get(ID)?.listening_to_spotify, false);
  assert.match(await text('/card.svg'), /Secret game/);
  assert.ok(!png.equals(Buffer.from(await (await app.request(`/v1/users/${ID}/card.png`)).arrayBuffer())), 'the picture drawn before never comes back');

  t.setChoices(choice({ music: true, games: true }));
  assert.match(await text('/card.svg'), /Secret words/);
  t.setChoices(choice({ music: true, games: true, status: true }));
  assert.doesNotMatch(await text(''), /Secret|Other song/);
  assert.equal(t.get(ID)?.discord_status, 'online');

  // A change of something hidden says nothing to anyone
  let updates = 0;
  t.on('update', () => updates++);
  t.set(ID, GUILD, buildPresence(USER, { ...busy, activities: [{ name: 'Another secret', type: 0 }] }));
  assert.equal(updates, 0);
  t.setChoices(new Map());
  assert.match(await text(''), /Another secret/);
});

test('presence turned off: the same as someone not tracked, live, and back at once', async () => {
  const t = tracked();
  const app = createApp(t);
  const events: string[] = [];
  t.on('remove', () => events.push('remove'));
  t.on('update', () => events.push('update'));
  t.setChoices(choice({ off: true }));
  const res = await app.request(`/v1/users/${ID}`);
  assert.deepEqual([res.status, ((await res.json()) as { error: { code: string } }).error.code], [404, 'user_not_monitored']);
  assert.equal((await app.request(`/v1/users/${ID}/card.svg`)).headers.get('x-presence'), 'not_tracked');
  t.set(ID, GUILD, buildPresence(USER, busy, 5));
  assert.equal(t.get(ID), null, 'what they do next stays hidden');
  t.setChoices(choice({ off: true }, { theme: 'light' }));
  assert.deepEqual(events, ['remove'], 'said once');
  t.setChoices(new Map());
  assert.deepEqual(events, ['remove', 'update']);
  assert.ok(t.get(ID));
});

test('someone who hid is never shown before their choices are known', async () => {
  const t = new PresenceTracker();
  t.waitForChoices();
  let shown = 0;
  t.on('update', () => shown++);
  t.join(ID, GUILD, buildPresence(USER, busy));
  t.ready = true;
  assert.equal(t.ready, false);
  assert.equal(shown, 0);
  assert.equal((await createApp(t).request(`/v1/users/${ID}`)).status, 503);
  t.setChoices(choice({ off: true }));
  assert.equal(t.ready, true);
  assert.equal(shown, 0);
  assert.equal(t.get(ID), null);
});

test('style=panel: the saved look, on the card and the overlay; the address still wins; other cards never change', async () => {
  const t = tracked();
  const app = createApp(t);
  const get = async (query: string, page = 'card.svg') => (await app.request(`/v1/users/${ID}/${page}?${query}`)).text();
  const before = await get('lang=fr');
  assert.equal(await get('style=panel&lang=fr'), before, 'nothing saved: the defaults');
  t.setChoices(choice({}, { theme: 'light', accent: '#FF8800', hide: 'elapsed,art' }));
  assert.equal(await get('lang=fr'), before);
  assert.equal(await get('style=panel&lang=fr'), await get('lang=fr&theme=light&accent=ff8800&hide=elapsed,art'));
  assert.equal(await get('style=panel&theme=midnight&hide=spotify'), await get('theme=midnight&accent=ff8800&hide=spotify,elapsed,art'));
  assert.equal(await get('style=panel&theme=dark'), await get('accent=ff8800&hide=elapsed,art'), 'even a default, when the address says it');
  // The overlay keeps asking for the saved look, and nothing from the address gets out of its place
  const page = await get('style=panel&size=compact&theme=%3C/script%3E%3Cscript%3Ealert(1)//&other=1', 'overlay');
  assert.match(page, /card\.svg\?style=panel&theme=%3C%2Fscript%3E[^"]*&size=compact"/);
  assert.doesNotMatch(page, /alert\(1\)\/\/<|<script>alert/);
  assert.match(await get('size=compact', 'overlay'), /card\.svg\?lang=en&size=compact"/);
});

test('the live socket follows a choice at once', async () => {
  const t = tracked();
  const server = createServer(getRequestListener(createApp(t).fetch));
  const socket = attachPresenceSocket(server, t);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const ws = new WebSocket(`ws://127.0.0.1:${(server.address() as AddressInfo).port}/socket`);
  const got: { t?: string; d: { activities?: { name: string }[] } }[] = [];
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.op === 1) ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: ID } }));
    else got.push(m);
  });
  try {
    await until(() => got.length === 1);
    t.setChoices(choice({ games: true, music: true }));
    t.setChoices(choice({ games: true, music: true }, { theme: 'light' }));
    t.setChoices(choice({ off: true }));
    t.setChoices(new Map());
    await until(() => got.length === 5);
    assert.deepEqual(got.map((m) => m.t), ['INIT_STATE', 'PRESENCE_UPDATE', 'PRESENCE_UPDATE', 'PRESENCE_REMOVE', 'PRESENCE_UPDATE']);
    assert.deepEqual(got[1]!.d.activities!.map((a) => a.name), ['Custom Status']);
  } finally {
    ws.terminate();
    socket.close();
    server.close();
  }
});

test('reading the choices: secret sent, changes only, and the last ones stay when NoryxBot is away or answers badly', async () => {
  const wire = (hidden: object) => ({ people: { [ID]: { look: { theme: 'dark', accent: 'lime', without: ['art'] }, hidden } } });
  let status = 500;
  let body: unknown = {};
  let etag = '"1"';
  const seen: (string | undefined)[] = [];
  const server = createServer((req, res) => {
    assert.equal(req.headers.authorization, `Bearer ${'s'.repeat(32)}`);
    seen.push(req.headers['if-none-match'] as string | undefined);
    if (status === 200 && req.headers['if-none-match'] === etag) return void res.writeHead(304).end();
    res.writeHead(status, { ETag: etag, 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const t = new PresenceTracker();
  const follow = followChoices({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/x`, secret: 's'.repeat(32) }, t, { every: 10, first: 10 });
  const more = async () => {
    const n = seen.length;
    await until(() => seen.length > n + 2);
  };
  try {
    t.join(ID, GUILD, buildPresence(USER, busy));
    t.ready = true;
    await more();
    assert.equal(t.ready, false, 'no answer yet: nobody is shown');
    body = wire({ ...none, off: true });
    status = 200;
    await until(() => t.ready);
    assert.equal(t.get(ID), null);
    assert.equal(t.look(ID)?.hide, 'art');
    await more();
    assert.equal(seen.at(-1), '"1"');
    for (const [s, b] of [[500, {}], [200, { people: { [ID]: { look: {}, hidden: { off: 'no' } } } }], [200, []]] as const) {
      [status, body, etag] = [s, b, '"2"'];
      await more();
      assert.equal(t.get(ID), null, 'still hidden');
    }
    [status, body, etag] = [200, { people: {} }, '"3"'];
    await until(() => t.get(ID) !== null);
  } finally {
    follow.stop();
    server.close();
  }
  assert.throws(() => readChoices({ people: { nobody: {} } }));
});
