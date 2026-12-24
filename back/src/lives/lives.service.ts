import { randomUUID } from 'node:crypto';
import { ConflictException, ForbiddenException, Injectable, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import { type Person, personColumns, toPerson } from '../common/person.js';
import type { Database } from '../db/database.js';
import { users } from '../db/schema.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RelationsService } from '../social/relations.service.js';

export const LIVE_SIGNAL_TYPES = ['offer', 'answer', 'ice'] as const;
export type LiveSignalType = (typeof LIVE_SIGNAL_TYPES)[number];

/**
 * The host's browser sends its camera to each viewer over its own peer-to-peer connection (WebRTC mesh):
 * upload grows with every viewer, so a live is capped. Past that, a media server (SFU) is needed.
 */
export const MAX_VIEWERS = 20;
/** Comments kept for viewers who join late. */
export const KEPT_COMMENTS = 50;
/** How often lives whose host or viewers closed the app without leaving are cleaned up. */
export const SWEEP_MS = 30_000;

export interface LiveComment {
  id: string;
  author: Person;
  text: string;
  at: string;
}

interface Live {
  id: string;
  host: Person;
  title: string;
  startedAt: number;
  viewers: Map<string, Person>;
  comments: LiveComment[];
  likes: number;
}

/**
 * Kiff Live: a member streams their camera to their friends. Like calls, the video goes browser to browser;
 * the API keeps who is live and who watches, relays the WebRTC signaling, comments and reactions through
 * the realtime stream. Lives live in this process's memory: one API instance.
 */
@Injectable()
export class LivesService implements OnModuleDestroy {
  private readonly lives = new Map<string, Live>();
  private readonly sweeper: NodeJS.Timeout;

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly realtime: RealtimeService,
    private readonly relations: RelationsService,
  ) {
    this.sweeper = setInterval(() => void this.sweep(), SWEEP_MS);
    this.sweeper.unref?.();
  }

  onModuleDestroy() {
    clearInterval(this.sweeper);
  }

  /** Lives of the member's friends (and their own), most watched first. */
  async list(userId: string) {
    const friends = new Set(await this.relations.friendIds(userId));
    const hidden = new Set(await this.relations.hiddenIds(userId));
    return [...this.lives.values()]
      .filter((l) => l.host.id === userId || (friends.has(l.host.id) && !hidden.has(l.host.id)))
      .sort((a, b) => b.viewers.size - a.viewers.size || b.startedAt - a.startedAt)
      .map((l) => this.summary(l));
  }

  async start(hostId: string, title: string) {
    const own = this.hostedBy(hostId);
    if (own) await this.end(hostId, own.id);
    const [row] = await this.db.select(personColumns).from(users).where(eq(users.id, hostId)).limit(1);
    if (!row) throw new NotFoundException('Membre introuvable.');
    const live: Live = { id: randomUUID(), host: toPerson(row), title, startedAt: Date.now(), viewers: new Map(), comments: [], likes: 0 };
    this.lives.set(live.id, live);
    const summary = this.summary(live);
    const hidden = new Set(await this.relations.hiddenIds(hostId));
    for (const id of await this.relations.friendIds(hostId)) if (!hidden.has(id)) this.realtime.publish(id, 'live', { type: 'started', live: summary });
    return summary;
  }

  async join(userId: string, liveId: string) {
    const live = this.get(liveId);
    if (live.host.id === userId) throw new ConflictException('Vous êtes l’hôte de ce live.');
    await this.assertCanWatch(userId, live.host.id);
    if (!live.viewers.has(userId)) {
      if (live.viewers.size >= MAX_VIEWERS) throw new ConflictException(`Ce live est complet (${MAX_VIEWERS} spectateurs).`);
      const [row] = await this.db.select(personColumns).from(users).where(eq(users.id, userId)).limit(1);
      if (!row) throw new NotFoundException('Membre introuvable.');
      const viewer = toPerson(row);
      live.viewers.set(userId, viewer);
      // The host answers by sending a WebRTC offer to this viewer.
      this.realtime.publish(live.host.id, 'live', { type: 'viewer_joined', liveId, viewer });
      this.broadcastCount(live);
    }
    return { ...this.summary(live), comments: live.comments };
  }

  leave(userId: string, liveId: string) {
    const live = this.lives.get(liveId);
    if (!live || !live.viewers.delete(userId)) return { status: 'ok' as const };
    this.realtime.publish(live.host.id, 'live', { type: 'viewer_left', liveId, viewerId: userId });
    this.broadcastCount(live);
    return { status: 'ok' as const };
  }

  async end(hostId: string, liveId: string) {
    const live = this.lives.get(liveId);
    if (!live) return { status: 'ended' as const };
    if (live.host.id !== hostId) throw new ForbiddenException('Seul l’hôte peut terminer ce live.');
    this.lives.delete(liveId);
    const notified = new Set([...live.viewers.keys(), ...(await this.relations.friendIds(hostId))]);
    for (const id of notified) this.realtime.publish(id, 'live', { type: 'ended', liveId });
    return { status: 'ended' as const, seconds: Math.round((Date.now() - live.startedAt) / 1000), likes: live.likes, peak: live.viewers.size };
  }

  /** WebRTC signaling between the host and one viewer. Late ICE candidates after the live ended are ignored. */
  signal(fromId: string, liveId: string, s: { to: string; type: LiveSignalType; data: unknown }) {
    const live = this.lives.get(liveId);
    if (!live) return { status: 'ended' as const };
    const hostToViewer = fromId === live.host.id && live.viewers.has(s.to);
    const viewerToHost = s.to === live.host.id && live.viewers.has(fromId);
    if (!hostToViewer && !viewerToHost) throw new NotFoundException('Live introuvable.');
    this.realtime.publish(s.to, 'live', { type: 'signal', liveId, from: fromId, kind: s.type, data: s.data });
    return { status: 'ok' as const };
  }

  comment(userId: string, liveId: string, text: string) {
    const live = this.get(liveId);
    const author = this.participant(live, userId);
    const comment: LiveComment = { id: randomUUID(), author, text, at: new Date().toISOString() };
    live.comments.push(comment);
    if (live.comments.length > KEPT_COMMENTS) live.comments.splice(0, live.comments.length - KEPT_COMMENTS);
    this.broadcast(live, { type: 'comment', liveId, comment });
    return comment;
  }

  react(userId: string, liveId: string, emoji: string) {
    const live = this.get(liveId);
    this.participant(live, userId);
    live.likes += 1;
    this.broadcast(live, { type: 'reaction', liveId, emoji, from: userId, likes: live.likes }, userId);
    return { likes: live.likes };
  }

  private summary(l: Live) {
    return { id: l.id, host: l.host, title: l.title, startedAt: new Date(l.startedAt).toISOString(), viewers: l.viewers.size, likes: l.likes };
  }

  private get(liveId: string) {
    const live = this.lives.get(liveId);
    if (!live) throw new NotFoundException('Ce live est terminé.');
    return live;
  }

  private hostedBy(userId: string) {
    for (const l of this.lives.values()) if (l.host.id === userId) return l;
    return undefined;
  }

  private participant(live: Live, userId: string): Person {
    const p = live.host.id === userId ? live.host : live.viewers.get(userId);
    if (!p) throw new ForbiddenException('Rejoignez le live pour participer.');
    return p;
  }

  private async assertCanWatch(userId: string, hostId: string) {
    if ((await this.relations.isBlockedBetween(userId, hostId)) || !(await this.relations.areFriends(userId, hostId))) {
      throw new NotFoundException('Live introuvable.');
    }
  }

  /** Host and viewers, except `skip`. */
  private broadcast(live: Live, data: unknown, skip?: string) {
    for (const id of [live.host.id, ...live.viewers.keys()]) if (id !== skip) this.realtime.publish(id, 'live', data);
  }

  private broadcastCount(live: Live) {
    this.broadcast(live, { type: 'viewers', liveId: live.id, viewers: live.viewers.size });
  }

  /** A host who closed the app ends their live; a viewer who did leaves it. */
  private async sweep() {
    for (const live of [...this.lives.values()]) {
      if (!this.realtime.isOnline(live.host.id)) {
        await this.end(live.host.id, live.id).catch(() => undefined);
        continue;
      }
      for (const id of [...live.viewers.keys()]) if (!this.realtime.isOnline(id)) this.leave(id, live.id);
    }
  }
}
