import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { SocialModule } from '../social/social.module.js';
import { EventsController } from './events.controller.js';
import { EventsService } from './events.service.js';

@Module({ imports: [SocialModule, MediaModule], controllers: [EventsController], providers: [EventsService] })
export class EventsModule {}
