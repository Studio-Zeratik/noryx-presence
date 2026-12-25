/**
 * Settings, read once from the environment (.env on a computer, the service file on the server).
 * Missing required values stop the program with a clear message.
 */
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');

const value = (name: string): string | undefined => {
  const v = process.env[name]?.trim();
  return v ? v : undefined;
};

export class ConfigError extends Error {}

const LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LEVELS)[number];

/** Official servers where joining turns presence tracking on: NoryxBot's and Studio Zératik's */
export const DEFAULT_GUILDS = ['1556972010754678807', '1463195333692752010'];

export interface PresenceConfig {
  token: string;
  guildIds: string[];
}

/** Where people's choices are read, and the secret shared with NoryxBot (choices.ts) */
export interface ChoicesLink {
  url: string;
  secret: string;
}

export const config = {
  logLevel: ((): LogLevel => {
    const v = value('LOG_LEVEL') ?? 'info';
    return (LEVELS as readonly string[]).includes(v) ? (v as LogLevel) : 'info';
  })(),

  presence(): PresenceConfig {
    const token = value('PRESENCE_BOT_TOKEN');
    if (!token) throw new ConfigError('Missing setting PRESENCE_BOT_TOKEN. Copy .env.example to .env and fill it in.');
    const guildIds = (value('PRESENCE_GUILD_IDS') ?? DEFAULT_GUILDS.join(','))
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!guildIds.length || guildIds.some((id) => !/^\d{17,20}$/.test(id))) {
      throw new ConfigError('PRESENCE_GUILD_IDS must be Discord server IDs separated by commas.');
    }
    return { token, guildIds };
  },

  /** Turns on "Continue with Discord" on the home page. Public (it is in every invite link of the bot), not a secret */
  clientId(): string | undefined {
    const id = value('PRESENCE_CLIENT_ID');
    if (id && !/^\d{17,20}$/.test(id)) throw new ConfigError('PRESENCE_CLIENT_ID must be the Application ID from the Discord Developer Portal.');
    return id;
  },

  /** The look and the privacy people chose on NoryxBot's dashboard; null: not used, everyone has the defaults */
  choices(): ChoicesLink | null {
    const secret = value('PRESENCE_LINK_SECRET');
    if (!secret) return null;
    if (secret.length < 32) throw new ConfigError('PRESENCE_LINK_SECRET must be 32 characters or more, the same as on NoryxBot.');
    const url = value('PRESENCE_LINK_URL') ?? 'https://api.noryxbot.com/link/presence/settings';
    if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(url)) throw new ConfigError('PRESENCE_LINK_URL must be an https:// address.');
    return { url, secret };
  },

  port(): number {
    const port = Number(value('PORT') ?? 3007);
    if (!Number.isInteger(port) || port <= 0) throw new ConfigError('PORT must be a port number, for example 3007.');
    return port;
  },

  /** Address the web server listens on: 127.0.0.1 behind a reverse proxy (default) */
  host: () => value('HOST') ?? '127.0.0.1',
};
