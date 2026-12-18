import { Injectable } from '@nestjs/common';
import { AuthenticationRegistry, JwtBearerProvider } from '@nestjs/authentication';
import type { JwtClaims } from '@nestjs/authentication';
import type { AuthUser } from '../common/auth-user.js';
import { UsersService } from '../users/users.service.js';

/** Bearer access tokens: verified with the module's accessToken key, user reloaded on every request. */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly usersService: UsersService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate({ sub }: JwtClaims): Promise<AuthUser | null> {
    if (!sub) return null;
    const u = await this.usersService.findById(sub).catch(() => null);
    return u ? { id: u.id, username: u.username, emailVerified: u.emailVerified } : null;
  }
}
