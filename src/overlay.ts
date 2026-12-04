/**
 * Live overlay for streaming software (OBS, Streamlabs…): a page with a transparent background that shows the
 * card, without flickering (the next image is loaded before it replaces the current one). Add it as a "Browser
 * source"; the card fills the source's width.
 *
 * The page listens to the live socket: the card is redrawn the moment the presence changes (a new song, a pause, a
 * game that starts). Between two changes the card moves by itself (the song's time and bar). A slow refresh stays as
 * a safety net, and takes over when the socket cannot connect.
 */
import { randomBytes } from 'node:crypto';
import { cardQuery, type CardOptions } from './card-render.js';

/** How often the overlay asks for a fresh card when nothing changed (the socket brings the changes at once) */
export const OVERLAY_REFRESH_MS = 30_000;
/** The same, while the socket is not connected */
export const OVERLAY_FALLBACK_MS = 5_000;

export function overlayPage(o: CardOptions, id: string, heartbeatMs = 30_000): { html: string; nonce: string } {
  const nonce = randomBytes(16).toString('base64');
  const src = `card.svg?${cardQuery(o)}`;
  const html = `<!doctype html>
<html lang="${o.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>NoryxBot Presence</title>
<style nonce="${nonce}">
html, body { margin: 0; padding: 0; background: transparent; overflow: hidden; }
img { display: block; width: 100%; height: auto; }
</style>
</head>
<body>
<img id="card" src="${src}" alt="">
<script nonce="${nonce}">
(function () {
  var card = document.getElementById('card');
  var base = ${JSON.stringify(src)};
  var id = ${JSON.stringify(id)};
  var live = false;
  var last = 0;
  var pending = null;
  function draw() {
    last = Date.now();
    var next = new Image();
    next.onload = function () { card.src = next.src; };
    next.src = base + '&t=' + last;
  }
  // Several changes in a row (Discord often sends two) make one redraw
  function soon() {
    clearTimeout(pending);
    pending = setTimeout(draw, 150);
  }
  setInterval(function () {
    if (Date.now() - last >= (live ? ${OVERLAY_REFRESH_MS} : ${OVERLAY_FALLBACK_MS})) draw();
  }, 1000);

  var wait = 1000;
  function connect() {
    var ws;
    var beat = null;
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
        live = true;
        wait = 1000;
      } else if (msg.op === 0 && msg.t !== 'INIT_STATE') {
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
