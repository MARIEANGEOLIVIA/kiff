import { Body, Controller, ForbiddenException, Get, HttpCode, Post, Query, Req, Res } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { z } from 'zod';
import { env, frontOrigins } from '../config/env.js';
import { changePasswordSchema, forgotSchema, googleSchema, loginSchema, type LoginInput, registerSchema, type RegisterInput, resendSchema, resetSchema } from './auth.schemas.js';
import { AuthService, type SessionResult } from './auth.service.js';
import { SocialVerifier } from './social-verifier.service.js';

export const REFRESH_COOKIE = 'kiff_rt';
const authLimit = () => ({ default: { limit: env().AUTH_THROTTLE_LIMIT, ttl: 60_000 } });

function cookieOptions(): CookieOptions {
  const e = env();
  return {
    httpOnly: true,
    secure: e.COOKIE_SECURE || e.COOKIE_SAMESITE === 'none',
    sameSite: e.COOKIE_SAMESITE,
    domain: e.COOKIE_DOMAIN,
    // The cookie is only sent to the auth routes, never to the rest of the API.
    path: `${new URL(e.API_URL).pathname.replace(/\/$/, '')}/auth`,
  };
}

/** Cookie-authenticated routes refuse requests sent from another site (CSRF). */
function assertTrustedOrigin(req: Request) {
  const origin = req.headers.origin;
  if (origin && !frontOrigins().includes(origin)) throw new ForbiddenException('Origine non autorisée.');
}

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly social: SocialVerifier,
  ) {}

  private respond(res: Response, session: SessionResult) {
    const { refreshToken, persistent, ...body } = session;
    res.cookie(REFRESH_COOKIE, refreshToken, {
      ...cookieOptions(),
      // "Remember me" off: a browser-session cookie.
      maxAge: persistent ? env().REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000 : undefined,
    });
    return body;
  }

  @Post('register')
  @Throttle(authLimit())
  register(@Body({ schema: registerSchema }) body: RegisterInput) {
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(authLimit())
  async login(@Body({ schema: loginSchema }) body: LoginInput, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(body));
  }

  @Post('google')
  @HttpCode(200)
  @Throttle(authLimit())
  async google(@Body({ schema: googleSchema }) body: { credential: string }, @Res({ passthrough: true }) res: Response) {
    const identity = await this.social.verifyGoogle(body.credential);
    return this.respond(res, await this.auth.socialLogin(identity));
  }


  /** New access token from the httpOnly refresh cookie (rotated on every call). */
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertTrustedOrigin(req);
    try {
      return this.respond(res, await this.auth.refresh(req.cookies?.[REFRESH_COOKIE]));
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE, cookieOptions());
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    assertTrustedOrigin(req);
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
  }

  /** Link from the verification email: confirms the address, then sends the browser to the sign-in page. */
  @Get('verify-email')
  async verifyEmail(@Query('token') token: string | undefined, @Res() res: Response) {
    const ok = typeof token === 'string' && token.length < 200 && (await this.auth.verifyEmail(token));
    res.redirect(302, `${frontOrigins()[0]}/login?verified=${ok ? '1' : '0'}`);
  }

  @Post('resend-verification')
  @HttpCode(204)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async resend(@Body({ schema: resendSchema }) body: z.infer<typeof resendSchema>) {
    await this.auth.resendVerification(body.email);
  }

  /** « Mot de passe oublié » : emails a reset link if the address has an account. Always 204. */
  @Post('forgot-password')
  @HttpCode(204)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async forgotPassword(@Body({ schema: forgotSchema }) body: z.infer<typeof forgotSchema>) {
    await this.auth.forgotPassword(body.email);
  }

  /** New password from the emailed link; signs out every session. */
  @Post('reset-password')
  @HttpCode(204)
  @Throttle(authLimit())
  async resetPassword(@Body({ schema: resetSchema }) body: z.infer<typeof resetSchema>) {
    await this.auth.resetPassword(body.token, body.password);
  }
}

/** Authenticated: ends every session of the user on every device. */
@Controller('auth')
export class SessionsController {
  constructor(private readonly auth: AuthService) {}

  @Post('change-password')
  @HttpCode(204)
  @Throttle(authLimit())
  async changePassword(
    @CurrentUser('id') userId: string,
    @Body({ schema: changePasswordSchema }) body: z.infer<typeof changePasswordSchema>,
    @Req() req: Request,
  ) {
    await this.auth.changePassword(userId, body, req.cookies?.[REFRESH_COOKIE]);
  }

  @Post('logout-all')
  @HttpCode(204)
  async logoutAll(@CurrentUser('id') userId: string, @Res({ passthrough: true }) res: Response) {
    await this.auth.logoutEverywhere(userId);
    res.clearCookie(REFRESH_COOKIE, cookieOptions());
  }
}
