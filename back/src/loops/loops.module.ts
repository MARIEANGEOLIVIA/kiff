import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { SocialModule } from '../social/social.module.js';
import { LoopsController } from './loops.controller.js';
import { LoopsService } from './loops.service.js';

@Module({ imports: [SocialModule, MediaModule], controllers: [LoopsController], providers: [LoopsService] })
export class LoopsModule {}
