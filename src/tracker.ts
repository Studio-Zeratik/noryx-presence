/**
 * Who is tracked, and their latest presence. Memory only: nothing is written to disk.
 *
 * Opt-in rule: a person is tracked while they are a member of at least one of the allowed
 * servers (NoryxBot's or Studio Zératik's). Leaving all of them deletes their data at once.
 *
 * Discord sends one presence per server, and they can differ: activity sharing is set server by server, and a custom
 * status may be left out of one server only (profile privacy). So each server's version is kept, and put together.
 *
 * What the person chose on their dashboard (choices.ts) is applied here, before anything is shown: someone who turned
 * their presence off is, for everyone, the same as someone who is not tracked.
 */
import { EventEmitter } from 'node:events';
import type { Choices } from './choices.js';
import { mergePresences, samePresence, withoutHidden, type PresenceData } from './snapshot.js';

interface TrackerEvents {
  /** New or changed presence */
  update: [userId: string, data: PresenceData];
  /** The person is no longer shown (left every allowed server, or turned their presence off) */
  remove: [userId: string];
}

export class PresenceTracker extends EventEmitter<TrackerEvents> {
  /** What is shown for each person */
  private readonly data = new Map<string, PresenceData>();
  /** userId → allowed servers they are in → their presence as that server shows it (the latest received is last) */
  private readonly memberships = new Map<string, Map<string, PresenceData>>();

  private choices: ReadonlyMap<string, Choices> = new Map();
  /** True while people's choices are expected but not read yet: nobody is shown, someone may have asked not to be */
  private waiting = false;
  private membersRead = false;

  /** False until the members (and the choices, when there are some to read) were read once: until then, someone unknown may simply not be loaded yet */
  get ready(): boolean {
    return this.membersRead && !this.waiting;
  }
  set ready(read: boolean) {
    this.membersRead = read;
  }

  /** People's choices are about to be read: nobody is shown until setChoices */
  waitForChoices(): void {
    this.waiting = true;
  }

  /** What everyone chose, all at once. Whoever is not in it has the defaults. */
  setChoices(next: ReadonlyMap<string, Choices>): void {
    const before = this.choices;
    const first = this.waiting;
    this.choices = next;
    this.waiting = false;
    for (const [userId, guilds] of this.memberships) {
      const a = JSON.stringify(before.get(userId) ?? null);
      const b = JSON.stringify(next.get(userId) ?? null);
      if (first || a !== b) this.refresh(userId, guilds, a !== b);
    }
  }

  /** The look the person chose for their cards, in the words of the card's address */
  look(userId: string): Choices['look'] | null {
    return this.choices.get(userId)?.look ?? null;
  }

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
      this.hide(userId);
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

  private hide(userId: string): void {
    if (this.data.delete(userId)) this.emit('remove', userId);
  }

  /** chosen: the person just changed their choices, so what shows them is drawn again even if they do the same thing */
  private refresh(userId: string, guilds: Map<string, PresenceData>, chosen = false): void {
    if (this.waiting) return;
    const hidden = this.choices.get(userId)?.hidden;
    if (hidden?.off) return this.hide(userId);
    const merged = mergePresences([...guilds.values()].reverse());
    let next = hidden ? withoutHidden(merged, hidden) : merged;
    const before = this.data.get(userId);
    if (before && !chosen && samePresence(before, next)) return;
    // A picture is kept by this time (png.ts): one drawn before the choice must not come back
    if (chosen) next = { ...next, updated_at: Math.max(Date.now(), (before?.updated_at ?? 0) + 1) };
    this.data.set(userId, next);
    this.emit('update', userId, next);
  }
}
