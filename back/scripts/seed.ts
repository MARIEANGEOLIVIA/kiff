/*
 * Demo data, the same as the front's former demo mode: 12 members, the demo account, posts, stories,
 * loops, events and friendships. Images are the ones shipped with the front (/images/...).
 *
 *   npm run db:seed            adds the data if the demo account does not exist yet
 *   npm run db:seed -- --reset deletes the demo members (and everything they made), then re-creates them
 *
 * Demo account: demo@kiff.app (or zawadi.m) / KiffDemo2026. Never run this against production:
 * the script refuses any database that is not local unless --allow-remote is passed.
 */
import './load-env.js';
import { PasswordHasher } from '@nestjs/authentication';
import { eq, like } from 'drizzle-orm';
import { openDatabase } from '../src/db/database.js';
import { comments, eventRsvps, events, friendRequests, loopLikes, loops, postReactions, posts, stories, users } from '../src/db/schema.js';

const DEMO_DOMAIN = '@demo.kiff.app';
const DEMO_EMAIL = 'demo@kiff.app';
const DEMO_PASSWORD = 'KiffDemo2026';
const base = '/images/people';
const SCENES = {
  friends: `${base}/s1.webp`,
  crew: `${base}/s2.webp`,
  savanna: `${base}/s3.webp`,
  photographer: `${base}/s4.webp`,
  concert: `${base}/s5.webp`,
  capeTown: `${base}/s6.webp`,
  sahara: `${base}/s7.webp`,
  city: `${base}/s8.webp`,
};
const PEOPLE = {
  aminata: ['Aminata', 'Diallo', 'aminata.d', 'Sénégal', 'Dakar', 'p1'],
  kwame: ['Kwame', 'Mensah', 'kwame.m', 'Ghana', 'Accra', 'p2'],
  amara: ['Amara', 'Okafor', 'amara.ok', 'Nigeria', 'Lagos', 'p3'],
  moussa: ['Moussa', 'Traoré', 'moussa.t', 'Mali', 'Bamako', 'p4'],
  serge: ['Serge', 'Ndongo', 'serge.n', 'Cameroun', 'Douala', 'p5'],
  yohannes: ['Yohannes', 'Bekele', 'yohannes.studio', 'Éthiopie', 'Addis-Abeba', 'p6'],
  thandiwe: ['Thandiwe', 'Dlamini', 'thandi.d', 'Afrique du Sud', 'Johannesburg', 'p7'],
  didier: ['Didier', 'Kouassi', 'didier.k', "Côte d'Ivoire", 'Abidjan', 'p8'],
  awa: ['Awa', 'Koné', 'awa.k', 'Burkina Faso', 'Ouagadougou', 'p9'],
  jeanpierre: ['Jean-Pierre', 'Mbala', 'jp.mbala', 'RD Congo', 'Kinshasa', 'p10'],
  zawadi: ['Zawadi', 'Mwangi', 'zawadi.m', 'Kenya', 'Nairobi', 'p11'],
  grace: ['Grace', 'Uwase', 'grace.u', 'Rwanda', 'Kigali', 'p12'],
} as const;
type Key = keyof typeof PEOPLE;

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is missing (.env.local or .env).');
if (process.env.NODE_ENV === 'production') throw new Error('Refusing to seed demo data in production.');
// Demo data is for local databases only: a hosted database (Neon...) may be the production one.
const isLocal = url.startsWith('pglite:') || /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(url);
if (!isLocal && !process.argv.includes('--allow-remote')) {
  throw new Error('Refusing to seed a remote database: use a local one (DATABASE_URL=pglite:./.data/pglite), or pass --allow-remote.');
}

const db = await openDatabase(url, true);
const reset = process.argv.includes('--reset');

const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAIL));
if (existing && !reset) {
  console.log('Demo data already present (use --reset to re-create it).');
  process.exit(0);
}
if (reset) {
  await db.delete(users).where(eq(users.email, DEMO_EMAIL));
  await db.delete(users).where(like(users.email, `%${DEMO_DOMAIN}`));
}

const passwordHash = await new PasswordHasher().hash(DEMO_PASSWORD);
const id = {} as Record<Key, string>;
for (const [key, [firstName, lastName, username, country, city, photo]] of Object.entries(PEOPLE) as [Key, (typeof PEOPLE)[Key]][]) {
  const isDemo = key === 'zawadi';
  const [row] = await db
    .insert(users)
    .values({
      email: isDemo ? DEMO_EMAIL : `${key}${DEMO_DOMAIN}`,
      username,
      firstName,
      lastName,
      country,
      city,
      photo: `${base}/${photo}.webp`,
      cover: isDemo ? SCENES.savanna : null,
      emailVerified: true,
      passwordHash: isDemo ? passwordHash : null,
      birthDate: isDemo ? '1998-04-12' : null,
    })
    .returning({ id: users.id });
  id[key] = row!.id;
}

const min = 60 * 1000;
const day = 24 * 60 * min;
const ago = (ms: number) => new Date(Date.now() - ms);

