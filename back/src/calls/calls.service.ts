import { Injectable, Logger, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import { personColumns, toPerson } from '../common/person.js';
import { env } from '../config/env.js';
import type { Database } from '../db/database.js';
import { type CallMedia, users } from '../db/schema.js';
import { MessagesService } from '../messages/messages.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';

export const SIGNAL_TYPES = ['invite', 'accept', 'decline', 'offer', 'answer', 'ice', 'end'] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

/** A call rings for 45 s at most, then counts as missed. */
export const RING_TIMEOUT_MS = 45_000;

interface ActiveCall {
  id: string;
  callerId: string;
  calleeId: string;
  media: CallMedia;
  startedAt: number;
  acceptedAt: number | null;
  ringTimer?: NodeJS.Timeout;
}

/**
 * Audio and video calls are peer-to-peer (WebRTC, in the browsers). The API only relays the signaling messages
 * (invite, offer, answer, ICE candidates, hang-up) through the realtime stream, keeps who is in a call,
 * and writes the call history line in the conversation. Calls live in memory: one API instance.
 */
@Injectable()
export class CallsService implements OnModuleDestroy {
  private readonly logger = new Logger(CallsService.name);
  private readonly calls = new Map<string, ActiveCall>();

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly realtime: RealtimeService,
    private readonly messages: MessagesService,
  ) {}

  onModuleDestroy() {
    for (const call of this.calls.values()) clearTimeout(call.ringTimer);
  }

  /** STUN finds the public address; a TURN relay is needed when both members are behind strict NATs (some mobile networks). */
  iceServers() {
    const e = env();
    const servers: { urls: string | string[]; username?: string; credential?: string }[] = [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ];
    if (e.TURN_URLS) {
      servers.push({ urls: e.TURN_URLS.split(',').map((u) => u.trim()).filter(Boolean), username: e.TURN_USERNAME, credential: e.TURN_CREDENTIAL });
    }
    return { iceServers: servers };
  }

  async signal(fromId: string, s: { to: string; callId: string; type: SignalType; media?: CallMedia; data?: unknown }) {
    if (s.type === 'invite') return this.invite(fromId, s.to, s.callId, s.media ?? 'audio');

    const call = this.calls.get(s.callId);
    // Late ICE candidates or a second hang-up after the call ended: nothing to do.
    if (!call) return { status: 'ended' as const };
    const parties = [call.callerId, call.calleeId];
    if (!parties.includes(fromId) || !parties.includes(s.to) || fromId === s.to) throw new NotFoundException('Appel introuvable.');

    if (s.type === 'accept') {
      if (fromId !== call.calleeId) throw new NotFoundException('Appel introuvable.');
      call.acceptedAt = Date.now();
      clearTimeout(call.ringTimer);
    }
    this.realtime.publish(s.to, 'call', { type: s.type, callId: call.id, from: fromId, media: call.media, data: s.data ?? null });

    if (s.type === 'decline') await this.finish(call, 'declined');
    if (s.type === 'end') await this.finish(call, call.acceptedAt ? 'ended' : 'missed');
    return { status: 'ok' as const };
  }

  private async invite(callerId: string, calleeId: string, callId: string, media: CallMedia) {
    await this.messages.assertCanTalk(callerId, calleeId);
    if (this.calls.has(callId)) throw new NotFoundException('Appel introuvable.');
    this.dropStaleCalls(calleeId);
    if (this.inCall(calleeId)) return { status: 'busy' as const };

    const call: ActiveCall = { id: callId, callerId, calleeId, media, startedAt: Date.now(), acceptedAt: null };
    if (!this.realtime.isOnline(calleeId)) {
      await this.messages.logCall(callerId, calleeId, { media, status: 'missed', seconds: 0 });
      return { status: 'offline' as const };
    }
    this.calls.set(callId, call);
    const [caller] = await this.db.select(personColumns).from(users).where(eq(users.id, callerId)).limit(1);
    this.realtime.publish(calleeId, 'call', { type: 'invite', callId, from: callerId, caller: caller ? toPerson(caller) : null, media, data: null });
    call.ringTimer = setTimeout(() => void this.timeout(callId), RING_TIMEOUT_MS);
    call.ringTimer.unref?.();
    return { status: 'ringing' as const };
  }

  private async timeout(callId: string) {
    const call = this.calls.get(callId);
    if (!call || call.acceptedAt) return;
    for (const id of [call.callerId, call.calleeId]) this.realtime.publish(id, 'call', { type: 'end', callId, from: null, media: call.media, data: { reason: 'timeout' } });
    await this.finish(call, 'missed').catch((e: Error) => this.logger.error(`Could not log call: ${e.message}`));
  }

  private async finish(call: ActiveCall, status: 'missed' | 'declined' | 'ended') {
    if (!this.calls.delete(call.id)) return;
    clearTimeout(call.ringTimer);
    const seconds = call.acceptedAt ? Math.round((Date.now() - call.acceptedAt) / 1000) : 0;
    await this.messages.logCall(call.callerId, call.calleeId, { media: call.media, status, seconds });
  }

  private inCall(userId: string) {
    for (const c of this.calls.values()) if (c.callerId === userId || c.calleeId === userId) return true;
    return false;
  }

  /** A call whose member closed the app without hanging up would make them "busy" forever: drop it. */
  private dropStaleCalls(userId: string) {
    for (const c of this.calls.values()) {
      if (c.callerId !== userId && c.calleeId !== userId) continue;
      if (!this.realtime.isOnline(c.callerId) || !this.realtime.isOnline(c.calleeId)) {
        void this.finish(c, c.acceptedAt ? 'ended' : 'missed').catch(() => undefined);
      }
    }
  }
}
