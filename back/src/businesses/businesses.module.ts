import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SocialModule } from '../social/social.module.js';
import { BusinessesController } from './businesses.controller.js';
import { BusinessesService } from './businesses.service.js';

@Module({ imports: [SocialModule, RealtimeModule, MediaModule], controllers: [BusinessesController], providers: [BusinessesService] })
export class BusinessesModule {}
