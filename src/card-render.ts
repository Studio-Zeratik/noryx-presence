/**
 * Presence card renderer (SVG text only, no Node or browser API), in NoryxBot's style.
 *
 * This file is shared: noryxbot.com uses an exact copy (noryx-website/src/presence-card.ts) for the live preview of the
 * card generator. Change it here first, then copy it there, so the preview always matches the real card.
 *
 * Everything that comes from Discord users is escaped. Images are passed in already embedded as data URIs.
 */

export type Lang = 'fr' | 'en';
export type Status = 'online' | 'idle' | 'dnd' | 'offline';
export const THEMES = ['dark', 'light', 'midnight', 'glass', 'clear'] as const;
export type Theme = (typeof THEMES)[number];
export type Size = 'card' | 'compact' | 'spotify';
export type Hidden = 'activity' | 'spotify' | 'elapsed' | 'art' | 'custom' | 'hint';

/** The parts of a presence the card reads (same shape as the API's data) */
export interface CardPresence {
  discord_user: { display_name: string; avatar_url: string };
  discord_status: Status;
  spotify: { song: string; artist: string; album?: string | null; album_art_url: string | null; timestamps: { start?: number; end?: number } | null } | null;
  custom_status: { text: string | null; emoji: { name: string | null; id: string | null } | null } | null;
  activities: {
    type: number;
    name: string;
    details: string | null;
    state: string | null;
    timestamps: { start?: number; end?: number } | null;
    assets: { large_image_url: string | null } | null;
  }[];
}

export interface CardOptions {
  lang: Lang;
  theme: Theme;
  accent: Accent;
  size: Size;
  hide: Set<Hidden>;
  /** The card is drawn once as a still picture (PNG): nothing that only an animation would show is added */
  still?: boolean;
}

export const ACCENTS = {
  lime: { dark: '#C6F432', light: '#5A8A00' },
  coral: { dark: '#FF6B4A', light: '#D9480F' },
  blue: { dark: '#6E9BFF', light: '#2456D6' },
  violet: { dark: '#B197FC', light: '#6D3FD6' },
  pink: { dark: '#FF6FB5', light: '#C2256F' },
  cyan: { dark: '#3DDCF0', light: '#0B7C92' },
} as const;
/** One of the names above, or any colour as "#rrggbb" */
export type Accent = keyof typeof ACCENTS | `#${string}`;

const HIDDEN: Hidden[] = ['activity', 'spotify', 'elapsed', 'art', 'custom', 'hint'];

