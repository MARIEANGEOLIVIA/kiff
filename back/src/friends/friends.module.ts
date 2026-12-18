import { Module } from '@nestjs/common';
import { SocialModule } from '../social/social.module.js';
import { FriendsController } from './friends.controller.js';
import { FriendsService } from './friends.service.js';

@Module({ imports: [SocialModule], controllers: [FriendsController], providers: [FriendsService] })
export class FriendsModule {}
