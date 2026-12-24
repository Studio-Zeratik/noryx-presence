/**
 * Who is tracked, and their latest presence. Memory only: nothing is written to disk.
 *
 * Opt-in rule: a person is tracked while they are a member of at least one of the allowed
 * servers (NoryxBot's or Studio Zératik's). Leaving all of them deletes their data at once.
 *
 * Discord sends one presence per server, and they can differ: activity sharing is set server by server, and a custom
 * status may be left out of one server only (profile privacy). So each server's version is kept, and put together.
 */
import { EventEmitter } from 'node:events';
import { mergePresences, samePresence, type PresenceData } from './snapshot.js';

interface TrackerEvents {
  /** New or changed presence */
  update: [userId: string, data: PresenceData];
  /** The person is no longer tracked (left every allowed server) */
  remove: [userId: string];
}

export class PresenceTracker extends EventEmitter<TrackerEvents> {
  /** What is shown for each person */
  private readonly data = new Map<string, PresenceData>();
  /** userId → allowed servers they are in → their presence as that server shows it (the latest received is last) */
  private readonly memberships = new Map<string, Map<string, PresenceData>>();

  /** False until the members were read once: until then, someone unknown may simply not be loaded yet */
  ready = false;

  isTracked(userId: string): boolean {
    return this.memberships.has(userId);
  }

  get(userId: string): PresenceData | null {
    return this.data.get(userId) ?? null;
  }

  get size(): number {
    return this.memberships.size;
  }

  /** The person is (still) a member of `guildId`; `snapshot` is their presence there. */
  join(userId: string, guildId: string, snapshot: PresenceData): void {
    if (!this.memberships.has(userId)) this.memberships.set(userId, new Map());
    this.set(userId, guildId, snapshot);
  }

  /** Presence changed in `guildId` (only for tracked people). */
  set(userId: string, guildId: string, snapshot: PresenceData): void {
    const guilds = this.memberships.get(userId);
    if (!guilds) return;
    // Deleted first, so the latest received is always the last one
    guilds.delete(guildId);
    guilds.set(guildId, snapshot);
    this.refresh(userId, guilds);
  }

  /** The person left `guildId` (or was removed). Deleted when they are in no allowed server. */
  leave(userId: string, guildId: string): void {
    const guilds = this.memberships.get(userId);
    if (!guilds?.delete(guildId)) return;
    if (guilds.size === 0) {
      this.memberships.delete(userId);
      this.data.delete(userId);
      this.emit('remove', userId);
    } else {
      // What only that server showed goes with it
      this.refresh(userId, guilds);
    }
  }

  /** The full member list of `guildId` was just read again: anyone no longer in it has left. */
  syncGuild(guildId: string, memberIds: ReadonlySet<string>): void {
    for (const [userId, guilds] of [...this.memberships]) if (guilds.has(guildId) && !memberIds.has(userId)) this.leave(userId, guildId);
  }

  /** NoryxBot Presence lost access to a whole server: everyone only there is removed. */
  dropGuild(guildId: string): void {
    for (const userId of [...this.memberships.keys()]) this.leave(userId, guildId);
  }

  private refresh(userId: string, guilds: Map<string, PresenceData>): void {
    const next = mergePresences([...guilds.values()].reverse());
    const before = this.data.get(userId);
    if (before && samePresence(before, next)) return;
    this.data.set(userId, next);
    this.emit('update', userId, next);
  }
}
