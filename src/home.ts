/**
 * Home page of the service (presence.noryxbot.com): the place to make a card. See your real card live, choose its look,
 * copy the line, and understand why something is missing from it. In French or in English.
 * What Presence is, the tools for streams and the documentation are on noryxbot.com/presence, so nothing is there twice.
 *
 * The ID typed there goes nowhere but to this service's own API: it is not stored and not put in the page's address.
 * "Continue with Discord" (when PRESENCE_CLIENT_ID is set) fills it in: the browser asks Discord itself, so the access
 * it receives never reaches this service, is used once, and is forgotten with the page.
 * Texts coming from Discord are only ever shown inside the card (escaped, in an <img>).
 */
import { randomBytes } from 'node:crypto';
import { ACCENTS, THEMES, type Lang } from './card-render.js';

/** ?lang= first, then the browser's own languages in their order of preference */
export function homeLang(asked: string | undefined, accepted: string | undefined): Lang {
  if (asked === 'fr' || asked === 'en') return asked;
  const wanted = (accepted ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';');
      const q = Number(params.find((p) => p.trim().startsWith('q='))?.trim().slice(2) ?? 1);
      return { lang: tag.slice(0, 2), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((x) => x.q > 0 && (x.lang === 'fr' || x.lang === 'en'))
    .sort((a, b) => b.q - a.q);
  return wanted[0]?.lang === 'fr' ? 'fr' : 'en';
}

const T = {
  fr: {
    title: 'Crée ta carte Discord en direct – NoryxBot Presence',
    lead: 'Ton statut, ton jeu et ta musique Spotify dans une carte qui se met à jour toute seule. Gratuit, sans clé.',
    h1: ['Ton Discord,', 'en direct partout.'],
    go: 'Créer ma carte', about: 'C’est quoi, Presence?', aboutUrl: 'https://noryxbot.com/fr/presence/', promise: 'Prête en une minute, sans inscription',
    make: 'Crée ta carte', makeLead: 'Rejoins un serveur, entre ton identifiant, choisis ton look et copie ta ligne.',
    first: 'Sois membre d’un de nos serveurs Discord : c’est ce qui active ta carte.', firstOk: 'Tu es sur un de nos serveurs : ta carte est active.', firstNo: 'On ne te trouve pas sur nos serveurs. Rejoins-en un, ta carte s’activera toute seule.',
    discord: 'Continuer avec Discord', discordHelp: 'Remplit ton identifiant à ta place. On ne lit que lui, dans ton navigateur, et on ne garde rien.', discordFail: 'Discord n’a pas donné ton identifiant. Réessaie, ou colle-le ici.', discordOk: 'Identifiant rempli avec Discord.',
    models: 'Modèles', modelNames: { github: 'Profil GitHub', stream: 'Site de streamer', team: 'Page d’équipe' },
    shows: { game: 'Jeu', spotify: 'Spotify', custom: 'Statut', quiet: 'Rien' }, showLabel: 'Exemple à afficher',
    cardLang: 'Langue de la carte', hide: 'Masquer des éléments',
    hides: { activity: 'Toute l’activité', spotify: 'Spotify', elapsed: 'Le temps écoulé', art: 'Les images', custom: 'Le statut personnalisé', hint: 'L’explication d’une carte vide' },
    idLabel: 'Ton identifiant Discord',
    idHelp: 'Discord → Paramètres → Avancés → Mode développeur. Ensuite, clic droit sur ton nom → Copier l’identifiant.',
    idBad: 'Un identifiant Discord contient seulement des chiffres (17 à 20).',
    size: 'Format', theme: 'Thème', accent: 'Couleur', custom: 'Ma couleur',
    sizes: { card: 'Carte', compact: 'Compacte', spotify: 'Spotify' },
    themes: { dark: 'Sombre', light: 'Clair', midnight: 'Minuit', glass: 'Verre', clear: 'Sans fond' },
    accents: { lime: 'Lime', coral: 'Corail', blue: 'Bleu', violet: 'Violet', pink: 'Rose', cyan: 'Cyan' },
    example: 'Exemple', real: 'Ta carte, en direct',
    previewAlt: 'Aperçu de la carte',
    copy: 'Copier', copied: 'Copié', copyFail: 'Copie la ligne à la main',
    lineHelp: 'Entre ton identifiant pour avoir ta ligne.',
    alt: 'Mon statut Discord',
    formats: { html: 'Site web', md: 'GitHub', png: 'Image PNG' },
    checkTitle: 'Ce que Discord partage de toi',
    checkLead: 'Il manque quelque chose sur ta carte? Voici ce que nous recevons, et quoi changer.',
    checkEmpty: 'Entre ton identifiant plus haut pour voir ton résultat.',
    rows: { member: 'Suivi', status: 'Statut', activity: 'Jeu ou activité', spotify: 'Spotify', custom: 'Statut personnalisé' },
    yes: 'Reçu', no: 'Rien reçu', on: 'Actif', off: 'Inactif',
    memberOk: 'Tu es sur un de nos serveurs : ta carte fonctionne.',
    memberNo: 'Rejoins le serveur Discord de NoryxBot ou de Studio Zératik pour l’activer.',
    statuses: { online: 'En ligne', idle: 'Absent', dnd: 'Ne pas déranger', offline: 'Hors ligne' },
    offline: 'Tu es hors ligne ou invisible. Discord ne partage alors rien d’autre.',
    activityNo: 'Aucun jeu ouvert, ou le partage d’activité est désactivé. Il se règle dans les paramètres de Discord, et aussi serveur par serveur.',
    spotifyNo: 'Rien ne joue, Spotify n’est pas relié à Discord, ou le partage d’activité est désactivé.',
    customNo: 'Tu n’en as pas, ou ton profil est privé. Depuis septembre 2026, Discord cache le statut personnalisé aux bots quand ton profil est réservé à tes amis. Discord ne nous dit pas lequel des deux. Le reste de la carte n’est pas touché.',
    profileLink: 'Confidentialité du profil (aide de Discord)', activityLink: 'Partage d’activité (aide de Discord)',
    starting: 'Le service redémarre. Nouvel essai dans quelques secondes.',
    failed: 'Le service ne répond pas. Nouvel essai dans quelques secondes.',
    more: [
      ['Pour ton stream', 'Overlay OBS et bannière de tes réseaux, à préparer dans ton compte NoryxBot.', 'Ouvrir les outils OBS', 'https://noryxbot.com/fr/presence/#stream'],
      ['Pour les développeurs', 'API publique et mises à jour en direct, au même format que Lanyard.', 'Lire la documentation', 'https://noryxbot.com/fr/presence/documentation/'],
      ['Ta vie privée', 'Tout reste en mémoire, rien sur disque. Quitte nos serveurs et tes données disparaissent aussitôt.', 'Lire la politique', 'https://noryxbot.com/fr/bot/confidentialite/'],
    ],
    join: 'Rejoindre NoryxBot', status: 'État du service', code: 'Code source',
    by: 'Un service de Studio Zératik, hébergé au Québec.',
    other: 'English',
  },
  en: {
    title: 'Make your live Discord card – NoryxBot Presence',
    lead: 'Your status, your game and your Spotify music in a card that updates by itself. Free, no key.',
    h1: ['Your Discord,', 'live everywhere.'],
    go: 'Make my card', about: 'What is Presence?', aboutUrl: 'https://noryxbot.com/presence/', promise: 'Ready in a minute, no sign-up',
    make: 'Make your card', makeLead: 'Join a server, enter your ID, choose your look and copy your line.',
    first: 'Be a member of one of our Discord servers: that is what turns your card on.', firstOk: 'You are on one of our servers: your card is on.', firstNo: 'We can’t find you on our servers. Join one, and your card turns on by itself.',
    discord: 'Continue with Discord', discordHelp: 'Fills in your ID for you. We only read that, in your browser, and keep nothing.', discordFail: 'Discord didn’t give your ID. Try again, or paste it here.', discordOk: 'ID filled in with Discord.',
    models: 'Templates', modelNames: { github: 'GitHub profile', stream: 'Streamer website', team: 'Team page' },
    shows: { game: 'Game', spotify: 'Spotify', custom: 'Status', quiet: 'Nothing' }, showLabel: 'Example to show',
    cardLang: 'Card language', hide: 'Hide some parts',
    hides: { activity: 'All activity', spotify: 'Spotify', elapsed: 'Elapsed time', art: 'Images', custom: 'Custom status', hint: 'The explanation on an empty card' },
    idLabel: 'Your Discord ID',
    idHelp: 'Discord → Settings → Advanced → Developer Mode. Then right-click your name → Copy User ID.',
    idBad: 'A Discord ID only contains numbers (17 to 20 of them).',
    size: 'Size', theme: 'Theme', accent: 'Colour', custom: 'My colour',
    sizes: { card: 'Card', compact: 'Compact', spotify: 'Spotify' },
    themes: { dark: 'Dark', light: 'Light', midnight: 'Midnight', glass: 'Glass', clear: 'No background' },
    accents: { lime: 'Lime', coral: 'Coral', blue: 'Blue', violet: 'Violet', pink: 'Pink', cyan: 'Cyan' },
    example: 'Example', real: 'Your card, live',
    previewAlt: 'Card preview',
    copy: 'Copy', copied: 'Copied', copyFail: 'Copy the line by hand',
    lineHelp: 'Enter your ID to get your line.',
    alt: 'My Discord status',
    formats: { html: 'Website', md: 'GitHub', png: 'PNG image' },
    checkTitle: 'What Discord shares about you',
    checkLead: 'Something missing from your card? Here is what we receive, and what to change.',
    checkEmpty: 'Enter your ID above to see your result.',
    rows: { member: 'Tracking', status: 'Status', activity: 'Game or activity', spotify: 'Spotify', custom: 'Custom status' },
    yes: 'Received', no: 'Nothing received', on: 'On', off: 'Off',
    memberOk: 'You are on one of our servers: your card works.',
    memberNo: 'Join the NoryxBot or Studio Zératik Discord server to turn it on.',
    statuses: { online: 'Online', idle: 'Idle', dnd: 'Do not disturb', offline: 'Offline' },
    offline: 'You are offline or invisible. Discord then shares nothing else.',
    activityNo: 'No game open, or activity sharing is off. It is set in Discord’s settings, and also server by server.',
    spotifyNo: 'Nothing playing, Spotify isn’t linked to Discord, or activity sharing is off.',
    customNo: 'You don’t have one, or your profile is private. Since September 2026, Discord hides the custom status from bots when your profile is for friends only. Discord doesn’t tell us which of the two it is. The rest of the card is not affected.',
    profileLink: 'Profile privacy (Discord help)', activityLink: 'Activity sharing (Discord help)',
    starting: 'The service is restarting. Trying again in a few seconds.',
    failed: 'The service isn’t answering. Trying again in a few seconds.',
    more: [
      ['For your stream', 'OBS overlay and a banner of your networks, set up in your NoryxBot account.', 'Open the OBS tools', 'https://noryxbot.com/presence/#stream'],
      ['For developers', 'Public API and live updates, in the same format as Lanyard.', 'Read the documentation', 'https://noryxbot.com/presence/docs/'],
      ['Your privacy', 'Everything stays in memory, nothing on disk. Leave our servers and your data is gone right away.', 'Read the policy', 'https://noryxbot.com/bot/privacy/'],
    ],
    join: 'Join NoryxBot', status: 'Service status', code: 'Source code',
    by: 'A service by Studio Zératik, hosted in Québec.',
    other: 'Français',
  },
};

const NONCE = '@@nonce@@';
const pages = new Map<string, string>();

/** Both official servers: being on one of them turns tracking on */
const SERVERS = [['NoryxBot', 'https://discord.gg/7mTwmWcfcc'], ['Studio Zératik', 'https://discord.com/invite/asgZwmh9dT']];

/**
 * Coming back from Discord, in the browser: #access_token=…&state=… (never sent to a server). The address is cleaned
 * first, and an answer this page didn't ask for is refused. env: what it touches of the browser, so tests can run it.
 */
export const DISCORD_RETURN = `function discordReturn(env, lang, done, fail) {
  var p = new URLSearchParams(env.location.hash.slice(1));
  if (!p.get('state')) return;
  var asked = null;
  try { asked = JSON.parse(env.sessionStorage.getItem('np-discord')); } catch (e) {}
  // Discord always comes back to the same address: the language is put back first
  if (asked && (asked.lang === 'fr' || asked.lang === 'en') && asked.lang !== lang) return env.location.replace('/?lang=' + asked.lang + env.location.hash);
  env.sessionStorage.removeItem('np-discord');
  env.history.replaceState(null, '', '/?lang=' + lang);
  if (!asked || asked.state !== p.get('state')) return fail();
  if (p.get('error') === 'access_denied') return; // cancelled
  if (!p.get('access_token')) return fail();
  env.fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: 'Bearer ' + p.get('access_token') } })
    .then(function (r) { if (!r.ok) throw new Error('discord'); return r.json(); })
    .then(function (me) { if (!/^[0-9]{17,20}$/.test(me.id)) throw new Error('id'); done(me.id); })
    .catch(function () { fail(); });
}`;

const choices = (name: string, items: [string, string][], checked: string) =>
  items.map(([value, label]) => `<label class="chip"><input type="radio" name="${name}" value="${value}"${value === checked ? ' checked' : ''}><span>${label}</span></label>`).join('');

/** NoryxBot's robot and its orbit, drawn in the page so it can blink */
const ROBOT = `<svg class="bot" viewBox="-470 -330 940 660" aria-hidden="true">
<g transform="translate(0 92) rotate(-12)"><path d="M-415 0A415 92 0 0 1 415 0" fill="none" stroke="#C6F432" stroke-width="20" stroke-linecap="round" opacity=".35"/></g>
<g transform="translate(0 -42) rotate(-7) scale(1.28)"><path d="M0-118V-170L22-196" fill="none" stroke="#C6F432" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><circle class="lamp" cx="26" cy="-202" r="22" fill="#FF6B4A"/>
<rect x="-194" y="-34" width="48" height="116" rx="18" fill="#C6F432"/><rect x="146" y="-34" width="48" height="116" rx="18" fill="#C6F432"/><rect x="-162" y="-126" width="324" height="282" rx="78" fill="#C6F432"/>
<g class="eyes"><rect x="-92" y="-40" width="40" height="78" rx="20" fill="#0A0A0A"/><rect x="52" y="-40" width="40" height="78" rx="20" fill="#0A0A0A"/></g><path d="M-64 66Q0 118 64 66" fill="none" stroke="#0A0A0A" stroke-width="17" stroke-linecap="round"/></g>
<g transform="translate(0 92) rotate(-12)"><path d="M-415 0A415 92 0 0 0 415 0" fill="none" stroke="#C6F432" stroke-width="24" stroke-linecap="round"/><circle cx="352" cy="49" r="38" fill="#FF6B4A"/></g></svg>`;

function build(lang: Lang, clientId?: string): string {
  const t = T[lang];
  const other = lang === 'fr' ? 'en' : 'fr';
  const swatches = Object.entries(ACCENTS)
    .map(([k, v]) => `<label class="sw" title="${t.accents[k as keyof typeof ACCENTS]}"><input type="radio" name="accent" value="${k}"${k === 'lime' ? ' checked' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="${v.dark}"/></svg><span class="vh">${t.accents[k as keyof typeof ACCENTS]}</span></label>`)
    .join('');
  // What the script needs; the texts are ours, and "<" can't close the element
  const data = JSON.stringify({ lang, clientId, t: { ...t, more: undefined, models: undefined, modelNames: undefined, h1: undefined, hides: undefined, shows: undefined } }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${lang === 'fr' ? 'fr-CA' : 'en-CA'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<meta name="description" content="${t.lead}">
<meta name="theme-color" content="#0A0A0A">
<link rel="canonical" href="https://presence.noryxbot.com/?lang=${lang}">
<link rel="alternate" hreflang="fr" href="https://presence.noryxbot.com/?lang=fr"><link rel="alternate" hreflang="en" href="https://presence.noryxbot.com/?lang=en">
<meta property="og:title" content="${t.title}"><meta property="og:description" content="${t.lead}"><meta property="og:image" content="https://noryxbot.com/presence/og-image.png"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%230A0A0A'/%3E%3Ccircle cx='16' cy='16' r='7' fill='%23C6F432'/%3E%3C/svg%3E">
<style nonce="${NONCE}">
@font-face { font-family: 'Poppins'; font-weight: 700 900; font-display: swap; src: url('/v1/fonts/Poppins-Bold.ttf') format('truetype'); }
@font-face { font-family: 'Poppins'; font-weight: 600; font-display: swap; src: url('/v1/fonts/Poppins-SemiBold.ttf') format('truetype'); }
@font-face { font-family: 'Poppins'; font-weight: 400; font-display: swap; src: url('/v1/fonts/Poppins-Regular.ttf') format('truetype'); }
:root { color-scheme: dark; --bg: #0A0A0A; --panel: #131312; --line: #2A2A27; --text: #F5F5F2; --muted: #A9A9A3; --lime: #C6F432; --warn: #FFC94A; }
* { box-sizing: border-box; }
html { scroll-behavior: smooth; overflow-x: clip; background: var(--bg); }
body { position: relative; margin: 0; overflow-x: clip; color: var(--text); font: 400 16px/1.55 'Poppins', 'Segoe UI', system-ui, sans-serif; }
a { color: var(--lime); text-underline-offset: 3px; }
:focus-visible { outline: 2px solid var(--lime); outline-offset: 3px; border-radius: 6px; }
.wrap { width: min(1060px, 100% - 40px); margin-inline: auto; }
.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 22px 0; }
.brand { color: var(--text); font-weight: 700; font-size: 18px; text-decoration: none; } .brand b { color: var(--lime); } .brand span { color: var(--muted); font-weight: 400; }
/* The site's sky: soft lights that drift behind the page */
.sky { position: absolute; inset: 0; z-index: -1; overflow: hidden; pointer-events: none; }
.sky i { position: absolute; border-radius: 50%; animation: drift 24s ease-in-out infinite alternate; }
.sky i:nth-child(1) { left: -14vw; top: -120px; width: 720px; height: 720px; background: radial-gradient(closest-side, rgba(198,244,50,.2), transparent); }
.sky i:nth-child(2) { right: -16vw; top: 180px; width: 860px; height: 860px; background: radial-gradient(closest-side, rgba(255,107,74,.19), transparent); animation-duration: 31s; animation-direction: alternate-reverse; }
.sky i:nth-child(3) { left: 14vw; top: 620px; width: 900px; height: 900px; background: radial-gradient(closest-side, rgba(110,91,255,.22), transparent); animation-duration: 37s; }
.sky i:nth-child(4) { right: -10vw; top: 1180px; width: 760px; height: 760px; background: radial-gradient(closest-side, rgba(198,244,50,.13), transparent); animation-duration: 29s; }
@keyframes drift { to { transform: translate3d(70px, 50px, 0) scale(1.12); } }
.hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr); gap: 24px; align-items: center; padding: 26px 0 60px; }
h1 { margin: 0 0 16px; font-size: clamp(38px, 4.9vw, 58px); line-height: 1.04; letter-spacing: -.035em; } h1 span { display: block; } h1 span + span { color: var(--lime); }
.lead { margin: 0 0 26px; max-width: 30em; color: #C9C9C3; font-size: 18px; }
.go { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
a.big { padding: 14px 28px; border-radius: 999px; font-size: 16px; box-shadow: 0 10px 34px rgba(198,244,50,.24); transition: transform .2s, box-shadow .2s; } a.big:hover { transform: translateY(-2px); box-shadow: 0 14px 44px rgba(198,244,50,.36); }
.ghost { padding: 12px 22px; border: 1px solid #44443F; border-radius: 999px; background: rgba(10,10,10,.4); color: var(--text); font-size: 15px; font-weight: 600; text-decoration: none; } .ghost:hover { border-color: var(--lime); }
.promise { margin: 16px 0 0; color: var(--muted); font-size: 14px; }
/* The robot, with real cards floating around it */
.show { position: relative; height: 430px; } .show > * { position: absolute; }
.show::before { content: ''; position: absolute; left: 50%; top: 50%; width: 400px; height: 400px; margin: -200px; border-radius: 50%; background: radial-gradient(closest-side, rgba(198,244,50,.24), transparent); animation: glow 5s ease-in-out infinite alternate; }
.ring { left: 50%; top: 50%; width: 430px; height: 430px; margin: -215px; border: 1.5px dashed rgba(198,244,50,.28); border-radius: 50%; animation: turn 90s linear infinite; }
.bot { left: 50%; top: 50%; width: 330px; margin: -92px 0 0 -165px; overflow: visible; animation: float 7s ease-in-out infinite; }
.eyes { transform-box: fill-box; transform-origin: center; animation: blink 5.5s infinite; } .lamp { animation: lamp 2.4s ease-in-out infinite; }
.show img { border-radius: 20px; filter: drop-shadow(0 16px 30px rgba(0,0,0,.5)); animation: float 8s ease-in-out infinite; }
.show .a { left: 0; top: -14px; width: 300px; animation-delay: -2s; } .show .b { right: 0; top: 104px; width: 224px; animation-delay: -5s; animation-duration: 9s; } .show .c { right: 10px; bottom: 4px; width: 330px; animation-delay: -3.5s; animation-duration: 10s; }
@keyframes float { 50% { transform: translateY(-11px); } }
@keyframes glow { to { transform: scale(1.14); } }
@keyframes turn { to { transform: rotate(1turn); } }
@keyframes blink { 0%, 94%, 100% { transform: none; } 97% { transform: scaleY(.08); } }
@keyframes lamp { 50% { opacity: .45; } }
.top { margin-bottom: 20px; scroll-margin-top: 20px; } .top p { margin: 0; color: #C9C9C3; }
h2 { margin: 0 0 6px; font-size: clamp(26px, 3.4vw, 34px); line-height: 1.2; letter-spacing: -.01em; }
.tool { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); border: 1px solid var(--line); border-radius: 22px; overflow: clip; background: rgba(19,19,18,.82); box-shadow: 0 30px 80px rgba(0,0,0,.35); }
.form { padding: 26px; display: grid; gap: 20px; align-content: start; }
.first { display: grid; gap: 10px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 14px; background: rgba(10,10,10,.5); font-size: 14px; } .first p { margin: 0; } .first.ok { border-color: rgba(198,244,50,.45); } .first.ok p::before { content: '✓ '; color: var(--lime); font-weight: 700; } .first.ok .set { display: none; } .first.no { border-color: var(--warn); }
.pill { padding: 6px 14px; border: 1px solid #44443F; border-radius: 999px; background: none; color: var(--text); font-size: 14px; text-decoration: none; } .pill:hover { border-color: var(--lime); }
.discord { display: flex; gap: 10px; align-items: center; justify-content: center; width: 100%; padding: 12px 16px; border: 0; border-radius: 12px; background: #5865F2; color: #fff; font-weight: 600; } .discord:hover { background: #4752C4; } .discord svg { width: 22px; height: 22px; } .discord + .help { margin-bottom: 18px; }
.form label.top, legend, .models { display: block; margin: 0 0 8px; padding: 0; font-size: 14px; font-weight: 600; }
input[type=text] { width: 100%; padding: 12px 14px; border: 1px solid #44443F; border-radius: 12px; background: var(--bg); color: var(--text); font: inherit; font-variant-numeric: tabular-nums; }
.help { margin: 8px 0 0; color: var(--muted); font-size: 13px; } .help.bad { color: var(--warn); }
fieldset { margin: 0; padding: 0; border: 0; min-width: 0; } .set { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.chip, .sw { position: relative; cursor: pointer; } .chip input, .sw input[type=radio] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.chip span { display: block; padding: 7px 14px; border: 1px solid #44443F; border-radius: 999px; font-size: 14px; }
.chip:hover span { border-color: var(--muted); } .chip input:checked + span { background: var(--lime); border-color: var(--lime); color: #0A0A0A; font-weight: 600; }
.chip input:focus-visible + span, .sw input:focus-visible + svg { outline: 2px solid var(--lime); outline-offset: 3px; }
.sw svg { display: block; width: 32px; height: 32px; border-radius: 50%; border: 2px solid transparent; } .sw input:checked + svg { border-color: var(--text); }
.own { display: flex; align-items: center; gap: 8px; color: var(--muted); font-size: 13px; cursor: pointer; } .own input { width: 34px; height: 30px; padding: 0; border: 0; background: none; cursor: pointer; }
/* A fake scene behind the card, so the see-through themes show what they do */
.stage { display: grid; grid-template: 1fr auto / minmax(0, 1fr); min-width: 0; min-height: 380px; border-left: 1px solid var(--line); }
.view { display: grid; grid-template: auto 1fr / minmax(0, 1fr); background: #39304F linear-gradient(130deg, #17606B, #4B3A8F, #B04A4A, #5B7A1E, #17606B) 0 0 / 320% 320%; animation: scene 26s ease-in-out infinite alternate; }
@keyframes scene { to { background-position: 100% 100%; } }
.view.light { background-image: linear-gradient(130deg, #DDF0E4, #E4E0F7, #F8E0D9, #EDF5CF, #DDF0E4); }
.bar { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; justify-content: space-between; padding: 16px 18px; } .bar .tabs { margin: 0; padding: 3px; border-radius: 10px; background: #0A0A0A; }
details summary { cursor: pointer; font-size: 14px; font-weight: 600; } .ticks { display: grid; gap: 9px; margin-top: 12px; } .ticks label { display: flex; gap: 10px; align-items: center; font-size: 14px; cursor: pointer; } .ticks input { width: 18px; height: 18px; margin: 0; accent-color: var(--lime); }
.ticks label[hidden] { display: none; }
.tag { padding: 4px 12px; border-radius: 999px; background: #0A0A0A; color: var(--text); font-size: 13px; }
.tag.live::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 50%; background: var(--lime); }
.shot { display: grid; place-items: center; padding: 10px 22px 24px; } .shot img { display: block; max-width: 100%; height: auto; }
.code { padding: 16px 18px 18px; background: #0A0A0A; border-top: 1px solid var(--line); }
[hidden] { display: none !important; }
.code:has(button:disabled) :is(pre, code) { white-space: normal; }
.tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
button { font: inherit; cursor: pointer; } .tabs button { padding: 4px 12px; border: 0; border-radius: 8px; background: none; color: var(--muted); font-size: 14px; } .tabs button[aria-pressed=true] { background: #2A2A27; color: var(--text); }
.line { display: flex; gap: 12px; align-items: center; } .line code { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: thin; scrollbar-color: #44443F transparent; white-space: nowrap; padding: 4px 0; color: #DADAD4; font: 13px/1.6 ui-monospace, Consolas, monospace; }
.main { padding: 9px 18px; border: 0; border-radius: 10px; background: var(--lime); color: #0A0A0A; font-size: 14px; font-weight: 600; white-space: nowrap; text-decoration: none; display: inline-block; } .main:disabled { opacity: .4; cursor: default; }
.check { margin: 72px 0; padding: 30px; border: 1px solid var(--line); border-radius: 22px; background: rgba(19,19,18,.72); } .check > p { margin: 0 0 20px; color: #C9C9C3; } .check > p:last-of-type { margin-bottom: 0; }
.rows { margin: 0; border-top: 1px solid var(--line); } .row { display: grid; grid-template-columns: 190px 140px minmax(0, 1fr); gap: 6px 20px; padding: 15px 0; border-bottom: 1px solid var(--line); }
.row dt { font-weight: 600; } .row dd { margin: 0; } .row .got { color: var(--muted); } .row .got.ok { color: var(--lime); } .row .why { color: var(--muted); font-size: 15px; } .row .why:empty { display: none; }
.more { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; margin-bottom: 64px; } .more h3 { margin: 0 0 6px; font-size: 18px; } .more p { margin: 0 0 10px; color: var(--muted); font-size: 15px; }
footer { display: flex; flex-wrap: wrap; gap: 10px 24px; padding: 24px 0 40px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; } footer p { margin: 0 auto 0 0; }
/* The form is long: the card and its line stay in sight while choosing */
@media (min-width: 801px) { .shot { place-items: start center; padding: 40px 22px 60px; } .shot img { position: sticky; top: calc(45vh - 64px); } .code { position: sticky; bottom: 0; } }
@media (max-width: 800px) { .tool, .more { grid-template-columns: minmax(0, 1fr); } .stage { display: contents; } .view { order: -1; position: sticky; top: 0; z-index: 2; border-bottom: 1px solid var(--line); border-radius: 21px 21px 0 0; } .bar { padding: 10px 12px; } .bar .tabs button { padding: 4px 9px; font-size: 13px; } .shot { padding: 2px 16px 14px; } .code { order: 2; } #make { scroll-margin-top: 14px; } .form { padding: 20px; } .row { grid-template-columns: 1fr auto; } .row .why { grid-column: 1 / -1; } .check { margin: 52px 0; padding: 22px 20px; } .hero { grid-template-columns: minmax(0, 1fr); padding: 12px 0 44px; } .show { height: 330px; width: min(100%, 460px); margin-inline: auto; } .ring { width: 310px; height: 310px; margin: -155px; } .bot { width: 230px; margin: -58px 0 0 -115px; } .show .a { width: 62%; } .show .b { width: 48%; top: 76px; } .show .c { width: 70%; right: 0; } }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } *, *::before { animation: none !important; transition: none !important; } }
</style>
</head>
<body>
<div class="sky" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
<div class="wrap">
<header><a class="brand" href="${lang === 'fr' ? 'https://noryxbot.com/fr/' : 'https://noryxbot.com/'}">noryx<b>bot</b> <span>presence</span></a><a href="/?lang=${other}" hreflang="${other}" lang="${other}">${t.other}</a></header>
<main>
<section class="hero">
<div><h1><span>${t.h1[0]}</span> <span>${t.h1[1]}</span></h1>
<p class="lead">${t.lead}</p>
<div class="go"><a class="main big" href="#make">${t.go}</a><a class="ghost" href="${t.aboutUrl}">${t.about}</a></div>
<p class="promise">${t.promise}</p></div>
<div class="show" aria-hidden="true"><span class="ring"></span>${ROBOT}
<img class="a" src="/v1/example/card.svg?lang=${lang}&amp;theme=midnight&amp;accent=cyan" width="460" height="128" alt="">
<img class="b" src="/v1/example/card.svg?lang=${lang}&amp;size=compact&amp;show=custom&amp;accent=coral" width="340" height="64" alt="">
<img class="c" src="/v1/example/card.svg?lang=${lang}&amp;size=spotify&amp;accent=violet" width="460" height="112" alt=""></div>
</section>
<div class="top" id="make"><h2>${t.make}</h2><p>${t.makeLead}</p></div>
<section class="tool" aria-label="${t.previewAlt}">
<form class="form" id="form">
<div class="first" id="first"><p>${t.first}</p><div class="set">${SERVERS.map(([name, url]) => `<a class="pill" href="${url}" target="_blank" rel="noopener">${name}</a>`).join('')}</div></div>
<div>${clientId ? `<button type="button" class="discord" id="discord"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.3 18.3 0 0 0-5.6 0L8.6 3a19.7 19.7 0 0 0-4.9 1.4C.5 9-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2.1a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4a12.9 12.9 0 0 1-2 1l1.3 2.1a19.8 19.8 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg>${t.discord}</button><p class="help">${t.discordHelp}</p>` : ''}<label class="top" for="id">${t.idLabel}</label><input id="id" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="24" placeholder="123456789012345678" aria-describedby="help"><p class="help" id="help" aria-live="polite">${t.idHelp}</p></div>
<div role="group" aria-labelledby="models"><p class="models" id="models">${t.models}</p><div class="set">${Object.entries(t.modelNames).map(([k, v]) => `<button type="button" class="pill" data-model="${k}">${v}</button>`).join('')}</div></div>
<fieldset><legend>${t.size}</legend><div class="set">${choices('size', Object.entries(t.sizes), 'card')}</div></fieldset>
<fieldset><legend>${t.theme}</legend><div class="set">${choices('theme', THEMES.map((k) => [k, t.themes[k]]), 'dark')}</div></fieldset>
<fieldset><legend>${t.accent}</legend><div class="set">${swatches}<label class="own"><input type="color" id="own" value="#ff8800">${t.custom}</label></div></fieldset>
<fieldset><legend>${t.cardLang}</legend><div class="set">${choices('lang', [['fr', 'Français'], ['en', 'English']], lang)}</div></fieldset>
<details><summary>${t.hide}</summary><div class="ticks">${Object.entries(t.hides).map(([k, v]) => `<label><input type="checkbox" name="hide" value="${k}">${v}</label>`).join('')}</div></details>
</form>
<div class="stage">
<div class="view" id="view"><div class="bar"><span class="tag" id="tag">${t.example}</span><div class="tabs" id="shows" role="group" aria-label="${t.showLabel}">${Object.entries(t.shows).map(([k, v]) => `<button type="button" data-show="${k}" aria-pressed="${k === 'game'}">${v}</button>`).join('')}</div></div>
<div class="shot"><img id="shot" src="/v1/example/card.svg?lang=${lang}" width="460" height="128" alt="${t.previewAlt}"></div></div>
<div class="code"><div class="tabs" id="formats">${Object.entries(t.formats).map(([k, v]) => `<button type="button" data-format="${k}" aria-pressed="${k === 'html'}">${v}</button>`).join('')}</div>
<div class="line"><code id="line" tabindex="0">${t.lineHelp}</code><button type="button" class="main" id="copy" disabled>${t.copy}</button></div></div>
</div>
</section>
<section class="check"><h2>${t.checkTitle}</h2><p id="lead">${t.checkLead} ${t.checkEmpty}</p>
<dl class="rows" id="rows" hidden>${Object.entries(t.rows)
    .map(([k, v]) => `<div class="row" id="row-${k}"><dt>${v}</dt><dd class="got"></dd><dd class="why"></dd></div>`)
    .join('')}</dl>
<p class="help" id="links" hidden><a href="https://support.discord.com/hc/articles/38859942749463">${t.profileLink}</a> · <a href="https://support.discord.com/hc/articles/7931156448919">${t.activityLink}</a></p></section>
<section class="more">${t.more.map(([h, p, a, url]) => `<div><h3>${h}</h3><p>${p}</p><a href="${url}">${a}</a></div>`).join('')}</section>
</main>
<footer><p>${t.by}</p><a href="https://discord.gg/7mTwmWcfcc">${t.join}</a><a href="https://studiozeratik.com/status/">${t.status}</a><a href="https://github.com/Studio-Zeratik/noryx-presence">${t.code}</a></footer>
</div>
<script nonce="${NONCE}">
(function () {
  var D = ${data};
  var t = D.t;
  var $ = function (id) { return document.getElementById(id); };
  var SIZES = { card: [460, 128], compact: [340, 64], spotify: [460, 112] };
  var own = false;
  var format = 'html';
  var show = 'game';
  // What each size can hide
  var FITS = { card: ['activity', 'spotify', 'elapsed', 'art', 'custom', 'hint'], compact: ['activity', 'spotify', 'elapsed', 'custom'], spotify: ['elapsed', 'art', 'hint'] };
  var ws = null, beat = null, retry = null, followed = '';

  ${clientId ? DISCORD_RETURN : ''}
  function pick(name) { var x = document.querySelector('input[name=' + name + ']:checked'); return x ? x.value : ''; }
  function id() { return $('id').value.replace(/\\s/g, ''); }
  function valid() { return /^\\d{17,20}$/.test(id()); }
  function query() {
    var q = 'lang=' + pick('lang');
    if (pick('theme') !== 'dark') q += '&theme=' + pick('theme');
    var accent = own ? $('own').value.slice(1) : pick('accent');
    if (accent !== 'lime') q += '&accent=' + accent;
    if (pick('size') !== 'card') q += '&size=' + pick('size');
    var hidden = [].filter.call(document.querySelectorAll('input[name=hide]:checked'), function (x) { return FITS[pick('size')].indexOf(x.value) >= 0; }).map(function (x) { return x.value; });
    if (hidden.length) q += '&hide=' + hidden.join(',');
    return q;
  }
  function draw() {
    var ok = valid();
    var size = SIZES[pick('size')];
    var q = query();
    var url = location.origin + '/v1/users/' + id() + '/card.' + (format === 'png' ? 'png' : 'svg') + '?' + q;
    var img = $('shot');
    img.width = size[0];
    img.height = size[1];
    img.src = ok ? '/v1/users/' + id() + '/card.svg?' + q + '&t=' + Date.now() : '/v1/example/card.svg?' + q + '&show=' + show;
    $('shows').hidden = ok;
    document.querySelectorAll('input[name=hide]').forEach(function (x) { x.parentNode.hidden = FITS[pick('size')].indexOf(x.value) < 0; });
    // The Spotify card only knows two situations
    var two = pick('size') === 'spotify';
    document.querySelectorAll('[data-show]').forEach(function (x) { x.hidden = two && (x.dataset.show === 'game' || x.dataset.show === 'custom'); x.setAttribute('aria-pressed', String(x.dataset.show === show)); });
    $('view').className = 'view' + (pick('theme') === 'light' ? ' light' : '');
    $('tag').textContent = ok ? t.real : t.example;
    $('tag').className = 'tag' + (ok ? ' live' : '');
    $('line').textContent = !ok ? t.lineHelp : format === 'md' ? '![' + t.alt + '](' + url + ')' : '<img src="' + url + '" alt="' + t.alt + '" width="' + size[0] + '" height="' + size[1] + '">';
    $('copy').disabled = !ok;
    [].forEach.call($('formats').children, function (x) { x.setAttribute('aria-pressed', String(x.dataset.format === format)); });
  }
  /** The step about the servers. on: true (member), false (not found), null (unknown) */
  function first(on) {
    $('first').className = 'first' + (on === null ? '' : on ? ' ok' : ' no');
    $('first').children[0].textContent = on === null ? t.first : on ? t.firstOk : t.firstNo;
  }

  function row(key, got, ok, why) {
    var r = $('row-' + key);
    r.hidden = got === null;
    r.children[1].textContent = got || '';
    r.children[1].className = 'got' + (ok ? ' ok' : '');
    r.children[2].textContent = why || '';
  }
  /** What was received, and what the missing parts can mean. p: the presence, null when not tracked */
  function explain(p) {
    first(!!p);
    $('rows').hidden = false;
    $('links').hidden = !p;
    $('lead').textContent = t.checkLead;
    row('member', p ? t.on : t.off, !!p, p ? t.memberOk : t.memberNo);
    var off = !p || p.discord_status === 'offline';
    row('status', p ? t.statuses[p.discord_status] : null, !off, p && off ? t.offline : '');
    var doing = !off && p.activities.some(function (a) { return a.type !== 4 && a.type !== 6 && !(a.type === 2 && a.name === 'Spotify'); });
    row('activity', off ? null : doing ? t.yes : t.no, doing, doing ? '' : t.activityNo);
    row('spotify', off ? null : p.spotify ? t.yes : t.no, !off && !!p.spotify, !off && p.spotify ? '' : t.spotifyNo);
    row('custom', off ? null : p.custom_status ? t.yes : t.no, !off && !!p.custom_status, !off && p.custom_status ? '' : t.customNo);
  }
  function trouble(text) {
    first(null);
    $('rows').hidden = true;
    $('links').hidden = true;
    $('lead').textContent = text;
  }

  function leave() {
    clearInterval(beat);
    clearTimeout(retry);
    if (ws) { ws.onclose = ws.onmessage = null; ws.close(); ws = null; }
  }
  /** Reads the presence, then follows it live */
  function follow(who) {
    leave();
    followed = who;
    if (!who) return trouble(t.checkLead + ' ' + t.checkEmpty);
    var later = function (text) { trouble(text); retry = setTimeout(function () { follow(who); draw(); }, 5000); };
    fetch('/v1/users/' + who, { cache: 'no-store' }).then(function (r) {
      if (followed !== who) return;
      if (r.status === 404) explain(null);
      else if (r.status === 503) return later(t.starting);
      else if (!r.ok) return later(t.failed);
      else return r.json().then(function (j) { if (followed === who) { explain(j.data); listen(who); } });
      // Not tracked yet: joining the server shows up by itself
      listen(who);
    }).catch(function () { if (followed === who) later(t.failed); });
  }
  function listen(who) {
    leave();
    ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/socket');
    ws.onmessage = function (e) {
      var m = JSON.parse(e.data);
      if (m.op === 1) {
        ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: who } }));
        beat = setInterval(function () { ws.send('{"op":3}'); }, m.d.heartbeat_interval * 0.8);
      } else if (m.t === 'PRESENCE_UPDATE') { explain(m.d); draw(); }
      else if (m.t === 'PRESENCE_REMOVE') { explain(null); draw(); }
    };
    ws.onclose = function () { clearInterval(beat); retry = setTimeout(function () { follow(who); draw(); }, 5000); };
  }

  $('id').addEventListener('input', function () {
    var bad = id() !== '' && !valid();
    $('help').textContent = bad ? t.idBad : t.idHelp;
    $('help').className = 'help' + (bad ? ' bad' : '');
    $('id').setAttribute('aria-invalid', String(bad));
    var who = valid() ? id() : '';
    if (who !== followed) follow(who);
    draw();
  });
  $('form').addEventListener('submit', function (e) { e.preventDefault(); });
  $('form').addEventListener('change', function (e) {
    if (e.target.name === 'accent') own = false;
    if (e.target.name === 'size') {
      if (e.target.value === 'spotify') show = show === 'quiet' ? 'quiet' : 'spotify';
    }
    if (e.target.type === 'radio' || e.target.name === 'hide') draw();
  });
  function mine() {
    own = true;
    var x = document.querySelector('input[name=accent]:checked');
    if (x) x.checked = false;
    draw();
  }
  $('own').addEventListener('change', mine);
  $('shows').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    show = b.dataset.show;
    draw();
  });
  // The main button goes straight to the field
  document.querySelector('.big').addEventListener('click', function () { setTimeout(function () { $('id').focus({ preventScroll: true }); }, 500); });
  $('formats').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    format = b.dataset.format;
    draw();
  });
  $('copy').addEventListener('click', function () {
    var b = this;
    navigator.clipboard.writeText($('line').textContent).then(function () { b.textContent = t.copied; }, function () { b.textContent = t.copyFail; });
    setTimeout(function () { b.textContent = t.copy; }, 2000);
  });
  // Templates: a good start for each place, everything can still be changed
  var MODELS = { github: ['card', 'dark', 'lime', 'md'], stream: ['spotify', 'midnight', 'violet', 'html'], team: ['compact', 'light', 'blue', 'html'] };
  $('form').addEventListener('click', function (e) {
    var b = e.target.closest('[data-model]');
    if (!b) return;
    var m = MODELS[b.dataset.model];
    ['size', 'theme', 'accent'].forEach(function (name, i) { document.querySelector('input[name=' + name + '][value=' + m[i] + ']').checked = true; });
    own = false;
    format = m[3];
    show = m[0] === 'spotify' ? 'spotify' : 'game';
    draw();
  });
  if (D.clientId) {
    $('discord').addEventListener('click', function () {
      var state = [].map.call(crypto.getRandomValues(new Uint8Array(16)), function (n) { return n.toString(16).padStart(2, '0'); }).join('');
      sessionStorage.setItem('np-discord', JSON.stringify({ state: state, lang: D.lang }));
      location.href = 'https://discord.com/oauth2/authorize?' + new URLSearchParams({ client_id: D.clientId, response_type: 'token', redirect_uri: location.origin + '/', scope: 'identify', state: state });
    });
    discordReturn(window, D.lang, function (who) {
      $('id').value = who;
      $('id').dispatchEvent(new Event('input'));
      $('help').textContent = t.discordOk;
      $('make').scrollIntoView();
    }, function () {
      $('help').textContent = t.discordFail;
      $('help').className = 'help bad';
      $('make').scrollIntoView();
    });
  }
  // A page kept by the browser can come back with an ID already typed
  if (valid()) follow(id());
  draw();
})();
</script>
</body>
</html>`;
}

export function homePage(lang: Lang, clientId?: string): { html: string; nonce: string } {
  const key = `${lang} ${clientId ?? ''}`;
  let page = pages.get(key);
  if (!page) pages.set(key, (page = build(lang, clientId)));
  const nonce = randomBytes(16).toString('base64');
  return { html: page.replaceAll(NONCE, nonce), nonce };
}
