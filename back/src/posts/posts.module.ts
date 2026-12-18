import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { SocialModule } from '../social/social.module.js';
import { PostsController } from './posts.controller.js';
import { PostsService } from './posts.service.js';

@Module({ imports: [SocialModule, MediaModule], controllers: [PostsController], providers: [PostsService] })
export class PostsModule {}
