import { Module } from '@nestjs/common';
import { SocialModule } from '../social/social.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsService } from './notifications.service.js';

@Module({ imports: [SocialModule], controllers: [NotificationsController], providers: [NotificationsService] })
export class NotificationsModule {}
