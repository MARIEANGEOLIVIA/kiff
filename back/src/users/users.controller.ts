import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { searchQuery, updateProfileSchema, type UpdateProfile } from './users.schemas.js';
import { UsersService } from './users.service.js';

const idOrHandle = z.string().trim().min(1).max(64);

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  me(@CurrentUser('id') userId: string) {
    return this.usersService.me(userId);
  }

  @Patch('me')
  update(@CurrentUser('id') userId: string, @Body({ schema: updateProfileSchema }) body: UpdateProfile) {
    return this.usersService.updateMe(userId, body);
  }

  /** Deletes the account and everything in it (posts, photos, videos...). */
  @Delete('me')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string) {
    await this.usersService.deleteMe(userId);
  }

  @Get('me/blocked')
  blocked(@CurrentUser('id') userId: string) {
    return this.usersService.blocked(userId);
  }

  @Get('search')
  search(@CurrentUser('id') userId: string, @Query({ schema: searchQuery }) query: z.infer<typeof searchQuery>) {
    return this.usersService.search(userId, query.q, query.limit);
  }

  @Get(':idOrHandle')
  profile(@CurrentUser('id') userId: string, @Param('idOrHandle', { schema: idOrHandle }) target: string) {
    return this.usersService.profile(userId, target);
  }

  @Post(':idOrHandle/block')
  @HttpCode(204)
  async block(@CurrentUser('id') userId: string, @Param('idOrHandle', { schema: idOrHandle }) target: string) {
    await this.usersService.block(userId, target);
  }

  @Delete(':idOrHandle/block')
  @HttpCode(204)
  async unblock(@CurrentUser('id') userId: string, @Param('idOrHandle', { schema: idOrHandle }) target: string) {
    await this.usersService.unblock(userId, target);
  }
}
