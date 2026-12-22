import { Module } from '@nestjs/common';
import { GroupsModule } from '../groups/groups.module.js';
import { MediaModule } from '../media/media.module.js';
import { RealtimeModule } from '../realtime/realtime.module.js';
import { SocialModule } from '../social/social.module.js';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';
import { StickersController } from './stickers.controller.js';
import { StickersService } from './stickers.service.js';

@Module({
  imports: [SocialModule, RealtimeModule, MediaModule, GroupsModule],
  controllers: [MessagesController, StickersController],
  providers: [MessagesService, StickersService],
  exports: [MessagesService],
})
export class MessagesModule {}
