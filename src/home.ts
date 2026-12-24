/**
 * Home page of the service (presence.noryxbot.com): see your real card live, choose its look, copy the line, and
 * understand why something is missing from it. In French or in English.
 *
 * The ID typed there goes nowhere but to this service's own API: it is not stored and not put in the page's address.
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
    title: 'NoryxBot Presence : ton statut Discord, en direct sur ton site',
    lead: 'Ton statut, ton jeu et ta musique Spotify dans une carte qui se met à jour toute seule. Gratuit, sans clé.',
    h1: 'Ton Discord, en direct partout.',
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
      ['Pour ton stream', 'Overlay OBS et bannière de tes réseaux, à préparer dans ton compte NoryxBot.', 'Ouvrir les outils OBS', 'https://noryxbot.com/fr/presence/'],
      ['Pour les développeurs', 'API publique et mises à jour en direct, au même format que Lanyard.', 'Lire la documentation', 'https://github.com/Studio-Zeratik/noryx-presence#the-api'],
      ['Ta vie privée', 'Tout reste en mémoire, rien sur disque. Quitte nos serveurs et tes données disparaissent aussitôt.', 'Lire la politique', 'https://noryxbot.com/fr/bot/confidentialite/'],
    ],
    join: 'Rejoindre NoryxBot', status: 'État du service', code: 'Code source',
    by: 'Un service de Studio Zératik, hébergé au Québec.',
    other: 'English',
  },
  en: {
    title: 'NoryxBot Presence: your live Discord status on your website',
    lead: 'Your status, your game and your Spotify music in a card that updates by itself. Free, no key.',
    h1: 'Your Discord, live everywhere.',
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
      ['For your stream', 'OBS overlay and a banner of your networks, set up in your NoryxBot account.', 'Open the OBS tools', 'https://noryxbot.com/presence/'],
      ['For developers', 'Public API and live updates, in the same format as Lanyard.', 'Read the documentation', 'https://github.com/Studio-Zeratik/noryx-presence#the-api'],
      ['Your privacy', 'Everything stays in memory, nothing on disk. Leave our servers and your data is gone right away.', 'Read the policy', 'https://noryxbot.com/bot/privacy/'],
    ],
    join: 'Join NoryxBot', status: 'Service status', code: 'Source code',
    by: 'A service by Studio Zératik, hosted in Québec.',
    other: 'Français',
  },
};

const NONCE = '@@nonce@@';
const pages = new Map<Lang, string>();

const choices = (name: string, items: [string, string][], checked: string) =>
  items.map(([value, label]) => `<label class="chip"><input type="radio" name="${name}" value="${value}"${value === checked ? ' checked' : ''}><span>${label}</span></label>`).join('');

function build(lang: Lang): string {
  const t = T[lang];
  const other = lang === 'fr' ? 'en' : 'fr';
  const swatches = Object.entries(ACCENTS)
    .map(([k, v]) => `<label class="sw" title="${t.accents[k as keyof typeof ACCENTS]}"><input type="radio" name="accent" value="${k}"${k === 'lime' ? ' checked' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="${v.dark}"/></svg><span class="vh">${t.accents[k as keyof typeof ACCENTS]}</span></label>`)
    .join('');
  // What the script needs; the texts are ours, and "<" can't close the element
  const data = JSON.stringify({ lang, t: { ...t, more: undefined } }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${lang === 'fr' ? 'fr-CA' : 'en-CA'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title}</title>
<meta name="description" content="${t.lead}">
<meta name="theme-color" content="#0A0A0A">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%230A0A0A'/%3E%3Ccircle cx='16' cy='16' r='7' fill='%23C6F432'/%3E%3C/svg%3E">
<style nonce="${NONCE}">
@font-face { font-family: 'Poppins'; font-weight: 700 900; font-display: swap; src: url('/v1/fonts/Poppins-Bold.ttf') format('truetype'); }
@font-face { font-family: 'Poppins'; font-weight: 600; font-display: swap; src: url('/v1/fonts/Poppins-SemiBold.ttf') format('truetype'); }
@font-face { font-family: 'Poppins'; font-weight: 400; font-display: swap; src: url('/v1/fonts/Poppins-Regular.ttf') format('truetype'); }
:root { color-scheme: dark; --bg: #0A0A0A; --panel: #131312; --line: #2A2A27; --text: #F5F5F2; --muted: #A9A9A3; --lime: #C6F432; --warn: #FFC94A; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 400 16px/1.55 'Poppins', 'Segoe UI', system-ui, sans-serif; }
a { color: var(--lime); text-underline-offset: 3px; }
:focus-visible { outline: 2px solid var(--lime); outline-offset: 3px; border-radius: 6px; }
.wrap { width: min(1060px, 100% - 40px); margin-inline: auto; }
.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 22px 0; }
.brand { color: var(--text); font-weight: 700; font-size: 18px; text-decoration: none; } .brand b { color: var(--lime); } .brand span { color: var(--muted); font-weight: 400; }
h1 { margin: 34px 0 10px; max-width: 14em; font-size: clamp(32px, 5.4vw, 54px); line-height: 1.08; letter-spacing: -.025em; text-wrap: balance; }
.lead { margin: 0 0 34px; max-width: 36em; color: var(--muted); font-size: 18px; }
h2 { margin: 0 0 6px; font-size: 25px; line-height: 1.2; letter-spacing: -.01em; }
.tool { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); border: 1px solid var(--line); border-radius: 22px; overflow: hidden; background: var(--panel); }
.form { padding: 26px; display: grid; gap: 20px; align-content: start; }
.form label.top, legend { display: block; margin-bottom: 8px; padding: 0; font-size: 14px; font-weight: 600; }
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
.stage { display: grid; grid-template: auto 1fr auto / minmax(0, 1fr); min-width: 0; min-height: 380px; border-left: 1px solid var(--line); background: #1B2A3A linear-gradient(160deg, #22495A 0%, #39304F 55%, #6B3B3A 100%); }
.stage.light { background: #DDE4E8 linear-gradient(160deg, #E8EEF0, #CBD6DC); }
.tag { justify-self: start; margin: 18px; padding: 4px 12px; border-radius: 999px; background: #0A0A0A; color: var(--text); font-size: 13px; }
.tag.live::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 50%; background: var(--lime); }
.shot { display: grid; place-items: center; padding: 10px 22px 24px; } .shot img { display: block; max-width: 100%; height: auto; }
.code { padding: 16px 18px 18px; background: #0A0A0A; border-top: 1px solid var(--line); }
.tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
button { font: inherit; cursor: pointer; } .tabs button { padding: 4px 12px; border: 0; border-radius: 8px; background: none; color: var(--muted); font-size: 14px; } .tabs button[aria-pressed=true] { background: #2A2A27; color: var(--text); }
.line { display: flex; gap: 12px; align-items: center; } .line code { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: thin; scrollbar-color: #44443F transparent; white-space: nowrap; padding: 4px 0; color: #DADAD4; font: 13px/1.6 ui-monospace, Consolas, monospace; }
.main { padding: 9px 18px; border: 0; border-radius: 10px; background: var(--lime); color: #0A0A0A; font-size: 14px; font-weight: 600; white-space: nowrap; text-decoration: none; display: inline-block; } .main:disabled { opacity: .4; cursor: default; }
.check { margin: 72px 0; } .check > p { margin: 0 0 20px; color: var(--muted); }
.rows { margin: 0; border-top: 1px solid var(--line); } .row { display: grid; grid-template-columns: 190px 140px minmax(0, 1fr); gap: 6px 20px; padding: 15px 0; border-bottom: 1px solid var(--line); }
.row dt { font-weight: 600; } .row dd { margin: 0; } .row .got { color: var(--muted); } .row .got.ok { color: var(--lime); } .row .why { color: var(--muted); font-size: 15px; } .row .why:empty { display: none; }
.more { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 32px; margin-bottom: 64px; } .more h3 { margin: 0 0 6px; font-size: 18px; } .more p { margin: 0 0 10px; color: var(--muted); font-size: 15px; }
footer { display: flex; flex-wrap: wrap; gap: 10px 24px; padding: 24px 0 40px; border-top: 1px solid var(--line); color: var(--muted); font-size: 14px; } footer p { margin: 0 auto 0 0; }
@media (max-width: 800px) { .tool, .more { grid-template-columns: minmax(0, 1fr); } .stage { border-left: 0; border-top: 1px solid var(--line); min-height: 0; } .form { padding: 20px; } .row { grid-template-columns: 1fr auto; } .row .why { grid-column: 1 / -1; } .check { margin: 52px 0; } h1 { margin-top: 18px; } }
</style>
</head>
<body>
<div class="wrap">
<header><a class="brand" href="${lang === 'fr' ? 'https://noryxbot.com/fr/' : 'https://noryxbot.com/'}">noryx<b>bot</b> <span>presence</span></a><a href="/?lang=${other}" hreflang="${other}" lang="${other}">${t.other}</a></header>
<main>
<h1>${t.h1}</h1>
<p class="lead">${t.lead}</p>
<section class="tool" aria-label="${t.previewAlt}">
<form class="form" id="form">
<div><label class="top" for="id">${t.idLabel}</label><input id="id" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="24" placeholder="123456789012345678" aria-describedby="help"><p class="help" id="help" aria-live="polite">${t.idHelp}</p></div>
<fieldset><legend>${t.size}</legend><div class="set">${choices('size', Object.entries(t.sizes), 'card')}</div></fieldset>
<fieldset><legend>${t.theme}</legend><div class="set">${choices('theme', THEMES.map((k) => [k, t.themes[k]]), 'dark')}</div></fieldset>
<fieldset><legend>${t.accent}</legend><div class="set">${swatches}<label class="own"><input type="color" id="own" value="#ff8800">${t.custom}</label></div></fieldset>
</form>
<div class="stage" id="stage">
<span class="tag" id="tag">${t.example}</span>
<div class="shot"><img id="shot" src="/v1/example/card.svg?lang=${lang}" width="460" height="128" alt="${t.previewAlt}"></div>
<div class="code"><div class="tabs">${Object.entries(t.formats).map(([k, v]) => `<button type="button" data-format="${k}" aria-pressed="${k === 'html'}">${v}</button>`).join('')}</div>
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
  var ws = null, beat = null, retry = null, followed = '';

  function pick(name) { var x = document.querySelector('input[name=' + name + ']:checked'); return x ? x.value : ''; }
  function id() { return $('id').value.replace(/\\s/g, ''); }
  function valid() { return /^\\d{17,20}$/.test(id()); }
  function query() {
    var q = 'lang=' + D.lang;
    if (pick('theme') !== 'dark') q += '&theme=' + pick('theme');
    var accent = own ? $('own').value.slice(1) : pick('accent');
    if (accent !== 'lime') q += '&accent=' + accent;
    if (pick('size') !== 'card') q += '&size=' + pick('size');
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
    img.src = ok ? '/v1/users/' + id() + '/card.svg?' + q + '&t=' + Date.now() : '/v1/example/card.svg?' + q;
    $('stage').className = 'stage' + (pick('theme') === 'light' ? ' light' : '');
    $('tag').textContent = ok ? t.real : t.example;
    $('tag').className = 'tag' + (ok ? ' live' : '');
    $('line').textContent = !ok ? t.lineHelp : format === 'md' ? '![' + t.alt + '](' + url + ')' : '<img src="' + url + '" alt="' + t.alt + '" width="' + size[0] + '" height="' + size[1] + '">';
    $('copy').disabled = !ok;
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
    if (e.target.type === 'radio') draw();
  });
  function mine() {
    own = true;
    var x = document.querySelector('input[name=accent]:checked');
    if (x) x.checked = false;
    draw();
  }
  $('own').addEventListener('change', mine);
  document.querySelector('.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    format = b.dataset.format;
    [].forEach.call(this.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    draw();
  });
  $('copy').addEventListener('click', function () {
    var b = this;
    navigator.clipboard.writeText($('line').textContent).then(function () { b.textContent = t.copied; }, function () { b.textContent = t.copyFail; });
    setTimeout(function () { b.textContent = t.copy; }, 2000);
  });
  // A page kept by the browser can come back with an ID already typed
  if (valid()) follow(id());
  draw();
})();
</script>
</body>
</html>`;
}

export function homePage(lang: Lang): { html: string; nonce: string } {
  let page = pages.get(lang);
  if (!page) pages.set(lang, (page = build(lang)));
  const nonce = randomBytes(16).toString('base64');
  return { html: page.replaceAll(NONCE, nonce), nonce };
}
