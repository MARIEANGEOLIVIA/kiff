import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { and, eq, gt, isNull, ne, or } from 'drizzle-orm';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { env, frontOrigins } from '../config/env.js';
import type { Database } from '../db/database.js';
import { isUniqueViolation } from '../db/database.js';
import { emailTokens, refreshTokens, type UserRow, users } from '../db/schema.js';
import { MailService } from '../mail/mail.service.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { SocialIdentity } from './social-verifier.service.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const DAY = 24 * 60 * 60 * 1000;
const EMAIL_TOKEN_TTL = DAY;
/** A password reset link is short-lived: one hour. */
const RESET_TOKEN_TTL = 60 * 60 * 1000;
/** A refresh token spent this recently is a benign race (two tabs), not a theft. */
const REUSE_GRACE_MS = 20_000;

export interface SessionResult {
  accessToken: string;
  expiresIn: number;
  user: ReturnType<typeof toSessionUser>;
  isNewUser: boolean;
  refreshToken: string;
  persistent: boolean;
}

export function toSessionUser(u: UserRow) {
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    username: u.username,
    email: u.email,
    avatarUrl: u.photo,
    city: u.city,
    country: u.country,
    emailVerified: u.emailVerified,
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectDrizzle() private readonly db: Database,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
  ) {}

  /* ---------- Sign-up and email verification ---------- */

  async register(input: RegisterInput) {
    const passwordHash = await this.hasher.hash(input.password);
    let user: UserRow;
    try {
      [user] = (await this.db
        .insert(users)
        .values({
          email: input.email,
          username: input.username,
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          birthDate: input.birthDate,
        })
        .returning()) as [UserRow];
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Cet email ou ce nom d’utilisateur est déjà utilisé.');
      throw error;
    }
    await this.sendVerification(user);
    return { email: user.email, verificationRequired: true };
  }

  async sendVerification(user: Pick<UserRow, 'id' | 'email' | 'firstName'>) {
    const token = randomBytes(32).toString('base64url');
    await this.db.insert(emailTokens).values({ userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + EMAIL_TOKEN_TTL) });
    const link = `${env().API_URL}/auth/verify-email?token=${token}`;
    await this.mail
      .send({
        to: user.email,
        subject: 'Confirmez votre adresse email · Kiff',
        text: `Bonjour ${user.firstName},\n\nConfirmez votre adresse email pour activer votre compte Kiff :\n${link}\n\nCe lien est valable 24 heures.`,
        html: `<p>Bonjour ${escapeHtml(user.firstName)},</p><p>Confirmez votre adresse email pour activer votre compte Kiff :</p><p><a href="${link}">Confirmer mon adresse</a></p><p>Ce lien est valable 24 heures.</p>`,
      })
      .catch((e: Error) => this.logger.error(`Verification email to user ${user.id} failed: ${e.message}`));
  }

  /** Answers the same whether the address exists or not. */
  async resendVerification(email: string) {
    const [u] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (u && !u.emailVerified) await this.sendVerification(u);
  }

  /** true when the link was valid. A token works once. */
  async verifyEmail(token: string): Promise<boolean> {
    const [row] = await this.db
      .update(emailTokens)
      .set({ usedAt: new Date() })
      .where(
        and(eq(emailTokens.tokenHash, sha256(token)), eq(emailTokens.purpose, 'verify'), isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, new Date())),
      )
      .returning({ userId: emailTokens.userId });
    if (!row) return false;
    await this.db.update(users).set({ emailVerified: true }).where(eq(users.id, row.userId));
    return true;
  }

  /* ---------- Forgotten password ---------- */

  /** Emails a reset link valid one hour. Answers the same whether the address exists or not. */
  async forgotPassword(email: string) {
    const [u] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!u) return;
    const token = randomBytes(32).toString('base64url');
    await this.db.insert(emailTokens).values({ userId: u.id, tokenHash: sha256(token), purpose: 'reset', expiresAt: new Date(Date.now() + RESET_TOKEN_TTL) });
    const link = `${frontOrigins()[0]}/reset-password?token=${token}`;
    await this.mail
      .send({
        to: u.email,
        subject: 'Réinitialisez votre mot de passe · Kiff',
        text: `Bonjour ${u.firstName},\n\nVous avez demandé à changer le mot de passe de votre compte Kiff. Choisissez-en un nouveau ici :\n${link}\n\nCe lien est valable 1 heure et ne sert qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez cet email : votre mot de passe ne change pas.`,
        html: `<p>Bonjour ${escapeHtml(u.firstName)},</p><p>Vous avez demandé à changer le mot de passe de votre compte Kiff.</p><p><a href="${link}">Choisir un nouveau mot de passe</a></p><p>Ce lien est valable 1 heure et ne sert qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez cet email : votre mot de passe ne change pas.</p>`,
      })
      .catch((e: Error) => this.logger.error(`Password reset email to user ${u.id} failed: ${e.message}`));
  }

  /**
   * Sets a new password from a reset link. The link works once; the other reset links of the account
   * die with it, every session is signed out, and the address counts as verified (the member read the email).
   */
  async resetPassword(token: string, password: string) {
    const [row] = await this.db
      .update(emailTokens)
      .set({ usedAt: new Date() })
      .where(
        and(eq(emailTokens.tokenHash, sha256(token)), eq(emailTokens.purpose, 'reset'), isNull(emailTokens.usedAt), gt(emailTokens.expiresAt, new Date())),
      )
      .returning({ userId: emailTokens.userId });
    if (!row) throw new BadRequestException('Ce lien n’est plus valable. Demandez-en un nouveau.');
    await this.db.update(users).set({ passwordHash: await this.hasher.hash(password), emailVerified: true }).where(eq(users.id, row.userId));
    await this.db
      .update(emailTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(emailTokens.userId, row.userId), eq(emailTokens.purpose, 'reset'), isNull(emailTokens.usedAt)));
    await this.logoutEverywhere(row.userId);
  }

  /* ---------- Sign-in ---------- */

  async login(input: LoginInput): Promise<SessionResult> {
    const [found] = await this.db
      .select()
      .from(users)
      .where(or(eq(users.email, input.identifier), eq(users.username, input.identifier.replace(/^@/, ''))))
      .limit(1);
    // Checks a dummy hash when there is no account, so timing does not reveal which identifiers exist.
    const valid = await this.hasher.verify(input.password, found?.passwordHash);
    if (!valid || !found) throw new UnauthorizedException('Identifiant ou mot de passe incorrect.');
    if (!found.emailVerified) throw new ForbiddenException('Confirmez d’abord votre adresse email (lien reçu par email).');
    if (this.hasher.needsRehash(found.passwordHash!)) {
      await this.db.update(users).set({ passwordHash: await this.hasher.hash(input.password) }).where(eq(users.id, found.id));
    }
    return this.startSession(found, input.rememberMe, false);
  }

  /** Google: finds the account by Google id, then by verified email (links it), or creates it. */
  async socialLogin(identity: SocialIdentity): Promise<SessionResult> {
    const [bySubject] = await this.db.select().from(users).where(eq(users.googleId, identity.subject)).limit(1);
    if (bySubject) return this.startSession(bySubject, true, false);

    if (!identity.email) throw new UnauthorizedException('Votre compte n’a pas partagé d’adresse email. Réessayez en l’autorisant.');
    if (!identity.emailVerified) throw new UnauthorizedException('Adresse email non vérifiée par le fournisseur.');

    const [byEmail] = await this.db.select().from(users).where(eq(users.email, identity.email)).limit(1);
    if (byEmail) {
      const [linked] = (await this.db
        .update(users)
        .set({ googleId: identity.subject, emailVerified: true })
        .where(eq(users.id, byEmail.id))
        .returning()) as [UserRow];
      return this.startSession(linked, true, false);
    }

    const firstName = (identity.firstName || identity.email.split('@')[0] || 'Membre').slice(0, 40);
    const lastName = (identity.lastName || '').slice(0, 40);
    const base = slugHandle(`${firstName}.${lastName}`) || slugHandle(identity.email.split('@')[0] ?? '') || 'membre';
    for (let attempt = 0; attempt < 6; attempt++) {
      const username = attempt === 0 ? base : `${base.slice(0, 24)}${Math.floor(Math.random() * 100000)}`;
      try {
        const [created] = (await this.db
          .insert(users)
          .values({
            email: identity.email,
            username,
            firstName,
            lastName,
            emailVerified: true,
            photo: null, // the provider's picture is a third-party URL: the member uploads their own.
            googleId: identity.subject,
          })
          .returning()) as [UserRow];
        return this.startSession(created, true, true);
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw new ConflictException('Impossible de créer le compte. Réessayez.');
  }

  /* ---------- Tokens ---------- */

  private async startSession(user: UserRow, persistent: boolean, isNewUser: boolean, familyId: string = randomUUID()): Promise<SessionResult> {
    const { accessToken, expiresIn } = await this.tokens.issue(user.id);
    const refreshToken = randomBytes(32).toString('base64url');
    const days = persistent ? env().REFRESH_TOKEN_DAYS : 1;
    await this.db.insert(refreshTokens).values({
      userId: user.id,
      tokenHash: sha256(refreshToken),
      familyId,
      persistent,
      expiresAt: new Date(Date.now() + days * DAY),
    });
    return { accessToken, expiresIn, user: toSessionUser(user), isNewUser, refreshToken, persistent };
  }

  /** Spends a refresh token and returns a new session. A token reused after its grace period revokes its family. */
  async refresh(refreshToken: string | undefined): Promise<SessionResult> {
    if (!refreshToken) throw new UnauthorizedException('Session expirée. Reconnectez-vous.');
    const [row] = await this.db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, sha256(refreshToken))).limit(1);
    if (!row) throw new UnauthorizedException('Session expirée. Reconnectez-vous.');
    if (row.revokedAt) {
      if (Date.now() - row.revokedAt.getTime() > REUSE_GRACE_MS) {
        this.logger.warn(`Refresh token reused for user ${row.userId}: revoking the session family.`);
        await this.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.familyId, row.familyId), isNull(refreshTokens.revokedAt)));
      }
      throw new UnauthorizedException('Session expirée. Reconnectez-vous.');
    }
    if (row.expiresAt.getTime() < Date.now()) throw new UnauthorizedException('Session expirée. Reconnectez-vous.');

    // Spend it atomically: of two concurrent requests, only one wins.
    const [spent] = await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.id, row.id), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    if (!spent) throw new UnauthorizedException('Session expirée. Reconnectez-vous.');

    const [user] = await this.db.select().from(users).where(eq(users.id, row.userId)).limit(1);
    if (!user) throw new UnauthorizedException('Session expirée. Reconnectez-vous.');
    return this.startSession(user, row.persistent, false, row.familyId);
  }

  async logout(refreshToken: string | undefined) {
    if (!refreshToken) return;
    const [row] = await this.db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, sha256(refreshToken))).limit(1);
    if (row) await this.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.familyId, row.familyId), isNull(refreshTokens.revokedAt)));
  }

  /**
   * Changes the password of a signed-in member. The other sessions are signed out; the one
   * that made the change (its refresh token family) stays open.
   */
  async changePassword(userId: string, input: { currentPassword?: string; newPassword: string }, refreshToken: string | undefined) {
    const [u] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!u) throw new UnauthorizedException('Session expirée. Reconnectez-vous.');
    if (u.passwordHash && !(await this.hasher.verify(input.currentPassword ?? '', u.passwordHash))) {
      throw new BadRequestException('Mot de passe actuel incorrect.');
    }
    await this.db.update(users).set({ passwordHash: await this.hasher.hash(input.newPassword), updatedAt: new Date() }).where(eq(users.id, userId));
    const [current] = refreshToken
      ? await this.db.select({ familyId: refreshTokens.familyId }).from(refreshTokens).where(eq(refreshTokens.tokenHash, sha256(refreshToken))).limit(1)
      : [];
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          isNull(refreshTokens.revokedAt),
          current ? ne(refreshTokens.familyId, current.familyId) : undefined,
        ),
      );
  }

  async logoutEverywhere(userId: string) {
    await this.db.update(refreshTokens).set({ revokedAt: new Date() }).where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}

/** "Zawadi.Mwangi" -> "zawadi.mwangi": lower-case, accents removed, only [a-z0-9._], 3 to 30 characters. */
export function slugHandle(value: string) {
  const s = value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '')
    .replace(/^[._]+|[._]+$/g, '')
    .slice(0, 30);
  return s.length >= 3 ? s : '';
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
