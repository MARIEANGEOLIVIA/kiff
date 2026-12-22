import type { UserRow } from '../db/schema.js';

/** Public summary of a member, the "person" shape the front displays everywhere. */
export interface Person {
  id: string;
  name: string;
  first: string;
  handle: string;
  photo: string | null;
  city: string;
  country: string;
}

export type PersonRow = Pick<UserRow, 'id' | 'firstName' | 'lastName' | 'username' | 'photo' | 'city' | 'country'>;

export function toPerson(u: PersonRow): Person {
  return {
    id: u.id,
    name: `${u.firstName} ${u.lastName}`.trim(),
    first: u.firstName,
    handle: u.username,
    photo: u.photo,
    city: u.city,
    country: u.country,
  };
}

import { inArray } from 'drizzle-orm';
import type { Database } from '../db/database.js';
import { users } from '../db/schema.js';

/** Columns to select for a Person. */
export const personColumns = {
  id: users.id,
  firstName: users.firstName,
  lastName: users.lastName,
  username: users.username,
  photo: users.photo,
  city: users.city,
  country: users.country,
};

/** People by id, for the « en réponse à » of comment replies (one query). */
export async function peopleById(db: Database, ids: (string | null | undefined)[]) {
  const list = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!list.length) return new Map<string, Person>();
  const rows = await db.select(personColumns).from(users).where(inArray(users.id, list));
  return new Map(rows.map((p) => [p.id, toPerson(p)]));
}
