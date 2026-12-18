import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController, SessionsController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuth } from './jwt-auth.provider.js';
import { JWKS_FETCH, SocialVerifier } from './social-verifier.service.js';

@Module({
  imports: [UsersModule, MailModule],
  controllers: [AuthController, SessionsController],
  providers: [AuthService, JwtAuth, SocialVerifier, { provide: JWKS_FETCH, useValue: globalThis.fetch.bind(globalThis) }],
})
export class AuthModule {}
