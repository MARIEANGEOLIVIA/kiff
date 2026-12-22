import { Body, Controller, Delete, Get, HttpCode, Param, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { NotificationsService } from './notifications.service.js';

/** Id given by GET /notifications, e.g. post_comment:<postId>:<userId>:<date>. */
const notificationId = z.string().max(200).regex(/^[a-z_]+:[0-9a-f-]*:[0-9a-f-]+:\d+$/, 'Notification inconnue.');
const readSchema = z.object({ read: z.boolean().default(true) });

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** Latest notifications, newest first, with the number not seen yet. */
  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.notifications.list(userId);
  }

  /** « Tout marquer comme lu ». */
  @Put('seen')
  @HttpCode(200)
  seen(@CurrentUser('id') userId: string) {
    return this.notifications.markSeen(userId);
  }

  /** « Tout supprimer ». */
  @Delete()
  @HttpCode(204)
  async clear(@CurrentUser('id') userId: string) {
    await this.notifications.clear(userId);
  }

  /** Marks one notification read ({ read: true }, the default) or unread ({ read: false }). */
  @Put(':id/read')
  @HttpCode(200)
  read(@CurrentUser('id') userId: string, @Param('id', { schema: notificationId }) id: string, @Body({ schema: readSchema }) body: z.infer<typeof readSchema>) {
    return this.notifications.setRead(userId, id, body.read);
  }

  /** Deletes one notification. */
  @Delete(':id')
  @HttpCode(204)
  async dismiss(@CurrentUser('id') userId: string, @Param('id', { schema: notificationId }) id: string) {
    await this.notifications.dismiss(userId, id);
  }
}