// Friends of the demo account, requests received.
for (const k of ['aminata', 'kwame', 'amara', 'yohannes', 'grace', 'moussa'] as Key[]) {
  await db.insert(friendRequests).values({ fromId: id[k], toId: id.zawadi, status: 'accepted', respondedAt: ago(30 * day) });
}
await db.insert(friendRequests).values([
  { fromId: id.serge, toId: id.zawadi, createdAt: ago(3 * 60 * min) },
  { fromId: id.thandiwe, toId: id.zawadi, createdAt: ago(26 * 60 * min) },
]);

const post = async (author: Key, text: string, photos: string[], createdAgo: number, reacts: [Key, string][], coms: [Key, string, number][]) => {
  const [p] = await db.insert(posts).values({ authorId: id[author], text, photos, createdAt: ago(createdAgo) }).returning({ id: posts.id });
  for (const [who, type] of reacts) await db.insert(postReactions).values({ postId: p!.id, userId: id[who], type: type as never });
  for (const [who, t, a] of coms) await db.insert(comments).values({ postId: p!.id, authorId: id[who], text: t, createdAt: ago(a) });
};
await post('yohannes', 'Road trip entre amis, du Cap au Sahara 🌍', [SCENES.friends, SCENES.capeTown, SCENES.savanna], 12 * min,
  [['aminata', 'love'], ['kwame', 'fire'], ['grace', 'wow'], ['moussa', 'love']],
  [['aminata', 'Les photos sont magnifiques 😍', 9 * min], ['serge', 'Vous repartez quand ? Je viens la prochaine fois !', 5 * min]]);
await post('amara', 'Shooting du jour à Lagos 📸 Qui vient au prochain ?', [SCENES.photographer], 65 * min,
  [['kwame', 'love'], ['grace', 'clap']], [['kwame', 'Moi ! Préviens-moi 🙌', 40 * min]]);
await post('kwame', 'Le concert d’hier soir était incroyable 🔥 #musique', [SCENES.concert], 20 * 60 * min,
  [['amara', 'fire'], ['aminata', 'love'], ['didier', 'haha']],
  [['awa', 'Quelle ambiance !!', 19 * 60 * min], ['didier', 'On remet ça vendredi ?', 18 * 60 * min]]);

const storyList: [Key, string, number][] = [
  ['aminata', SCENES.city, 2], ['kwame', SCENES.concert, 3], ['grace', SCENES.savanna, 4], ['moussa', SCENES.sahara, 6], ['amara', SCENES.crew, 8], ['yohannes', SCENES.capeTown, 10],
];
for (const [k, photo, h] of storyList) await db.insert(stories).values({ authorId: id[k], photo, createdAt: ago(h * 60 * min) });

const loopList: [Key, string, string, string, number, number][] = [
  ['kwame', SCENES.concert, 'Quelle soirée 🔥 #concert #loop', 'Son original · Kwame', 2, 98000],
  ['grace', SCENES.savanna, 'Coucher de soleil sur la savane 🌅', 'Ambiance · Kigali', 5, 41000],
  ['amara', SCENES.photographer, 'Les coulisses du shooting 📸 #lagos', 'Afrobeat mix', 9, 22000],
  ['moussa', SCENES.sahara, 'Le désert au lever du jour 🐪', 'Son original · Moussa', 26, 76000],
];
for (const [k, src, caption, sound, h, views] of loopList) {
  const [l] = await db.insert(loops).values({ authorId: id[k], kind: 'image', src, caption, sound, views, createdAt: ago(h * 60 * min) }).returning({ id: loops.id });
  for (const fan of ['aminata', 'kwame', 'amara', 'grace'] as Key[]) if (fan !== k) await db.insert(loopLikes).values({ loopId: l!.id, userId: id[fan] });
}

const eventList: [Key, string, number, string, string, string][] = [
  ['kwame', 'Concert du vendredi', 3 * day + 20 * 60 * min, 'Accra, Ghana', 'Live afrobeat avec les artistes de la ville. Entrée libre avant 21 h.', SCENES.concert],
  ['amara', 'Balade photo à Lagos', 6 * day + 9 * 60 * min, 'Lagos, Nigeria', 'On se retrouve pour une balade photo dans le centre. Tous niveaux, venez avec votre téléphone !', SCENES.photographer],
  ['moussa', 'Nuit sous les étoiles', 15 * day + 18 * 60 * min, 'Désert de l’Adrar, Mauritanie', 'Week-end en bivouac : thé, musique et ciel étoilé.', SCENES.sahara],
  ['grace', 'Pique-nique entre amis', -4 * day, 'Kigali, Rwanda', 'Merci à tous d’être venus 💛', SCENES.crew],
];
for (const [k, title, inMs, place, description, cover] of eventList) {
  const [e] = await db.insert(events).values({ authorId: id[k], title, startsAt: new Date(Date.now() + inMs), place, description, cover }).returning({ id: events.id });
  await db.insert(eventRsvps).values({ eventId: e!.id, userId: id[k], status: 'going' });
  for (const fan of ['aminata', 'serge', 'didier'] as Key[]) if (fan !== k) await db.insert(eventRsvps).values({ eventId: e!.id, userId: id[fan], status: 'interested' });
}
await db.insert(eventRsvps).values({ eventId: (await db.select({ id: events.id }).from(events).where(eq(events.title, 'Pique-nique entre amis')))[0]!.id, userId: id.zawadi, status: 'going' });

console.log(`Demo data created. Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
process.exit(0);
