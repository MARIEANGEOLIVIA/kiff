import './common/auth-user.js';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthenticationModule } from '@nestjs/authentication';
import { DrizzleModule } from '@nestjs/drizzle';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AlbumModule } from './album/album.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { BusinessesModule } from './businesses/businesses.module.js';
import { CallsModule } from './calls/calls.module.js';
import { env } from './config/env.js';
import { openDatabase } from './db/database.js';
import { EventsModule } from './events/events.module.js';
import { FriendsModule } from './friends/friends.module.js';
import { GroupsModule } from './groups/groups.module.js';
import { HealthModule } from './health/health.controller.js';
import { LivesModule } from './lives/lives.module.js';
import { LoopsModule } from './loops/loops.module.js';
import { MediaModule } from './media/media.module.js';
import { MessagesModule } from './messages/messages.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PostsModule } from './posts/posts.module.js';
import { RealtimeModule } from './realtime/realtime.module.js';
import { ReportsModule } from './reports/reports.controller.js';
import { StoriesModule } from './stories/stories.module.js';
import { UsersModule } from './users/users.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

/** Imported after AuthenticationModule: global guards run in import order, so request.user is known here. */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      useFactory: () => ({
        throttlers: [{ ttl: 60_000, limit: env().THROTTLE_LIMIT }],
        getTracker: (req: Record<string, any>) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`),
      }),
    }),
  ],
  providers: [ThrottlerGuard, { provide: APP_GUARD, useExisting: ThrottlerGuard }],
})
class RateLimitModule {}

@Module({
  imports: [
    // Traces, logs and errors in NestJS Observe once linked (npx @nestjs/observe link); sends nothing before.
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'kiff-api',
    }),
    DrizzleModule.forRootAsync({
      useFactory: async () => ({ db: await openDatabase(env().DATABASE_URL, env().MIGRATE_ON_START, env().DATABASE_URL_UNPOOLED) }),
    }),
    // Every route needs a bearer access token, except those marked @Public().
    AuthenticationModule.forRootAsync({
      useFactory: () => ({
        accessToken: { key: env().JWT_SECRET, ttl: env().ACCESS_TOKEN_TTL as `${number}m` },
        refreshToken: false, // refresh tokens are this app's own (httpOnly cookie, stored in the database)
      }),
    }),
    RateLimitModule,
    HealthModule,
    AuthModule,
    UsersModule,
    MediaModule,
    PostsModule,
    StoriesModule,
    FriendsModule,
    LoopsModule,
    EventsModule,
    AlbumModule,
    ReportsModule,
    RealtimeModule,
    MessagesModule,
    GroupsModule,
    NotificationsModule,
    CallsModule,
    LivesModule,
    BusinessesModule,
  ],
})
export class AppModule {}
