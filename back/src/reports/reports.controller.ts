import { Body, Controller, Injectable, Module, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { Database } from '../db/database.js';
import { reports } from '../db/schema.js';

const TARGET_TYPES = ['USER', 'POST', 'COMMENT', 'LOOP', 'STORY', 'MESSAGE', 'EVENT', 'PROBLEM'] as const;

const reportSchema = z
  .object({
    targetType: z.enum(TARGET_TYPES),
    targetId: z.string().trim().min(1).max(100).optional(),
    reason: z.string().trim().regex(/^[A-Z_]{2,30}$/, 'Motif invalide.'),
    details: z.string().trim().max(2000).optional(),
    context: z.record(z.string().max(40), z.string().max(500)).optional(),
  })
  .refine((r) => r.targetType === 'PROBLEM' || r.targetId, { path: ['targetId'], message: 'targetId est requis.' })
  .refine((r) => r.targetType !== 'PROBLEM' || r.details, { path: ['details'], message: 'Décrivez le problème.' });

type ReportInput = z.infer<typeof reportSchema>;

@Injectable()
export class ReportsService {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async create(reporterId: string, input: ReportInput) {
    const [row] = await this.db
      .insert(reports)
      .values({ reporterId, targetType: input.targetType, targetId: input.targetId ?? null, reason: input.reason, details: input.details ?? null, context: input.context ?? null })
      .returning({ id: reports.id, createdAt: reports.createdAt });
    return { id: row!.id, status: 'received', createdAt: row!.createdAt };
  }
}

@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /** Reports a member or a piece of content (anonymous for the person reported), or a technical problem. */
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@CurrentUser('id') userId: string, @Body({ schema: reportSchema }) body: ReportInput) {
    return this.reportsService.create(userId, body);
  }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
