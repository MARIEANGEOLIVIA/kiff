import { Inject, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { JwksClient, JwtVerifier } from '@nestjs/authentication';
import { env } from '../config/env.js';

export const JWKS_FETCH = Symbol('JWKS_FETCH');
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

export interface SocialIdentity {
  provider: 'google';
  subject: string;
  email: string | null;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  picture?: string;
}

/**
 * Verifies the ID token Google gives the browser: signature against Google's public keys (JWKS),
 * issuer, audience (our client id) and expiry. No secret is needed for this.
 */
@Injectable()
export class SocialVerifier {
  private readonly logger = new Logger(SocialVerifier.name);
  private google?: JwtVerifier;

  constructor(@Inject(JWKS_FETCH) private readonly fetchImpl: typeof fetch) {}

  async verifyGoogle(credential: string): Promise<SocialIdentity> {
    const clientId = env().GOOGLE_CLIENT_ID;
    if (!clientId) throw new ServiceUnavailableException('La connexion avec Google n’est pas configurée sur le serveur.');
    this.google ??= new JwtVerifier({
      jwks: new JwksClient(GOOGLE_JWKS_URL, { fetch: this.fetchImpl, timeout: '10s' }),
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      audience: clientId,
      algorithms: ['RS256'],
      // Tolerates a computer clock a little ahead or behind Google's.
      clockTolerance: '2m',
    });
    const claims = await this.google.verify(credential).catch((error: unknown) => {
      // The reason (bad audience, expired, unreachable keys...) is logged, never the token itself.
      this.logger.warn(`Google ID token refused: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
      throw new UnauthorizedException('Connexion Google invalide ou expirée. Réessayez.');
    });
    return {
      provider: 'google',
      subject: String(claims.sub),
      email: typeof claims.email === 'string' ? claims.email.toLowerCase() : null,
      emailVerified: claims.email_verified === true || claims.email_verified === 'true',
      firstName: typeof claims.given_name === 'string' ? claims.given_name : undefined,
      lastName: typeof claims.family_name === 'string' ? claims.family_name : undefined,
      picture: typeof claims.picture === 'string' ? claims.picture : undefined,
    };
  }
}