/** Card options from a URL query (?lang=en&theme=light&accent=blue&size=compact&hide=spotify,art; accent also takes a colour: ff8800). Unknown values are ignored. */
export function parseCardOptions(q: { get(name: string): string | null | undefined }): CardOptions {
  const pick = <T extends string>(value: string | null | undefined, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback;
  return {
    lang: pick(q.get('lang'), ['en', 'fr'], 'en'),
    theme: pick(q.get('theme'), THEMES, 'dark'),
    accent: /^#?[0-9a-f]{6}$/i.test(q.get('accent') ?? '') ? `#${q.get('accent')!.replace('#', '').toUpperCase()}` : pick(q.get('accent'), Object.keys(ACCENTS) as Accent[], 'lime'),
    size: pick(q.get('size'), ['card', 'compact', 'spotify'], 'card'),
    hide: new Set((q.get('hide') ?? '').split(',').map((s) => s.trim()).filter((s): s is Hidden => HIDDEN.includes(s as Hidden))),
  };
}

/** The query string for some options, without the defaults (what the generator puts in the card's address) */
export function cardQuery(o: CardOptions): string {
  const parts = [`lang=${o.lang}`];
  if (o.theme !== 'dark') parts.push(`theme=${o.theme}`);
  if (o.accent !== 'lime') parts.push(`accent=${o.accent.replace('#', '')}`);
  if (o.size !== 'card') parts.push(`size=${o.size}`);
  if (o.hide.size) parts.push(`hide=${HIDDEN.filter((h) => o.hide.has(h)).join(',')}`);
  return parts.join('&');
}

const T = {
  fr: {
    online: 'En ligne', idle: 'Absent', dnd: 'Ne pas déranger', offline: 'Hors ligne',
    listening: 'Écoute', playing: 'Joue à', watching: 'Regarde', streaming: 'En live', competing: 'Participe à',
    spotify: 'Écoute sur Spotify', status: 'Statut', nothing: 'Rien de visible en ce moment',
    maybeHidden: 'Rien en cours, ou masqué par les réglages Discord', maybeInvisible: 'Hors ligne, ou en mode invisible sur Discord',
    noMusic: 'Rien ne joue, ou la musique est masquée dans Discord',
    notTracked: 'Présence non suivie', join: 'Rejoins le serveur Discord de NoryxBot pour l’activer',
    starting: 'La carte se prépare', soon: 'Le service redémarre : elle revient dans un instant',
    onSpotify: 'En écoute sur Spotify', notListening: 'Aucune musique en ce moment',
    since: (d: string) => `depuis ${d}`,
  },
  en: {
    online: 'Online', idle: 'Idle', dnd: 'Do not disturb', offline: 'Offline',
    listening: 'Listening to', playing: 'Playing', watching: 'Watching', streaming: 'Streaming', competing: 'Competing in',
    spotify: 'Listening on Spotify', status: 'Status', nothing: 'Nothing to show right now',
    maybeHidden: 'Nothing going on, or hidden in Discord settings', maybeInvisible: 'Offline, or invisible on Discord',
    noMusic: 'Nothing playing, or music hidden in Discord',
    notTracked: 'Presence not tracked', join: 'Join the NoryxBot Discord server to turn it on',
    starting: 'Getting the card ready', soon: 'The service is restarting: back in a moment',
    onSpotify: 'Now playing on Spotify', notListening: 'Not listening to anything',
    since: (d: string) => `for ${d}`,
  },
};

interface Palette {
  /** Which version of the accents is readable on it */
  tone: 'dark' | 'light';
  bg: string;
  /** 1 = solid; less lets what is behind show through (streams) */
  opacity: number;
  ink: string;
  dots: number;
  text: string;
  muted: string;
  faint: string;
  empty: string;
  brand: string;
  status: Record<Status, string>;
}

const DARK: Palette = {
  tone: 'dark', bg: '#0A0A0A', opacity: 1, ink: '#FFFFFF', dots: 0.05, text: '#F5F5F2', muted: '#9A9A95', faint: '#6B6B66', empty: '#1C1C1A', brand: '#C6F432',
  status: { online: '#C6F432', idle: '#FFC94A', dnd: '#FF6B4A', offline: '#6B6B66' },
};
const PALETTE: Record<Theme, Palette> = {
  dark: DARK,
  light: {
    tone: 'light', bg: '#FAFAF7', opacity: 1, ink: '#000000', dots: 0.06, text: '#111110', muted: '#5E5E58', faint: '#8A8A84', empty: '#E7E7E2', brand: '#5A8A00',
    status: { online: '#5A8A00', idle: '#B7791F', dnd: '#D9480F', offline: '#8A8A84' },
  },
  midnight: { ...DARK, bg: '#0B1026', text: '#EEF1FF', muted: '#A3ACD0', faint: '#7A84AD', empty: '#1A2145', status: { ...DARK.status, offline: '#7A84AD' } },
  // For streams: dark glass over the picture, or no background at all (a shadow keeps the text readable)
  glass: { ...DARK, opacity: 0.6, dots: 0, muted: '#D0D0CA', faint: '#B4B4AE', status: { ...DARK.status, offline: '#B4B4AE' } },
  clear: { ...DARK, opacity: 0, dots: 0, text: '#FFFFFF', muted: '#EAEAE6', faint: '#D6D6D0', status: { ...DARK.status, offline: '#D6D6D0' } },
};

/** Lightness as the eye sees it, 0 (black) to 1 (white) */
function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The accent for a theme. A chosen colour too dark (or too pale) to be read there is moved just enough. */
export function accentColor(accent: Accent, theme: Theme): string {
  const { tone, opacity } = PALETTE[theme];
  if (!accent.startsWith('#')) return ACCENTS[accent as keyof typeof ACCENTS][tone];
  let rgb = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  const towards = tone === 'dark' ? 255 : 0;
  // 4.5:1 against the background, the usual rule for small text; more when a picture shows through
  const enough = opacity < 1 ? 0.4 : 0.2;
  const readable = () => (tone === 'dark' ? luminance(rgb) >= enough : luminance(rgb) <= 0.17);
  while (!readable()) rgb = rgb.map((v) => Math.round(v + (towards - v) * 0.12 + Math.sign(towards - v) * 0.5));
  return `#${rgb.map((v) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

const FONT = "Poppins, 'Segoe UI', Inter, system-ui, sans-serif";

export function escapeXml(s: string): string {
  // Characters XML refuses outright would break the whole picture: they are dropped
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);
}

/** Characters twice as wide as a Latin letter (Chinese, Japanese, Korean, full-width forms, emoji) */
const WIDE = /[\u1100-\u115F\u2E80-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1FAFF}\u{20000}-\u{3FFFD}]/u;
const widthOf = (ch: string) => (WIDE.test(ch) ? 2 : /[MW@%]/.test(ch) ? 1.5 : /[A-Z]/.test(ch) ? 1.15 : 1);

const widthOfText = (s: string) => [...s].reduce((total, ch) => total + widthOf(ch), 0);

/**
 * Cuts a text to about `max` letters wide, counted by what a reader sees: a whole character is never split,
 * and wide characters and capitals take the room they really use.
 */
export function clip(s: string, max: number): string {
  const chars = [...s];
  if (widthOfText(s) <= max) return s;
  let used = 0;
  let out = '';
  for (const ch of chars) {
    used += widthOf(ch);
    if (used > max - 1 && out) break;
    out += ch;
  }
  return `${out}…`;
}

/** How wide Poppins draws each character from space to "~", in hundredths of the font size (read from assets/fonts) */
const POPPINS = {
  regular: '27 30 29 84 62 76 74 16 45 45 49 68 20 55 21 48 63 32 58 59 63 63 64 55 63 63 21 26 56 72 54 52 101 67 61 77 71 51 50 78 69 25 53 60 43 86 70 79 58 79 61 59 54 68 68 98 62 58 54 42 66 42 63 73 26 68 68 61 68 62 33 68 64 25 25 52 25 103 64 64 68 68 37 52 36 64 56 82 48 56 46 46 29 46 52'.split(' ').map(Number),
  bold: '21 39 41 90 66 87 80 22 48 48 53 63 29 58 28 45 65 38 57 61 68 65 64 54 65 62 28 35 55 70 54 54 108 74 66 76 73 54 55 76 73 30 58 70 48 92 75 79 62 79 65 62 59 71 73 105 72 67 60 51 80 51 71 78 29 68 68 61 68 62 36 68 67 30 29 62 30 106 67 64 68 68 43 56 41 67 63 87 59 63 50 50 29 50 64'.split(' ').map(Number),
};
type Weight = keyof typeof POPPINS;

/** The width of a text on the card, in pixels. A letter with an accent is as wide as without it. */
export function textWidth(s: string, size: number, weight: Weight = 'regular'): number {
  let total = 0;
  for (const ch of s.normalize('NFC')) {
    const known = POPPINS[weight][(ch.normalize('NFD').codePointAt(0) ?? 0) - 32];
    total += known ?? (WIDE.test(ch) ? 105 : ch === '·' ? 30 : 76);
  }
  return (total * size) / 100;
}

/** Cuts a text to what fits in `max` pixels: the room is used to the end, and a character is never split */
export function fit(s: string, max: number, size: number, weight: Weight = 'regular'): string {
  if (textWidth(s, size, weight) <= max) return s;
  let out = '';
  for (const ch of s) {
    if (out && textWidth(`${out}${ch}…`, size, weight) > max) break;
    out += ch;
  }
  return `${out.trimEnd()}…`;
}

type Act = CardPresence['activities'][number];
const verbOf = (a: Act, lang: Lang) => {
  const t = T[lang];
  return [t.playing, t.streaming, t.listening, t.watching, '', t.competing][a.type] || t.playing;
};

/** "1 h 12" / "1h 12m" from a start time */
export function elapsed(start: number, now: number, lang: Lang): string {
  const min = Math.max(0, Math.floor((now - start) / 60_000));
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (lang === 'fr') return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
  return h ? `${h}h${m ? ` ${m}m` : ''}` : `${m}m`;
}

/** What the card shows as the current activity, once the hidden parts are left out */
function current(p: CardPresence, o: CardOptions) {
  if (o.hide.has('activity')) return { spotify: null, game: null, custom: null };
  const spotify = o.hide.has('spotify') ? null : p.spotify;
  const game = spotify ? null : (p.activities.find((x) => x.type !== 4 && x.type !== 6 && !(o.hide.has('spotify') && x.name === 'Spotify' && x.type === 2)) ?? null);
  const custom = spotify || game || o.hide.has('custom') || !p.custom_status?.text ? null : p.custom_status;
  return { spotify, game, custom };
}

/** True when the card has nothing to say beyond the status (an OBS overlay can then step aside: autohide=1) */
export function isQuiet(p: CardPresence, o: CardOptions): boolean {
  if (o.size === 'spotify') return !p.spotify || o.hide.has('activity') || o.hide.has('spotify');
  const { spotify, game, custom } = current(p, o);
  return !spotify && !game && !custom;
}

/** Images the card needs (the caller fetches them and passes them back as data URIs) */
export function cardImageUrls(p: CardPresence, o: CardOptions): { avatar: string; art: string | null } {
  if (o.size === 'spotify') return { avatar: p.discord_user.avatar_url, art: o.hide.has('art') ? null : (p.spotify?.album_art_url ?? null) };
  const c = current(p, o);
  const art = o.hide.has('art') || o.size === 'compact' ? null : (c.spotify?.album_art_url ?? c.game?.assets?.large_image_url ?? null);
  return { avatar: p.discord_user.avatar_url, art };
}

/* ------------------------------------------------------------------ */
/* Full card (460 × 128)                                               */
/* ------------------------------------------------------------------ */

function frame(o: CardOptions, status: Status, w: number, h: number, r: number, body: string, wordmark: { x: number; y: number; size: number }): string {
  const pal = PALETTE[o.theme];
  const accent = accentColor(o.accent, o.theme);
  const glow = pal.status[status];
  const edgeEnd = o.accent === 'lime' ? ACCENTS.coral[pal.tone] : accent;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">
  <defs>
    <linearGradient id="edge" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${accent}" stop-opacity=".6"/>
      <stop offset=".55" stop-color="${accent}" stop-opacity=".1"/>
      <stop offset="1" stop-color="${edgeEnd}" stop-opacity=".45"/>
    </linearGradient>
    <radialGradient id="glow" cx="${h / 2}" cy="${h / 2}" r="${h * 1.2}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${glow}" stop-opacity="${pal.tone === 'dark' ? 0.16 : 0.12}"/>
      <stop offset="1" stop-color="${glow}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="${pal.ink}" fill-opacity="${pal.dots}"/></pattern>
  </defs>
${
    pal.opacity
      ? `  <rect width="${w}" height="${h}" rx="${r}" fill="${pal.bg}"${pal.opacity < 1 ? ` fill-opacity="${pal.opacity}"` : ''}/>
  ${pal.dots ? `<rect width="${w}" height="${h}" rx="${r}" fill="url(#dots)"/>` : ''}
  <rect width="${w}" height="${h}" rx="${r}" fill="url(#glow)"/>
  <rect x=".75" y=".75" width="${w - 1.5}" height="${h - 1.5}" rx="${r - 0.75}" fill="none" stroke="url(#edge)" stroke-width="1.5"/>`
      : `  <filter id="shade" x="-5%" y="-10%" width="110%" height="125%"><feDropShadow dx="0" dy="1" stdDeviation="1.8" flood-color="#000000" flood-opacity=".85"/></filter>`
  }
  <g${pal.opacity ? '' : ' filter="url(#shade)"'}>
  ${body}
  <text x="${wordmark.x}" y="${wordmark.y}" text-anchor="end" font-family="${FONT}" font-size="${wordmark.size}" font-weight="800" letter-spacing=".2"><tspan fill="${pal.text}">noryx</tspan><tspan fill="${pal.brand}">bot</tspan></text>
  </g>
</svg>`;
}

function avatarBlock(o: CardOptions, avatar: string | null, status: Status, cx: number, cy: number, r: number): string {
  const pal = PALETTE[o.theme];
  const c = pal.status[status];
  const ring = r + 6;
  const len = 2 * Math.PI * ring;
  const dot = Math.max(5, r * 0.2);
  const dx = cx + r * 0.78;
  const dy = cy + r * 0.78;
  return `<clipPath id="av"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
  <circle cx="${cx}" cy="${cy}" r="${ring}" fill="none" stroke="${c}" stroke-opacity=".25" stroke-width="2"/>
  <circle cx="${cx}" cy="${cy}" r="${ring}" fill="none" stroke="${c}" stroke-width="2.5" stroke-dasharray="${(len * 0.73).toFixed(1)} ${(len * 0.27).toFixed(1)}" stroke-linecap="round" transform="rotate(-90 ${cx} ${cy})"/>
  ${avatar ? `<image href="${avatar}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>` : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${pal.empty}"/>`}
  <circle cx="${dx}" cy="${dy}" r="${dot + 3.5}" fill="${pal.bg}"/>
  <circle cx="${dx}" cy="${dy}" r="${dot}" fill="${c}"/>`;
}

function statusPill(o: CardOptions, x: number, y: number, status: Status, label: string): string {
  const c = PALETTE[o.theme].status[status];
  const w = Math.round(22 + label.length * 6.4);
  return `<rect x="${x}" y="${y}" width="${w}" height="18" rx="9" fill="${c}" fill-opacity=".14"/>
  <circle cx="${x + 10}" cy="${y + 9}" r="3" fill="${c}"/>
  <text x="${x + 18}" y="${y + 13}" font-family="${FONT}" font-size="10.5" font-weight="700" fill="${c}">${escapeXml(label)}</text>`;
}

export function renderCard(p: CardPresence, o: CardOptions, images: { avatar: string | null; art: string | null }, now = Date.now()): string {
  if (o.size === 'compact') return renderCompact(p, o, images.avatar, now);
  if (o.size === 'spotify') return renderSpotify(p, o, images, now);
  const t = T[o.lang];
  const pal = PALETTE[o.theme];
  const accent = accentColor(o.accent, o.theme);
  const status = p.discord_status;
  const { spotify, game, custom } = current(p, o);
  const art = images.art;
  const textMax = art ? 30 : 40;
  const x = 118;
  /** The room for the activity line, up to the picture or the edge */
  const room = art ? 240 : 320;

  let label = '';
  let main = '';
  let sub = '';
  let progress = '';
  let hint = '';
  if (spotify) {
    label = t.spotify;
    main = spotify.song;
    sub = spotify.artist.replace(/;/g, ',');
    const s = spotify.timestamps;
    if (s?.start && s.end && s.end > s.start) {
      const ratio = Math.min(1, Math.max(0, (now - s.start) / (s.end - s.start)));
      const width = art ? 236 : 316;
      const filled = Math.max(3, width * ratio);
      const left = Math.max(0, s.end - now) / 1000;
      // The bar keeps filling by itself until the song ends
      const grow = left > 0 ? `<animate attributeName="width" from="${filled.toFixed(2)}" to="${width}" dur="${left.toFixed(2)}s" fill="freeze"/>` : '';
      progress = `<rect x="${x}" y="114" width="${width}" height="3" rx="1.5" fill="${pal.ink}" fill-opacity=".1"/>
  <rect class="bar" x="${x}" y="114" width="${filled.toFixed(2)}" height="3" rx="1.5" fill="${accent}">${grow}</rect>`;
    }
  } else if (game) {
    label = verbOf(game, o.lang);
    if (game.timestamps?.start && !o.hide.has('elapsed')) label += ` · ${t.since(elapsed(game.timestamps.start, now, o.lang))}`;
    main = game.name;
    sub = game.details ?? game.state ?? '';
  } else if (custom?.text) {
    label = t.status;
    const emoji = custom.emoji?.name && !custom.emoji.id ? `${custom.emoji.name} ` : '';
    main = `${emoji}${custom.text}`;
  } else if (!o.hide.has('activity')) {
    main = t.nothing;
    // Discord doesn't tell a bot that something is hidden: the card says what it can mean, instead of looking empty
    if (!o.hide.has('hint')) hint = status === 'offline' ? t.maybeInvisible : t.maybeHidden;
  }

  // What is left of the line goes to the artist or the game's details, when a few letters fit
  const title = fit(main, room, 13, 'bold');
  const left = room - textWidth(title, 13, 'bold') - textWidth('  · ', 13);
  // Without any activity line, the name and status are centred vertically.
  const bare = !label && !main;
  const nameY = bare ? 60 : 42;
  const pillY = bare ? 70 : 50;
  const activity = label
    ? `<text x="${x}" y="${progress ? 86 : 90}" font-family="${FONT}" font-size="9.5" font-weight="700" letter-spacing="1" fill="${accent}">${escapeXml(clip(label.toUpperCase(), textMax + 4))}</text>
  <text x="${x}" y="${progress ? 104 : 108}" font-family="${FONT}" font-size="13" fill="${pal.muted}"><tspan font-weight="700" fill="${pal.text}">${escapeXml(title)}</tspan>${
        sub && left >= 40 ? `<tspan>&#160;· ${escapeXml(fit(sub, left, 13))}</tspan>` : ''
      }</text>`
    : main
      ? `<text x="${x}" y="${hint ? 91 : 100}" font-family="${FONT}" font-size="13" fill="${hint ? pal.text : pal.muted}">${escapeXml(main)}</text>${
          hint ? `<text x="${x}" y="108" font-family="${FONT}" font-size="10.5" fill="${pal.muted}">${escapeXml(hint)}</text>` : ''
        }`
      : '';

  return frame(
    o,
    status,
    460,
    128,
    22,
    `${avatarBlock(o, images.avatar, status, 62, 64, 33)}
  <text x="${x}" y="${nameY}" font-family="${FONT}" font-size="19" font-weight="800" fill="${pal.text}">${escapeXml(clip(p.discord_user.display_name, art ? 20 : 24))}</text>
  ${statusPill(o, x, pillY, status, t[status])}
  ${activity}
  ${progress}
  ${art ? `<clipPath id="art"><rect x="372" y="38" width="64" height="64" rx="14"/></clipPath>
  <image href="${art}" x="372" y="38" width="64" height="64" clip-path="url(#art)" preserveAspectRatio="xMidYMid slice"/>
  <rect x="372.5" y="38.5" width="63" height="63" rx="13.5" fill="none" stroke="${pal.ink}" stroke-opacity=".1"/>` : ''}`,
    { x: 438, y: 24, size: 11 },
  );
}

/* ------------------------------------------------------------------ */
/* Compact badge (340 × 64), for READMEs and small spaces              */
/* ------------------------------------------------------------------ */

function renderCompact(p: CardPresence, o: CardOptions, avatar: string | null, now: number): string {
  const t = T[o.lang];
  const pal = PALETTE[o.theme];
  const status = p.discord_status;
  const { spotify, game, custom } = current(p, o);
  let line = t[status];
  let color = pal.status[status];
  if (spotify) {
    line = `${t.listening} ${spotify.song}`;
    color = pal.muted;
  } else if (game) {
    line = `${verbOf(game, o.lang)} ${game.name}${game.timestamps?.start && !o.hide.has('elapsed') ? ` · ${elapsed(game.timestamps.start, now, o.lang)}` : ''}`;
    color = pal.muted;
  } else if (custom?.text) {
    line = `${custom.emoji?.name && !custom.emoji.id ? `${custom.emoji.name} ` : ''}${custom.text}`;
    color = pal.muted;
  }
  return frame(
    o,
    status,
    340,
    64,
    18,
    `${avatarBlock(o, avatar, status, 32, 32, 19)}
  <text x="66" y="29" font-family="${FONT}" font-size="15" font-weight="800" fill="${pal.text}">${escapeXml(clip(p.discord_user.display_name, 18))}</text>
  <text x="66" y="47" font-family="${FONT}" font-size="11.5" fill="${color}">${escapeXml(fit(line, 258, 11.5))}</text>`,
    { x: 324, y: 20, size: 9 },
  );
}

/* ------------------------------------------------------------------ */
/* Spotify card (460 × 112): only the music, for a site or a stream    */
/* ------------------------------------------------------------------ */

/** "3:07" from milliseconds */
export function clock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** How many seconds of a song the card counts by itself (longer tracks stop counting there until the next refresh) */
const CLOCK_SECONDS = 900;

/**
 * The time played, counting up second by second without any script: one small text per second, each shown for its
 * own second (SMIL, which browsers and OBS play inside an <img>). A renderer that does not animate (PNG) shows the
 * time the card was drawn at.
 */
function runningClock(x: number, y: number, done: number, total: number, fill: string): string {
  const attrs = `x="${x}" y="${y}"`;
  // The look is said once for all of them: a song has hundreds of seconds
  const group = (inside: string) => `<g class="clock" font-family="${FONT}" font-size="10" fill="${fill}">${inside}</g>`;
  const first = Math.floor(done / 1000);
  const last = Math.min(Math.floor(total / 1000), first + CLOCK_SECONDS);
  if (last <= first) return group(`<text ${attrs}>${clock(done)}</text>`);
  const at = (second: number) => ((second * 1000 - done) / 1000).toFixed(2);
  const parts = [`<text ${attrs}>${clock(done)}<set attributeName="visibility" to="hidden" begin="${at(first + 1)}s"/></text>`];
  for (let sec = first + 1; sec <= last; sec++) {
    parts.push(`<text ${attrs} visibility="hidden">${clock(sec * 1000)}<set attributeName="visibility" to="visible" begin="${at(sec)}s"${sec < last ? ' dur="1s"' : ''}/></text>`);
  }
  return group(parts.join(''));
}

/** A small Spotify-style mark: a green disc with three arcs */
function spotifyMark(x: number, y: number, theme: Theme): string {
  const green = PALETTE[theme].tone === 'dark' ? '#1ED760' : '#1DB954';
  return `<circle cx="${x}" cy="${y}" r="7" fill="${green}"/>
  <path d="M${x - 3.6} ${y - 2.2}c2.6-.8 5.4-.6 7.6.7M${x - 3.2} ${y + 0.2}c2.2-.6 4.4-.4 6.2.6M${x - 2.8} ${y + 2.4}c1.7-.4 3.4-.3 4.8.5" fill="none" stroke="#0A0A0A" stroke-width="1.3" stroke-linecap="round"/>`;
}

function renderSpotify(p: CardPresence, o: CardOptions, images: { avatar: string | null; art: string | null }, now: number): string {
  const t = T[o.lang];
  const pal = PALETTE[o.theme];
  const accent = accentColor(o.accent, o.theme);
  const status = p.discord_status;
  const song = o.hide.has('activity') || o.hide.has('spotify') ? null : p.spotify;
  const showArt = !o.hide.has('art');
  const x = showArt ? 112 : 24;
  const width = 436 - x;
  const art = showArt
    ? images.art && song
      ? `<clipPath id="art"><rect x="16" y="16" width="80" height="80" rx="14"/></clipPath>
  <image href="${images.art}" x="16" y="16" width="80" height="80" clip-path="url(#art)" preserveAspectRatio="xMidYMid slice"/>
  <rect x="16.5" y="16.5" width="79" height="79" rx="13.5" fill="none" stroke="${pal.ink}" stroke-opacity=".1"/>`
      : `<rect x="16" y="16" width="80" height="80" rx="14" fill="${pal.empty}"/>
  <path d="M62 38v26.5a7 7 0 1 1-4-6.3V44l-14 3v20.5a7 7 0 1 1-4-6.3V41z" fill="${pal.faint}" fill-opacity=".7"/>`
    : '';

  let body: string;
  if (song) {
    const s = song.timestamps;
    let bar = '';
    if (s?.start && s.end && s.end > s.start) {
      const total = s.end - s.start;
      const done = Math.min(total, Math.max(0, now - s.start));
      const left = (total - done) / 1000;
      const filled = Math.max(4, (width * done) / total);
      // The bar keeps filling by itself until the song ends, wherever the card is shown (an <img> plays it too)
      const grow = left > 0 ? `<animate attributeName="width" from="${filled.toFixed(2)}" to="${width}" dur="${left.toFixed(2)}s" fill="freeze"/>` : '';
      bar = `<rect x="${x}" y="80" width="${width}" height="4" rx="2" fill="${pal.ink}" fill-opacity=".1"/>
  <rect class="bar" x="${x}" y="80" width="${filled.toFixed(2)}" height="4" rx="2" fill="${accent}">${grow}</rect>${
    o.hide.has('elapsed')
      ? ''
      : `
  ${o.still ? `<text x="${x}" y="99" font-family="${FONT}" font-size="10" fill="${pal.muted}">${clock(done)}</text>` : runningClock(x, 99, done, total, pal.muted)}
  <text x="${x + width}" y="99" text-anchor="end" font-family="${FONT}" font-size="10" fill="${pal.muted}">${clock(total)}</text>`
  }`;
    }
    const artist = song.artist.replace(/;/g, ',');
    // The album, when it says more than the song's own name (a single is often named after its song)
    const album = song.album && song.album.trim().toLowerCase() !== song.song.trim().toLowerCase() ? song.album.trim() : '';
    const by = artist && album ? `${artist} · ${album}` : artist || album;
    // A long title is written a little smaller before it is cut
    const size = [16, 15, 14, 13].find((n) => textWidth(song.song, n, 'bold') <= width) ?? 13;
    body = `${art}
  ${spotifyMark(x + 7, 31, o.theme)}
  <text x="${x + 20}" y="35" font-family="${FONT}" font-size="9.5" font-weight="700" letter-spacing="1" fill="${accent}">${escapeXml(t.onSpotify.toUpperCase())}</text>
  <text x="${x}" y="56" font-family="${FONT}" font-size="${size}" font-weight="800" fill="${pal.text}">${escapeXml(fit(song.song, width, size, 'bold'))}</text>
  <text x="${x}" y="72" font-family="${FONT}" font-size="12" fill="${pal.muted}">${escapeXml(fit(by, width, 12))}</text>
  ${bar}`;
  } else {
    const hint = o.hide.has('hint') ? '' : status === 'offline' ? t.maybeInvisible : t.noMusic;
    body = `${art}
  ${spotifyMark(x + 7, 31, o.theme)}
  <text x="${x + 20}" y="35" font-family="${FONT}" font-size="9.5" font-weight="700" letter-spacing="1" fill="${pal.faint}">SPOTIFY</text>
  <text x="${x}" y="${hint ? 56 : 60}" font-family="${FONT}" font-size="15" font-weight="800" fill="${pal.text}">${escapeXml(t.notListening)}</text>
  <text x="${x}" y="${hint ? 74 : 80}" font-family="${FONT}" font-size="12" fill="${pal.muted}">${escapeXml(clip(p.discord_user.display_name, 28))}<tspan fill="${pal.status[status]}">&#160;· ${escapeXml(t[status])}</tspan></text>
  ${hint ? `<text x="${x}" y="93" font-family="${FONT}" font-size="10.5" fill="${pal.muted}">${escapeXml(hint)}</text>` : ''}`;
  }
  return frame(o, status, 460, 112, 20, body, { x: 438, y: 24, size: 11 });
}

/** Card shown for someone NoryxBot Presence doesn't track, or (`starting`) while the service is still reading who it tracks */
export function renderNotTracked(o: CardOptions, starting = false): string {
  const words = T[o.lang];
  const t = starting ? { notTracked: words.starting, join: words.soon } : words;
  const pal = PALETTE[o.theme];
  if (o.size === 'compact') {
    return frame(
      o,
      'offline',
      340,
      64,
      18,
      `${avatarBlock(o, null, 'offline', 32, 32, 19)}
  <text x="66" y="29" font-family="${FONT}" font-size="14" font-weight="800" fill="${pal.text}">${escapeXml(t.notTracked)}</text>
  <text x="66" y="47" font-family="${FONT}" font-size="10.5" fill="${pal.muted}">${escapeXml(clip(t.join, 44))}</text>`,
      { x: 324, y: 20, size: 9 },
    );
  }
  if (o.size === 'spotify') {
    return frame(
      o,
      'offline',
      460,
      112,
      20,
      `${avatarBlock(o, null, 'offline', 56, 56, 28)}
  <text x="104" y="52" font-family="${FONT}" font-size="16" font-weight="800" fill="${pal.text}">${escapeXml(t.notTracked)}</text>
  <text x="104" y="74" font-family="${FONT}" font-size="12" fill="${pal.muted}">${escapeXml(t.join)}</text>`,
      { x: 438, y: 24, size: 11 },
    );
  }
  return frame(
    o,
    'offline',
    460,
    128,
    22,
    `${avatarBlock(o, null, 'offline', 62, 64, 33)}
  <text x="118" y="58" font-family="${FONT}" font-size="17" font-weight="800" fill="${pal.text}">${escapeXml(t.notTracked)}</text>
  <text x="118" y="82" font-family="${FONT}" font-size="12.5" fill="${pal.muted}">${escapeXml(t.join)}</text>`,
    { x: 438, y: 24, size: 11 },
  );
}
