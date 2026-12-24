import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

/** One event pushed to a member's open streams: a new message, messages read, a call signal. */
export interface RealtimeEvent {
  type: 'message' | 'message_update' | 'message_remove' | 'read' | 'call' | 'group_message' | 'group_message_update' | 'group_update' | 'group_removed' | 'live' | 'business_message' | 'business_message_update';
  data: unknown;
}

/**
 * Who is connected, and their open streams (one per tab or device), in this process's memory.
 * Enough for one API instance (Render free plan). With several instances, events must go through a shared bus
 * (Redis pub/sub, Postgres LISTEN/NOTIFY) instead.
 */
@Injectable()
export class RealtimeService {
  private readonly streams = new Map<string, Set<Subject<RealtimeEvent>>>();

  connect(userId: string): Subject<RealtimeEvent> {
    const subject = new Subject<RealtimeEvent>();
    let set = this.streams.get(userId);
    if (!set) this.streams.set(userId, (set = new Set()));
    set.add(subject);
    return subject;
  }

  disconnect(userId: string, subject: Subject<RealtimeEvent>) {
    const set = this.streams.get(userId);
    if (!set) return;
    set.delete(subject);
    subject.complete();
    if (!set.size) this.streams.delete(userId);
  }

  isOnline(userId: string) {
    return this.streams.has(userId);
  }

  /** Sends the event to every open stream of the member. Returns false when they have none (offline). */
  publish(userId: string, type: RealtimeEvent['type'], data: unknown): boolean {
    const set = this.streams.get(userId);
    if (!set?.size) return false;
    for (const subject of set) subject.next({ type, data });
    return true;
  }
}
