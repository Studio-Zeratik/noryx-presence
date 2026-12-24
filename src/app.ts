/** Everything the service answers over HTTP: the home page, its health and the public API. */
import { Hono } from 'hono';
import { homeLang, homePage } from './home.js';
import { presenceRoutes, socketSources } from './routes.js';
import type { PresenceTracker } from './tracker.js';

/** clientId: the Discord application "Continue with Discord" goes through; without it, the button is not there */
export function createApp(tracker: PresenceTracker, clientId?: string) {
  const app = new Hono();
  // People get a page, programs get the service information
  app.get('/', (c) => {
    c.header('Vary', 'Accept, Accept-Language');
    if (!c.req.header('accept')?.includes('text/html')) return c.redirect('/v1');
    const { html, nonce } = homePage(homeLang(c.req.query('lang'), c.req.header('accept-language')), clientId);
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
    c.header(
      'Content-Security-Policy',
      `default-src 'none'; img-src 'self' data:; font-src 'self'; connect-src 'self'${socketSources(c)}${clientId ? ' https://discord.com' : ''}; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    );
    return c.html(html);
  });
  app.get('/health', (c) => c.json({ ok: true, ready: tracker.ready, tracked: tracker.size }));
  app.route('/v1', presenceRoutes(tracker));
  app.notFound((c) => c.json({ success: false, error: { code: 'not_found', message: 'Not found' } }, 404));
  return app;
}
