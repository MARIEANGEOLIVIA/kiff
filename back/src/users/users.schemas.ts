import { z } from 'zod';
import { HANDLE_RE, mediaUrl } from '../common/schemas.js';

const visibility = z.enum(['public', 'friends', 'me']);
const text = (max: number) => z.string().trim().max(max, `${max} caractères maximum.`);

export const MIN_AGE = 13;

export function ageFrom(isoDate: string, now = new Date()) {
  const d = new Date(isoDate);
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age;
}

export const birthDate = z.iso
  .date('Date de naissance invalide.')
  .refine((v) => ageFrom(v) <= 120, 'Date de naissance invalide.')
  .refine((v) => ageFrom(v) >= MIN_AGE, `Vous devez avoir au moins ${MIN_AGE} ans.`);

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1, 'Entrez votre prénom.').max(40),
    lastName: z.string().trim().min(1, 'Entrez votre nom.').max(40),
    handle: z.string().trim().toLowerCase().regex(HANDLE_RE, '3 à 30 caractères : lettres minuscules, chiffres, points ou tirets bas.'),
    photo: mediaUrl.nullable(),
    cover: mediaUrl.nullable(),
    bio: text(160),
    city: text(60),
    country: text(60),
    hometown: text(60),
    birthDate: z.union([birthDate, z.literal('')]),
    gender: text(40),
    pronouns: text(30),
    relationship: text(40),
    jobTitle: text(60),
    work: text(60),
    school: text(80),
    website: z.union([z.literal(''), z.url({ protocol: /^https?$/, error: 'Adresse web invalide.' }).max(120)]),
    languages: z.array(text(40)).max(20),
    interests: z.array(text(40)).max(30),
    wishes: z.array(text(40)).max(30),
    allowReposts: z.boolean(),
    visibility: z.object({ birthDate: visibility, gender: visibility, relationship: visibility, hometown: visibility }).partial(),
  })
  .partial();

export type UpdateProfile = z.infer<typeof updateProfileSchema>;

export const searchQuery = z.object({ q: z.string().trim().min(1).max(60), limit: z.coerce.number().int().min(1).max(50).default(20) });
