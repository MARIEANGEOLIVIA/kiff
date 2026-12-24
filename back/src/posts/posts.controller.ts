import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { uuidParam } from '../common/schemas.js';
import type { ReactionType } from '../db/schema.js';
import {
  commentSchema,
  createPostSchema,
  type CreatePost,
  listPostsQuery,
  type ListPostsQuery,
  reactionSchema,
  repostSchema,
  updatePostSchema,
  type UpdatePost,
} from './posts.schemas.js';
import { PostsService } from './posts.service.js';

@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query({ schema: listPostsQuery }) query: ListPostsQuery) {
    return this.postsService.list(userId, query);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body({ schema: createPostSchema }) body: CreatePost) {
    return this.postsService.create(userId, body);
  }

  @Get(':id')
  findOne(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.postsService.findOne(userId, id);
  }

  /** Republishes someone's post, with the member's own words (allowed by its author in Paramètres). */
  @Post(':id/repost')
  repost(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: repostSchema }) body: z.infer<typeof repostSchema>) {
    return this.postsService.repost(userId, id, body.text);
  }

  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: updatePostSchema }) body: UpdatePost) {
    return this.postsService.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.postsService.remove(userId, id);
  }

  @Put(':id/reaction')
  react(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body('type', { schema: reactionSchema.shape.type }) type: ReactionType) {
    return this.postsService.react(userId, id, type);
  }

  /** Who reacted, and with which reaction. */
  @Get(':id/reactions')
  reactions(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.postsService.reactions(userId, id);
  }

  @Delete(':id/reaction')
  unreact(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.postsService.unreact(userId, id);
  }

  /** A tagged member removes their tag. */
  @Delete(':id/tags/me')
  untagMe(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.postsService.untagMe(userId, id);
  }

  @Put(':id/save')
  @HttpCode(204)
  async save(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.postsService.save(userId, id);
  }

  @Delete(':id/save')
  @HttpCode(204)
  async unsave(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.postsService.unsave(userId, id);
  }

  @Get(':id/comments')
  comments(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.postsService.listComments(userId, id);
  }

  @Post(':id/comments')
  addComment(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: commentSchema }) body: z.infer<typeof commentSchema>) {
    return this.postsService.addComment(userId, id, body.text, body.replyToId);
  }

  @Patch(':id/comments/:commentId')
  editComment(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('commentId', { schema: uuidParam }) commentId: string,
    @Body({ schema: commentSchema }) body: z.infer<typeof commentSchema>,
  ) {
    return this.postsService.editComment(userId, id, commentId, body.text);
  }

  @Delete(':id/comments/:commentId')
  @HttpCode(204)
  async deleteComment(
    @CurrentUser('id') userId: string,
    @Param('id', { schema: uuidParam }) id: string,
    @Param('commentId', { schema: uuidParam }) commentId: string,
  ) {
    await this.postsService.deleteComment(userId, id, commentId);
  }
}
