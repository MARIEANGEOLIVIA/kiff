import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { mediaUrl, uuidParam } from '../common/schemas.js';
import { EventsService } from './events.service.js';

const fields = {
  title: z.string().trim().min(3, 'Donnez un titre d’au moins 3 caractères.').max(80),
  /** ISO date or a timestamp in milliseconds. */
  startsAt: z.union([z.iso.datetime({ offset: true }), z.number().int().positive()]).transform((v) => new Date(v)),
  place: z.string().trim().min(1, 'Indiquez le lieu.').max(100),
  description: z.string().trim().max(500).default(''),
  cover: mediaUrl.nullable().default(null),
};
const createEventSchema = z.object(fields);
const updateEventSchema = z
  .object({ ...fields, description: z.string().trim().max(500), cover: mediaUrl.nullable() })
  .partial();
const rsvpSchema = z.object({ status: z.enum(['going', 'interested']) });
const listQuery = z.object({ scope: z.enum(['all', 'upcoming', 'past']).default('all'), limit: z.coerce.number().int().min(1).max(200).default(100) });

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Get()
  list(@CurrentUser('id') userId: string, @Query({ schema: listQuery }) q: z.infer<typeof listQuery>) {
    return this.eventsService.list(userId, q.scope, q.limit);
  }

  @Post()
  create(@CurrentUser('id') userId: string, @Body({ schema: createEventSchema }) body: z.infer<typeof createEventSchema>) {
    return this.eventsService.create(userId, body);
  }

  @Get(':id')
  findOne(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.eventsService.findOne(userId, id);
  }

  @Patch(':id')
  update(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: updateEventSchema }) body: z.infer<typeof updateEventSchema>) {
    return this.eventsService.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    await this.eventsService.remove(userId, id);
  }

  @Put(':id/rsvp')
  rsvp(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: rsvpSchema }) body: z.infer<typeof rsvpSchema>) {
    return this.eventsService.rsvp(userId, id, body.status);
  }

  @Delete(':id/rsvp')
  cancelRsvp(@CurrentUser('id') userId: string, @Param('id', { schema: uuidParam }) id: string) {
    return this.eventsService.cancelRsvp(userId, id);
  }
}
