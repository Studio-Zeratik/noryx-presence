/**
 * Public presence API (no sign-in). Same paths and shape as Lanyard:
 *
 *   GET /v1/users/:id            { success: true, data }, 404 user_not_monitored, or 503 starting (just restarted)
 *   GET /v1/users/:id/card.svg   Embeddable card (?lang=fr|en, see parseCardOptions for every option)
 *   GET /v1/users/:id/card.png   The same card as a PNG image, for places that refuse SVG
 *   GET /v1/users/:id/overlay    Live overlay for OBS and other streaming software (transparent background)
 *   GET /v1/example/card.svg     The card of a made-up person, to see the options (?show=game|spotify|custom|quiet)
 *   GET /v1/widgets/socials      Animated social banner for streams, set up in the address (see widgets/socials.ts)
 *   GET /v1/fonts/:file          The font the overlays use (Poppins, OFL)
 *   WS  /socket                  Live updates (see socket.ts)
 *
 * Open to every site (CORS *, no cookies), with a request limit per address.
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { rateLimit } from './rate-limit.js';
import { isQuiet, notTrackedCard, parseCardOptions, presenceCardWithin, type CardOptions } from './card.js';
import { renderCard } from './card-render.js';
import { EXAMPLES, examplePresence, type Example } from './example.js';
import { overlayPage } from './overlay.js';
import { svgToPng } from './png.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseSocialOptions, socialsPage } from './widgets/socials.js';

const FONT_DIR = fileURLToPath(new URL('../assets/fonts/', import.meta.url));
const FONT_FILES = ['Poppins-Bold.ttf', 'Poppins-SemiBold.ttf', 'Poppins-Regular.ttf'];
import type { PresenceTracker } from './tracker.js';

const SNOWFLAKE = /^\d{17,20}$/;
export const NOT_MONITORED = {
  success: false,
  error: { code: 'user_not_monitored', message: 'This user is not tracked by NoryxBot Presence. Join the NoryxBot or Studio Zératik Discord server to turn it on.' },
} as const;
export const STARTING = {
  success: false,
  error: { code: 'starting', message: 'NoryxBot Presence has just restarted and is still reading who it tracks. Try again in a few seconds.' },
} as const;

/** The live socket's address for a page's CSP: 'self' covers it in current browsers, it is spelled out for the older ones OBS may embed */
export function socketSources(c: { req: { header(name: string): string | undefined; url: string } }): string {
  const host = (c.req.header('host') ?? new URL(c.req.url).host).toLowerCase();
  return /^[a-z0-9.-]+(:[0-9]+)?$/.test(host) ? ` wss://${host} ws://${host}` : '';
}

/** How long a slow picture may hold back the card of a reader that asks again (the overlay) */
const PICTURE_PATIENCE_MS = 700;
const CARD_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'";

