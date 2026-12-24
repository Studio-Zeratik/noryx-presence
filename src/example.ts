/**
 * A made-up person, for previews: every theme and size can be seen before having a Discord ID
 * (GET /v1/example/card.svg, same options as the card, plus ?show=game|spotify|custom|quiet).
 */
import type { CardPresence, Lang } from './card-render.js';

const picture = (body: string) => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">${body}</svg>`).toString('base64')}`;
const gradient = (from: string, to: string) =>
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="64" height="64" fill="url(#g)"/>`;

const AVATAR = picture(`${gradient('#6E9BFF', '#6D3FD6')}<circle cx="32" cy="25" r="11" fill="#fff" fill-opacity=".92"/><path d="M10 60c2-14 11-20 22-20s20 6 22 20z" fill="#fff" fill-opacity=".92"/>`);
const ART = picture(`${gradient('#FF6B4A', '#6D3FD6')}<circle cx="32" cy="32" r="15" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="3"/><circle cx="32" cy="32" r="4" fill="#fff"/>`);

export const EXAMPLES = ['game', 'spotify', 'custom', 'quiet'] as const;
export type Example = (typeof EXAMPLES)[number];

export function examplePresence(show: Example, lang: Lang, now = Date.now()): { presence: CardPresence; images: { avatar: string; art: string | null } } {
  const fr = lang === 'fr';
  const presence: CardPresence = {
    discord_user: { display_name: fr ? 'TonPseudo' : 'YourName', avatar_url: '' },
    discord_status: 'online',
    spotify: null,
    custom_status: null,
    activities: [],
  };
  if (show === 'game') {
    presence.activities = [{ type: 0, name: 'Minecraft', details: fr ? 'Mode survie' : 'Survival mode', state: null, timestamps: { start: now - 72 * 60_000 }, assets: { large_image_url: 'example' } }];
  } else if (show === 'spotify') {
    presence.spotify = {
      song: fr ? 'Titre de la chanson' : 'Song title', artist: fr ? 'Artiste' : 'Artist', album: 'Album', album_art_url: 'example',
      timestamps: { start: now - 80_000, end: now + 125_000 },
    };
  } else if (show === 'custom') {
    presence.discord_status = 'idle';
    presence.custom_status = { text: fr ? 'En stream ce soir à 20 h' : 'Streaming tonight at 8 pm', emoji: { name: '🎮', id: null } };
  }
  return { presence, images: { avatar: AVATAR, art: show === 'game' || show === 'spotify' ? ART : null } };
}
