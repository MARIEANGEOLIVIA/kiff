import { Controller, type MessageEvent, Sse } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { finalize, interval, map, merge, Observable } from 'rxjs';
import { RealtimeService } from './realtime.service.js';

/** Proxies (Render, browsers) close idle connections: a comment-like ping every 25 s keeps the stream open. */
export const HEARTBEAT_MS = 25_000;

@Controller('realtime')
export class RealtimeController {
  constructor(private readonly realtime: RealtimeService) {}

  /**
   * Server-Sent Events stream of the signed-in member: events "message", "read", "call" and "ping".
   * The front opens it with fetch() and the Authorization header (EventSource cannot send headers), and reconnects
   * with a fresh access token when it drops.
   */
  @Sse()
  stream(@CurrentUser('id') userId: string): Observable<MessageEvent> {
    const subject = this.realtime.connect(userId);
    return merge(
      subject.pipe(map((e) => ({ type: e.type, data: e.data }) as MessageEvent)),
      interval(HEARTBEAT_MS).pipe(map(() => ({ type: 'ping', data: '' }) as MessageEvent)),
    ).pipe(finalize(() => this.realtime.disconnect(userId, subject)));
  }
}
