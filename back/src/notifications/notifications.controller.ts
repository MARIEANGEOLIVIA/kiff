import { Controller, Get, HttpCode, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** Latest notifications, newest first, with the number not seen yet. */
  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.notifications.list(userId);
  }

  /** The member opened the list: everything up to now is seen. */
  @Put('seen')
  @HttpCode(200)
  seen(@CurrentUser('id') userId: string) {
    return this.notifications.markSeen(userId);
  }
}
