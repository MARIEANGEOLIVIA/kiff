import { Controller, HttpCode, Post, Query, UploadedFile, UseInterceptors } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { MAX_VIDEO_SIZE, MediaService } from './media.service.js';

const uploadQuery = z.object({ kind: z.enum(['image', 'video', 'audio']).optional() });

@Controller('media')
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  /** multipart/form-data with a "file" field. Answers { id, url, kind, mime, size }. */
  @Post()
  @HttpCode(201)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_VIDEO_SIZE, files: 1 } }))
  upload(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query({ schema: uploadQuery }) query: z.infer<typeof uploadQuery>,
  ) {
    return this.mediaService.upload(userId, file, query.kind);
  }
}
