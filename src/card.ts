/**
 * Embeddable presence card (SVG): works in an <img>, a GitHub README or any site.
 * The drawing itself is in card-render.ts (shared with noryxbot.com's card generator); this file fetches the images.
 * Images (avatar, album art, game art) are embedded as data, because an <img> SVG can't load outside images, and they
 * are only ever fetched from Discord's and Spotify's CDNs.
 */
import { cardImageUrls, renderCard, renderNotTracked, type CardOptions, type Lang } from './card-render.js';
import type { PresenceData } from './snapshot.js';

export { escapeXml, elapsed, isQuiet, parseCardOptions } from './card-render.js';
export type { CardOptions } from './card-render.js';

const defaults = (lang: Lang): CardOptions => ({ lang, theme: 'dark', accent: 'lime', size: 'card', hide: new Set() });
const options = (o: Lang | CardOptions): CardOptions => (typeof o === 'string' ? defaults(o) : o);

const T = {
  fr: { listening: 'Écoute', playing: 'Joue à', watching: 'Regarde', streaming: 'En live', competing: 'Participe à', nothing: 'Rien en cours' },
  en: { listening: 'Listening to', playing: 'Playing', watching: 'Watching', streaming: 'Streaming', competing: 'Competing in', nothing: 'Nothing going on' },
};

/** One line describing what the person is doing right now */
export function activityLine(p: PresenceData, lang: Lang): string {
  const t = T[lang];
  if (p.spotify) return `${t.listening} ${p.spotify.song}${p.spotify.artist ? ` · ${p.spotify.artist.replace(/;/g, ',')}` : ''}`;
  const a = p.activities.find((x) => x.type !== 4);
  if (a) {
    const verb = [t.playing, t.streaming, t.listening, t.watching, '', t.competing][a.type] || t.playing;
    return `${verb} ${a.name}${a.details ? ` · ${a.details}` : ''}`;
  }
  if (p.custom_status?.text) return `${p.custom_status.emoji?.name && !p.custom_status.emoji.id ? `${p.custom_status.emoji.name} ` : ''}${p.custom_status.text}`;
  return t.nothing;
}

const IMAGE_HOSTS = ['https://cdn.discordapp.com/', 'https://media.discordapp.net/', 'https://i.scdn.co/'];
/** A Spotify cover in 640 px → the same in 300 px: plenty for the card, and about four times lighter to send */
export const lighterCover = (url: string) => url.replace(/^(https:\/\/i\.scdn\.co\/image\/ab67616d0000)b273/, '$11e02');

const imageCache = new Map<string, { data: string; at: number }>();
/** The pictures kept never take more than this, however many there are */
const IMAGE_CACHE_BYTES = 64_000_000;
const IMAGE_CACHE_MS = 600_000;
let imageBytes = 0;

function forgetImage(url: string) {
  const old = imageCache.get(url);
  if (!old) return;
  imageBytes -= old.data.length;
  imageCache.delete(url);
}

function keepImage(url: string, data: string) {
  forgetImage(url);
  const now = Date.now();
  // The oldest are first: the ones past their time go, then as many as it takes to stay under the limits
  for (const [key, entry] of imageCache) {
    if (now - entry.at < IMAGE_CACHE_MS && imageBytes + data.length <= IMAGE_CACHE_BYTES && imageCache.size < 3_000) break;
    forgetImage(key);
  }
  imageCache.set(url, { data, at: now });
  imageBytes += data.length;
}

/** Images on their way: asked twice at once, an image is fetched once */
const onTheirWay = new Map<string, Promise<string | null>>();

/** An image as a data URI (cached 10 minutes). Only Discord's and Spotify's CDNs are ever fetched. */
export async function imageData(url: string | null | undefined): Promise<string | null> {
  if (!url || !IMAGE_HOSTS.some((h) => url.startsWith(h))) return null;
  const hit = imageCache.get(url);
  if (hit && Date.now() - hit.at < IMAGE_CACHE_MS) return hit.data;
  let job = onTheirWay.get(url);
  if (!job) {
    job = fetchImage(url).finally(() => onTheirWay.delete(url));
    onTheirWay.set(url, job);
  }
  return job;
}

async function fetchImage(url: string): Promise<string | null> {
  try {
    const src = url.startsWith('https://cdn.discordapp.com/avatars/') ? url.replace(/\.gif\?/, '.png?').replace(/size=\d+/, 'size=128') : url;
    const res = await fetch(src, { signal: AbortSignal.timeout(5_000) });
    const type = res.headers.get('content-type') ?? '';
    if (!res.ok || !/^image\/(png|jpe?g|webp|gif)$/.test(type)) return null;
    if (Number(res.headers.get('content-length') ?? 0) > 400_000) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 400_000) return null;
    const data = `data:${type};base64,${buf.toString('base64')}`;
    keepImage(url, data);
    return data;
  } catch {
    return null;
  }
}

/**
 * The card, and whether a picture is still on its way. With `patience` (ms), a slow picture doesn't hold the card back:
 * it is drawn without it, for a reader that asks again (the overlay).
 */
export async function presenceCardWithin(p: PresenceData, o: Lang | CardOptions, patience?: number, clock: () => number = Date.now): Promise<{ svg: string; late: boolean }> {
  const opts = options(o);
  const urls = cardImageUrls(p, opts);
  let late = false;
  let timer: NodeJS.Timeout | undefined;
  const limit = patience === undefined ? null : new Promise<void>((resolve) => { timer = setTimeout(resolve, patience); });
  const get = async (url: string | null) => {
    const image = imageData(url);
    if (!limit) return image;
    return Promise.race([image, limit.then(() => { late = true; return null; })]);
  };
  const [avatar, art] = await Promise.all([get(urls.avatar), get(urls.art && lighterCover(urls.art))]);
  clearTimeout(timer);
  // Drawn at the time it leaves, not at the time it was asked: the song's clock is right even after a slow picture
  return { svg: renderCard(p, opts, { avatar, art }, clock()), late };
}

export async function presenceCard(p: PresenceData, o: Lang | CardOptions, now?: number): Promise<string> {
  return (await presenceCardWithin(p, o, undefined, now === undefined ? Date.now : () => now)).svg;
}

export function notTrackedCard(o: Lang | CardOptions, starting = false): string {
  return renderNotTracked(options(o), starting);
}
