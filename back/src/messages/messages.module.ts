import { Module } from '@nestjs/common';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SocialModule } from '../social/social.module.js';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';
import { StickersController } from './stickers.controller.js';
import { StickersService } from './stickers.service.js';

@Module({
  imports: [SocialModule, RealtimeModule],
  controllers: [MessagesController, StickersController],
  providers: [MessagesService, StickersService],
  exports: [MessagesService],
})
export class MessagesModule {}