export function presenceRoutes(tracker: PresenceTracker) {
  const app = new Hono();
  app.use('*', cors({ origin: '*', allowMethods: ['GET'], exposeHeaders: ['X-Presence'], maxAge: 86_400 }));
  app.use('*', rateLimit(180));
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
  });

  app.get('/', (c) =>
    c.json({ name: 'NoryxBot Presence', by: 'Studio Zératik', tracked: tracker.size, docs: 'https://noryxbot.com/presence/', source: 'https://github.com/Studio-Zeratik/noryx-presence', licence: 'AGPL-3.0', endpoints: ['/v1/users/:id', '/v1/users/:id/card.svg', '/v1/users/:id/card.png', '/v1/users/:id/overlay', '/v1/example/card.svg', '/v1/widgets/socials', '/v1/fonts/:file', '/socket'] }),
  );

  app.get('/users/:id', (c) => {
    const id = c.req.param('id');
    if (!SNOWFLAKE.test(id)) return c.json({ success: false, error: { code: 'invalid_id', message: 'Not a Discord user ID' } }, 400);
    const data = tracker.get(id);
    c.header('Cache-Control', 'no-store');
    if (data) return c.json({ success: true, data });
    if (tracker.ready) return c.json(NOT_MONITORED, 404);
    c.header('Retry-After', '5');
    return c.json(STARTING, 503);
  });

  /**
   * The card for an id, as SVG text. `state` goes in the X-Presence header: active (something is going on), quiet (only
   * the status), not_tracked, or starting. A card is always an answer (200), even to say "not tracked": GitHub, forums
   * and chat apps replace any other answer with a broken image, and the explanation would never be read.
   */
  const cardFor = async (id: string, opts: CardOptions, patience?: number): Promise<{ svg: string; state: string; cache: string; key: string; late: boolean }> => {
    const data = SNOWFLAKE.test(id) ? tracker.get(id) : null;
    const state = data ? (isQuiet(data, opts) ? 'quiet' : 'active') : tracker.ready ? 'not_tracked' : 'starting';
    // A card with a song on it counts the seconds from the moment it was drawn: a copy kept 30 seconds would run late
    const cache = state === 'starting' ? 'no-store' : `public, max-age=${data?.spotify?.timestamps?.end ? 5 : 30}`;
    // What the picture shows: the same person, options and state give the same picture
    const key = [data ? id : state, data?.updated_at ?? 0, opts.lang, opts.theme, opts.accent, opts.size, [...opts.hide].sort().join(',')].join('|');
    const { svg, late } = data ? await presenceCardWithin(data, opts, patience) : { svg: notTrackedCard(opts, state === 'starting'), late: false };
    return { svg, state, cache: late ? 'no-store' : cache, key, late };
  };
  // Options: ?lang=en|fr&theme=dark|light|midnight|glass|clear&accent=lime|coral|blue|violet|pink|cyan|rrggbb&size=card|compact|spotify&hide=activity,spotify,elapsed,art,custom,hint&style=panel
  type Asked = { req: { query(name: string): string | undefined } };
  const optionsOf = (c: Asked) => parseCardOptions({ get: (name) => c.req.query(name) });
  /**
   * With style=panel, the look is the one the person saved on their dashboard, wherever the card was pasted. What the
   * address itself says still wins (theme, accent), and what it hides stays hidden too.
   */
  const followsPanel = (c: Asked) => c.req.query('style') === 'panel';
  const optionsFor = (c: Asked, id: string) => {
    const look = followsPanel(c) ? tracker.look(id) : null;
    if (!look) return optionsOf(c);
    return parseCardOptions({
      get: (name) => (name === 'hide' ? `${look.hide},${c.req.query('hide') ?? ''}` : (c.req.query(name) ?? (name === 'theme' ? look.theme : name === 'accent' ? look.accent : undefined))),
    });
  };
  /** The overlay asks for its card again and again: with style=panel, it says so, and follows the look as it changes */
  const PANEL_QUERY = ['style', 'lang', 'theme', 'accent', 'size', 'hide'];
  const panelQuery = (c: Asked) => new URLSearchParams(PANEL_QUERY.flatMap((k) => (c.req.query(k) === undefined ? [] : [[k, c.req.query(k)!]]))).toString();

  app.get('/users/:id/card.svg', async (c) => {
    // patient=0 (the overlay): a slow picture doesn't hold the card back, X-Picture says it is still on its way
    const { svg, state, cache, late } = await cardFor(c.req.param('id'), optionsFor(c, c.req.param('id')), c.req.query('patient') === '0' ? PICTURE_PATIENCE_MS : undefined);
    if (late) c.header('X-Picture', 'late');
    c.header('Content-Type', 'image/svg+xml; charset=utf-8');
    c.header('Cache-Control', cache);
    c.header('Content-Security-Policy', CARD_CSP);
    c.header('X-Presence', state);
    return c.body(svg);
  });

  app.get('/users/:id/card.png', async (c) => {
    const { svg, state, cache, key } = await cardFor(c.req.param('id'), { ...optionsFor(c, c.req.param('id')), still: true });
    c.header('Content-Type', 'image/png');
    c.header('Cache-Control', cache);
    c.header('X-Presence', state);
    return c.body(new Uint8Array(svgToPng(svg, 2, key)));
  });

  app.get('/example/card.svg', (c) => {
    const opts = optionsOf(c);
    const asked = c.req.query('show') as Example;
    const { presence, images } = examplePresence(EXAMPLES.includes(asked) ? asked : opts.size === 'spotify' ? 'spotify' : 'game', opts.lang);
    c.header('Content-Type', 'image/svg+xml; charset=utf-8');
    c.header('Cache-Control', 'public, max-age=60');
    c.header('Content-Security-Policy', CARD_CSP);
    return c.body(renderCard(presence, opts, { avatar: images.avatar, art: opts.hide.has('art') ? null : images.art }));
  });

  app.get('/users/:id/overlay', (c) => {
    const id = c.req.param('id');
    if (!SNOWFLAKE.test(id)) return c.text('Not a Discord user ID', 400);
    const { html, nonce } = overlayPage(optionsFor(c, id), id, c.req.query('autohide') === '1', undefined, followsPanel(c) ? panelQuery(c) : undefined);
    c.header('Cache-Control', 'no-store');
    c.header('Content-Security-Policy', `default-src 'none'; img-src data:; font-src 'self'; connect-src 'self'${socketSources(c)}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'`);
    return c.html(html);
  });

  app.get('/widgets/socials', (c) => {
    const { html, nonce } = socialsPage(parseSocialOptions(new URL(c.req.url).searchParams));
    c.header('Cache-Control', 'no-store');
    c.header(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; font-src 'self'; connect-src 'self'; img-src 'self' https://i.scdn.co; base-uri 'none'; form-action 'none'`,
    );
    return c.html(html);
  });

  app.get('/fonts/:file', async (c) => {
    const file = c.req.param('file');
    if (!FONT_FILES.includes(file)) return c.json({ success: false, error: { code: 'not_found', message: 'Not found' } }, 404);
    c.header('Content-Type', 'font/ttf');
    c.header('Cache-Control', 'public, max-age=31536000, immutable');
    return c.body(new Uint8Array(await readFile(FONT_DIR + file)));
  });

  return app;
}
