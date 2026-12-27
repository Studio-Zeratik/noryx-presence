/**
 * Live overlay for streaming software (OBS, Streamlabs…): a page with a transparent background that shows the
 * card. Add it as a "Browser source"; the card fills the source's width.
 *
 * - The page listens to the live socket: the card is redrawn the moment the presence changes (a new song, a pause, a
 *   game that starts), without waiting for a slow cover: it joins the card when it is there. Between two changes the card moves by itself (the song's time and bar). A slow refresh stays as
 *   a safety net, and takes over when the socket cannot connect.
 * - A change fades in; a plain refresh of the same thing is swapped without any effect.
 * - ?autohide=1: the card steps aside while there is nothing to show, and comes back by itself.
 * - The service being away or restarting never shows on stream: the last good card stays.
 * - The card is drawn inside the page (not in an <img>), so it uses the service's own font on every computer.
 */
import { randomBytes } from 'node:crypto';
import { cardQuery, type CardOptions } from './card-render.js';

/** How often the overlay asks for a fresh card when nothing changed (the socket brings the changes at once) */
export const OVERLAY_REFRESH_MS = 30_000;
/** The same, while the socket is not connected */
export const OVERLAY_FALLBACK_MS = 5_000;
/** An answer that takes longer than this is given up, and asked again */
export const OVERLAY_TIMEOUT_MS = 20_000;

export function overlayPage(o: CardOptions, id: string, autohide = false, heartbeatMs = 30_000, query = cardQuery(o)): { html: string; nonce: string } {
  const nonce = randomBytes(16).toString('base64');
  const src = `card.svg?${query}`;
  const html = `<!doctype html>
<html lang="${o.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>NoryxBot Presence</title>
<style nonce="${nonce}">
@font-face { font-family: 'Poppins'; font-weight: 700 900; src: url('../../fonts/Poppins-Bold.ttf') format('truetype'); }
@font-face { font-family: 'Poppins'; font-weight: 600; src: url('../../fonts/Poppins-SemiBold.ttf') format('truetype'); }
@font-face { font-family: 'Poppins'; font-weight: 400; src: url('../../fonts/Poppins-Regular.ttf') format('truetype'); }
html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
#card { display: grid; opacity: 0; transform: translateY(8px); transition: opacity .45s ease, transform .55s cubic-bezier(.22,1,.36,1); }
#card.on { opacity: 1; transform: none; }
/* The old and the new card share the same place while one fades into the other */
#card > svg { grid-area: 1 / 1; display: block; width: 100%; height: auto; }
#card > svg.in { animation: in .4s ease both; }
#card > svg.out { animation: out .4s ease both; }
@keyframes in { from { opacity: 0; } }
@keyframes out { to { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { #card { transition: none; } #card > svg.in, #card > svg.out { animation-duration: .01s; } }
</style>
</head>
<body>
<div id="card"></div>
<script nonce="${nonce}">
(function () {
  var box = document.getElementById('card');
  var base = ${JSON.stringify(src)};
  var id = ${JSON.stringify(id)};
  var autohide = ${autohide ? 'true' : 'false'};
  var live = false;
  var last = 0;
  var pending = null;
  var round = 0;
  var drawn = 0;
  var waiting = 0;
  var shown = 0;
  var retries = 0;
  var look = '';

  function swap(text, fade) {
    // Discord sometimes says the same song again: without the parts that count, nothing changed, and nothing fades
    var seen = look;
    look = text.replace(/<g class="clock"[^]*?<\\/g>|<rect class="bar"[^]*?<\\/rect>/g, '');
    if (look === seen) fade = false;
    // Each card gets its own names for its gradients and masks: two cards share the page during the fade
    var mine = 'c' + (++shown) + '-';
    var doc = new DOMParser().parseFromString(text.replace(/( id="|url\\(#)/g, '$1' + mine), 'image/svg+xml');
    if (doc.documentElement.nodeName !== 'svg') return;
    var next = document.importNode(doc.documentElement, true);
    var old = [].slice.call(box.children);
    if (fade && old.length) {
      next.setAttribute('class', 'in');
      old.forEach(function (x) { x.setAttribute('class', 'out'); });
      setTimeout(function () { old.forEach(function (x) { x.remove(); }); }, 420);
    } else {
      old.forEach(function (x) { x.remove(); });
    }
    box.appendChild(next);
  }

  function draw(changed) {
    var mine = ++round;
    var stop = window.AbortController ? new AbortController() : null;
    var limit = setTimeout(function () { if (stop) stop.abort(); }, ${OVERLAY_TIMEOUT_MS});
    last = Date.now();
    waiting++;
    fetch(base + '&patient=0&t=' + last, { cache: 'no-store', signal: stop ? stop.signal : undefined }).then(function (r) {
      var state = r.headers.get('x-presence');
      // An error or a restart: what is on screen stays there
      if (!r.ok || !state || state === 'starting') return null;
      return r.text().then(function (text) {
        // A newer answer is already on screen. Otherwise this one is shown, however slow the connection is
        if (mine < drawn) return;
        drawn = mine;
        var visible = !(autohide && state !== 'active');
        // On its way out, the card keeps showing what it showed
        if (visible) swap(text, changed && box.classList.contains('on'));
        box.classList.toggle('on', visible);
        // The cover was slow: the song is already on screen, and its picture joins it as soon as it is there
        if (r.headers.get('x-picture') !== 'late') retries = 0;
        else if (visible && retries++ < 8) setTimeout(function () { if (mine === round) draw(true); }, 800);
      });
    }).catch(function () {}).then(function () { clearTimeout(limit); waiting--; });
  }
  // Several changes in a row (Discord often sends two) make one redraw
  function soon() {
    clearTimeout(pending);
    pending = setTimeout(function () { draw(true); }, 150);
  }
  draw(false);
  setInterval(function () {
    // On a slow connection, the answer on its way is waited for
    if (waiting) return;
    if (Date.now() - last >= (live ? ${OVERLAY_REFRESH_MS} : ${OVERLAY_FALLBACK_MS})) draw(false);
  }, 1000);

  var wait = 1000;
  function connect() {
    var ws;
    var beat = null;
    var again = false;
    try {
      ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/socket');
    } catch (e) {
      return;
    }
    ws.onmessage = function (event) {
      var msg;
      try { msg = JSON.parse(event.data); } catch (e) { return; }
      if (msg.op === 1) {
        ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: id } }));
        beat = setInterval(function () { ws.send(JSON.stringify({ op: 3 })); }, Math.min(${heartbeatMs}, (msg.d && msg.d.heartbeat_interval) || ${heartbeatMs}) * 0.8);
        again = wait > 1000;
        live = true;
        wait = 1000;
      } else if (msg.op === 0 && (msg.t !== 'INIT_STATE' || again)) {
        // After a cut, what changed meanwhile is drawn right away
        again = false;
        soon();
      }
    };
    ws.onclose = function () {
      live = false;
      clearInterval(beat);
      setTimeout(connect, wait);
      wait = Math.min(wait * 2, 60000);
    };
    ws.onerror = function () { ws.close(); };
  }
  if (window.WebSocket) connect();
})();
</script>
</body>
</html>`;
  return { html, nonce };
}
