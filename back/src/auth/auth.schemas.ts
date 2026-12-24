import { z } from 'zod';
import { HANDLE_RE } from '../common/schemas.js';
import { birthDate } from '../users/users.schemas.js';

/** Same rules as the front's sign-up form. */
export const passwordSchema = z
  .string()
  .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
  .max(128, '128 caractères maximum.')
  .refine((v) => /[A-Z]/.test(v), 'Le mot de passe doit contenir une majuscule.')
  .refine((v) => /\d/.test(v), 'Le mot de passe doit contenir un chiffre.')
  .refine((v) => /[^A-Za-z0-9]/.test(v), 'Le mot de passe doit contenir un caractère spécial.');

const name = z.string().trim().min(1).max(50);

export const registerSchema = z.object({
  firstName: name,
  lastName: name,
  username: z.string().trim().toLowerCase().regex(HANDLE_RE, 'Nom d’utilisateur invalide.'),
  email: z.string().trim().toLowerCase().pipe(z.email('Adresse email invalide.').max(254)),
  password: passwordSchema,
  birthDate,
  acceptTerms: z.literal(true, { error: 'Vous devez accepter les conditions.' }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  identifier: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(128),
  rememberMe: z.boolean().default(true),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const googleSchema = z.object({ credential: z.string().min(10).max(8192) });

export const resendSchema = z.object({ email: z.string().trim().toLowerCase().pipe(z.email().max(254)) });

export const forgotSchema = resendSchema;

/** Signed in: the current password is required when the account has one (not for a Google-only account). */
export const changePasswordSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: passwordSchema,
});

export const resetSchema = z.object({
  token: z.string().min(10).max(200),
  password: passwordSchema,
});
