import { Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { mediaUrl, uuidParam } from '../common/schemas.js';
import type { Database } from '../db/database.js';
import { albumPhotos } from '../db/schema.js';
import { MediaModule } from '../media/media.module.js';
import { MediaService } from '../media/media.service.js';
import { RelationsService } from '../social/relations.service.js';
import { SocialModule } from '../social/social.module.js';

const addPhotosSchema = z.object({ srcs: z.array(mediaUrl).min(1).max(10, '10 photos maximum à la fois.') });
const listQuery = z.object({ userId: z.uuid().optional() });

const toItem = (p: typeof albumPhotos.$inferSelect) => ({ id: p.id, ownerId: p.ownerId, src: p.src, createdAt: p.createdAt });

/** Photos added straight to the album (outside posts). */
@Injectable()
export class AlbumService {
  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly relations: RelationsService,
    private readonly mediaService: MediaService,
  ) {}

  /** The user's own album, or a friend's. */
  async list(viewerId: string, ownerId = viewerId) {
    if (ownerId !== viewerId && !(await this.relations.areFriends(viewerId, ownerId))) {
      throw new ForbiddenException('Seuls les amis peuvent voir cet album.');
    }
    const rows = await this.db.select().from(albumPhotos).where(eq(albumPhotos.ownerId, ownerId)).orderBy(desc(albumPhotos.createdAt));
    return rows.map(toItem);
  }

  async add(ownerId: string, srcs: string[]) {
    const rows = await this.db
      .insert(albumPhotos)
      .values(srcs.map((src) => ({ ownerId, src })))
      .returning();
    return rows.map(toItem);
  }

  async remove(ownerId: string, id: string) {
    const [row] = await this.db.select().from(albumPhotos).where(eq(albumPhotos.id, id)).limit(1);
    if (!row) throw new NotFoundException('Photo introuvable.');
    if (row.ownerId !== ownerId) throw new ForbiddenException('Vous ne pouvez supprimer que vos propres photos.');
    await this.db.delete(albumPhotos).where(eq(albumPhotos.id, id));
    await this.mediaService.release(ownerId, [row.src]);
  }
}

@Controller('album')
export class AlbumController {
  constructor(private readonly album: AlbumService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.album.list(userId, q.userId);
  }

  @Post()
  add(@CurrentUser('id') userId: string, @Body({ schema: addPhotosSchema }) body: z.infer<typeof addPhotosSchema>) {
    return this.album.add(userId, body.srcs);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.album.remove(userId, id);
  }
}

@Module({ imports: [SocialModule, MediaModule], controllers: [AlbumController], providers: [AlbumService] })
export class AlbumModule {}
