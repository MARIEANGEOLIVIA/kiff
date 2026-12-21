import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { CallsService, SIGNAL_TYPES } from './calls.service.js';

/** SDP offers and answers are a few kilobytes; anything much larger is not a WebRTC signal. */
const MAX_SIGNAL_DATA = 32_000;

const signalSchema = z.object({
  to: z.uuid('Identifiant invalide.'),
  callId: z.uuid('Identifiant d’appel invalide.'),
  type: z.enum(SIGNAL_TYPES),
  media: z.enum(['audio', 'video']).optional(),
  data: z
    .unknown()
    .optional()
    .refine((d) => d === undefined || JSON.stringify(d).length <= MAX_SIGNAL_DATA, 'Signal trop volumineux.'),
});

@Controller('calls')
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  @Get('ice-servers')
  iceServers() {
    return this.calls.iceServers();
  }

  /** WebRTC signaling: relayed to the other member through their realtime stream. */
  @Post('signal')
  @HttpCode(200)
  signal(@CurrentUser('id') userId: string, @Body({ schema: signalSchema }) body: z.infer<typeof signalSchema>) {
    return this.calls.signal(userId, body);
  }
}
