import { Module } from '@nestjs/common';
import { RelationsService } from './relations.service.js';

@Module({ providers: [RelationsService], exports: [RelationsService] })
export class SocialModule {}
