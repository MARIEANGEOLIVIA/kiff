import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SocialModule } from '../social/social.module.js';
import { LivesController } from './lives.controller.js';
import { LivesService } from './lives.service.js';

@Module({ imports: [SocialModule, RealtimeModule], controllers: [LivesController], providers: [LivesService] })
export class LivesModule {}
