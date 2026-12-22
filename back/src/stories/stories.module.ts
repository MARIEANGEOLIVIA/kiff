import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { MessagesModule } from '../messages/messages.module.js';
import { SocialModule } from '../social/social.module.js';
import { StoriesController } from './stories.controller.js';
import { StoriesService } from './stories.service.js';

@Module({ imports: [SocialModule, MediaModule, MessagesModule], controllers: [StoriesController], providers: [StoriesService] })
export class StoriesModule {}
