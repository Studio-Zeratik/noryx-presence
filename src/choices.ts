/**
 * What people chose on their NoryxBot dashboard: the look of their card (cards whose address says style=panel), and what
 * is hidden everywhere. NoryxBot keeps these choices; this service reads them every few seconds and holds them in memory.
 *
 * Off without PRESENCE_LINK_SECRET: everyone then has the defaults, and nothing else changes.
 *
 * Privacy comes first:
 * - until the first answer, nobody is shown ("starting"): showing someone who asked to be hidden is never an option;
 * - when NoryxBot stops answering, the last choices known stay;
 * - an answer that isn't understood is refused whole, like no answer.
 */
import type { ChoicesLink } from './config.js';
import { logger } from './logger.js';
import type { PresenceTracker } from './tracker.js';

const log = logger('presence-choices');

export interface Choices {
  /** Card options, in the words of the card's address */
  look: { theme: string; accent: string; hide: string };
  /** True: hidden everywhere. `off`: the person is not shown at all. */
  hidden: { off: boolean; games: boolean; music: boolean; status: boolean };
}

export const CHOICES_EVERY_MS = 10_000;
/** Until the first answer, nothing can be shown: it is asked for more often */
export const CHOICES_FIRST_MS = 2_000;
const TIMEOUT_MS = 8_000;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** NoryxBot's answer; throws when any of it isn't understood */
export function readChoices(body: unknown): Map<string, Choices> {
  if (!isObject(body) || !isObject(body.people)) throw new Error('unexpected answer');
  const out = new Map<string, Choices>();
  for (const [id, raw] of Object.entries(body.people)) {
    if (!/^\d{17,20}$/.test(id) || !isObject(raw) || !isObject(raw.look) || !isObject(raw.hidden)) throw new Error('unexpected answer');
    const { off, games, music, status } = raw.hidden;
    if (typeof off !== 'boolean' || typeof games !== 'boolean' || typeof music !== 'boolean' || typeof status !== 'boolean') throw new Error('unexpected answer');
    const { theme, accent, without } = raw.look;
    out.set(id, {
      // A look this version doesn't know is ignored when the card is drawn (parseCardOptions)
      look: { theme: String(theme), accent: String(accent), hide: Array.isArray(without) ? without.join(',') : '' },
      hidden: { off, games, music, status },
    });
  }
  return out;
}

/** Keeps `tracker` up to date with the choices. Call it before the presences are read. */
export function followChoices(link: ChoicesLink, tracker: PresenceTracker, times = { every: CHOICES_EVERY_MS, first: CHOICES_FIRST_MS }): { stop: () => void } {
  tracker.waitForChoices();
  let etag = '';
  let loaded = false;
  let problem = '';
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const read = async () => {
    const res = await fetch(link.url, {
      headers: { Authorization: `Bearer ${link.secret}`, ...(etag ? { 'If-None-Match': etag } : {}) },
      // The secret never follows a redirection somewhere else
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 304 && loaded) return;
    if (res.status === 401) throw new Error('NoryxBot refused PRESENCE_LINK_SECRET: it must be the same on both sides');
    if (res.status === 404) throw new Error('NoryxBot has no PRESENCE_LINK_SECRET yet, or an older version (404)');
    if (!res.ok) throw new Error(`NoryxBot answered ${res.status}`);
    const people = readChoices(await res.json());
    if (stopped) return;
    tracker.setChoices(people);
    etag = res.headers.get('etag') ?? '';
    if (!loaded) log.info(`Choices read: ${people.size} person(s) changed something`);
    loaded = true;
  };

  const turn = async () => {
    try {
      await read();
      if (problem) log.info('NoryxBot answers again');
      problem = '';
    } catch (err) {
      const now = err instanceof Error ? err.message : String(err);
      // Said once, not every few seconds
      if (now !== problem) log.error(`Could not read people's choices (${now}). ${loaded ? 'The last ones known stay.' : 'Nobody is shown until then.'}`);
      problem = now;
    }
    if (!stopped) timer = setTimeout(() => void turn(), loaded ? times.every : times.first);
  };
  void turn();

  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
