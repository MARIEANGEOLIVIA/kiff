import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, paginationQuery, uuidParam } from '../common/schemas.js';
import { MAX_MESSAGE_LENGTH, MAX_VOICE_SECONDS } from '../messages/messages.service.js';
import { GroupsService, MAX_GROUP_MEMBERS, MAX_GROUP_NAME } from './groups.service.js';

const name = z.string().trim().min(1, 'Donnez un nom au groupe.').max(MAX_GROUP_NAME, `${MAX_GROUP_NAME} caractères maximum.`);
const memberIds = z.array(z.uuid()).max(MAX_GROUP_MEMBERS, `${MAX_GROUP_MEMBERS} membres maximum.`);
const createSchema = z.object({ name, photo: mediaUrl.nullish(), memberIds: memberIds.min(1, 'Choisissez au moins un ami.') });
const updateSchema = z.object({ name: name.optional(), photo: mediaUrl.nullable().optional() });
const membersSchema = z.object({ userIds: memberIds.min(1) });
const roleSchema = z.object({ role: z.enum(['admin', 'member']) });
const messageSchema = z.object({
  text: z.string().max(MAX_MESSAGE_LENGTH, `${MAX_MESSAGE_LENGTH} caractères maximum.`).default(''),
  photo: mediaUrl.nullish(),
  audio: mediaUrl.nullish(),
  audioSeconds: z.number().int().min(1).max(MAX_VOICE_SECONDS).nullish(),
  sticker: z.string().regex(/^[a-z0-9-]{1,32}$/, 'Sticker inconnu.').nullish(),
  customStickerId: z.uuid().nullish(),
  replyToId: z.uuid().nullish(),
});
const editSchema = z.object({ text: z.string().max(MAX_MESSAGE_LENGTH, `${MAX_MESSAGE_LENGTH} caractères maximum.`) });

/** Group conversations: the member's groups, their members and their messages. */
@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  list(@CurrentUser('id') userId: string) {
    return this.groups.list(userId);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body({ schema: createSchema }) body: z.infer<typeof createSchema>) {
    return this.groups.create(userId, body);
  }

  @Get(':id')
  detail(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.groups.detail(userId, id);
  }

  /** Name and photo (admins). */
  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>) {
    return this.groups.update(userId, id, body);
  }

  @Post(':id/members')
  addMembers(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: membersSchema }) body: z.infer<typeof membersSchema>) {
    return this.groups.addMembers(userId, id, body.userIds);
  }

  /** An admin removes a member, or a member leaves (their own id). */
  @Delete(':id/members/:userId')
  @HttpCode(200)
  removeMember(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Param('userId', { schema: uuidParam }) memberId: string) {
    return this.groups.removeMember(userId, id, memberId);
  }

  @Put(':id/members/:userId/role')
  @HttpCode(200)
  setRole(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('userId', { schema: uuidParam }) memberId: string,
    @Body({ schema: roleSchema }) body: z.infer<typeof roleSchema>,
  ) {
    return this.groups.setRole(userId, id, memberId, body.role);
  }

  @Get(':id/messages')
  messages(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Query({ schema: paginationQuery }) q: z.infer<typeof paginationQuery>) {
    return this.groups.messages(userId, id, q);
  }

  @Post(':id/messages')
  send(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: messageSchema }) body: z.infer<typeof messageSchema>) {
    return this.groups.send(userId, id, body);
  }

  @Patch(':id/messages/:messageId')
  editMessage(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('messageId', { schema: uuidParam }) messageId: string,
    @Body({ schema: editSchema }) body: z.infer<typeof editSchema>,
  ) {
    return this.groups.editMessage(userId, id, messageId, body.text);
  }

  /** « Supprimer pour tout le monde » (the sender or an admin). */
  @Delete(':id/messages/:messageId')
  @HttpCode(200)
  deleteMessage(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Param('messageId', { schema: uuidParam }) messageId: string) {
    return this.groups.deleteMessage(userId, id, messageId);
  }

  @Put(':id/read')
  @HttpCode(200)
  read(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.groups.markRead(userId, id);
  }
}
