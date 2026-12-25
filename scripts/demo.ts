/**
 * The service with made-up people, without Discord nor a token: npm run demo, then http://localhost:3007
 *   100000000000000001  plays, listens, stops… (changes every 12 seconds)
 *   100000000000000002  online, with nothing visible (private profile)
 *   100000000000000003  offline
 * With PRESENCE_LINK_SECRET and PRESENCE_LINK_URL, it also follows the choices kept by a NoryxBot running here.
 */
import type { Server } from 'node:http';
import { serve } from '@hono/node-server';
import { createApp } from '../src/app.js';
import { followChoices } from '../src/choices.js';
import { config } from '../src/config.js';
import { buildPresence, type ActivityInput } from '../src/snapshot.js';
import { attachPresenceSocket } from '../src/socket.js';
import { PresenceTracker } from '../src/tracker.js';

const tracker = new PresenceTracker();
const link = config.choices();
if (link) followChoices(link, tracker);
const show = (n: number, status: string, activities: ActivityInput[] = []) => {
  const id = `10000000000000000${n}`;
  tracker.join(id, 'demo', buildPresence({ id, username: `demo${n}`, globalName: `Demo ${n}`, avatar: null, bot: false }, { status, activities, clientStatus: { desktop: status } }));
};
const song = (name: string): ActivityInput => ({
  name: 'Spotify', type: 2, details: name, state: 'Artist A; Artist B', assets: { largeText: 'Album' }, timestamps: { start: Date.now() - 20_000, end: Date.now() + 160_000 },
});
const steps = [
  () => show(1, 'online', [song('First song')]),
  () => show(1, 'online', [song('Second song')]),
  () => show(1, 'online', []),
  () => show(1, 'dnd', [{ name: 'Minecraft', type: 0, details: 'Survival', timestamps: { start: Date.now() - 4_000_000 } }]),
];
let step = 0;
const next = () => steps[step++ % steps.length]!();
next();
show(2, 'online');
show(3, 'offline');
tracker.ready = true;
setInterval(next, 12_000);

const port = Number(process.env.PORT ?? 3007);
const server = serve({ fetch: createApp(tracker, process.env.PRESENCE_CLIENT_ID).fetch, port, hostname: '127.0.0.1' }, () => console.log(`http://localhost:${port}`));
attachPresenceSocket(server as Server, tracker);
