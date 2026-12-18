/*
 * Photos de démonstration (Unsplash, licence libre), auto-hébergées dans public/images/people.
 * Personnes fictives : prénoms et pays inventés, ce ne sont PAS les vraies identités des modèles photo.
 * Portraits : 320×320. Scènes : 900×1100. Variantes « -tall » : 540×960.
 */
const base = '/images/people'

export const PEOPLE = {
  aminata: { name: 'Aminata Diallo', first: 'Aminata', handle: 'aminata.d', country: 'Sénégal', city: 'Dakar', photo: `${base}/p1.webp`, tall: `${base}/p1-tall.webp` },
  kwame: { name: 'Kwame Mensah', first: 'Kwame', handle: 'kwame.m', country: 'Ghana', city: 'Accra', photo: `${base}/p2.webp` },
  amara: { name: 'Amara Okafor', first: 'Amara', handle: 'amara.ok', country: 'Nigeria', city: 'Lagos', photo: `${base}/p3.webp` },
  moussa: { name: 'Moussa Traoré', first: 'Moussa', handle: 'moussa.t', country: 'Mali', city: 'Bamako', photo: `${base}/p4.webp` },
  serge: { name: 'Serge Ndongo', first: 'Serge', handle: 'serge.n', country: 'Cameroun', city: 'Douala', photo: `${base}/p5.webp` },
  yohannes: { name: 'Yohannes Bekele', first: 'Yohannes', handle: 'yohannes.studio', country: 'Éthiopie', city: 'Addis-Abeba', photo: `${base}/p6.webp` },
  thandiwe: { name: 'Thandiwe Dlamini', first: 'Thandiwe', handle: 'thandi.d', country: 'Afrique du Sud', city: 'Johannesburg', photo: `${base}/p7.webp` },
  didier: { name: 'Didier Kouassi', first: 'Didier', handle: 'didier.k', country: "Côte d'Ivoire", city: 'Abidjan', photo: `${base}/p8.webp`, tall: `${base}/p8-tall.webp` },
  awa: { name: 'Awa Koné', first: 'Awa', handle: 'awa.k', country: 'Burkina Faso', city: 'Ouagadougou', photo: `${base}/p9.webp` },
  jeanpierre: { name: 'Jean-Pierre Mbala', first: 'Jean-Pierre', handle: 'jp.mbala', country: 'RD Congo', city: 'Kinshasa', photo: `${base}/p10.webp` },
  zawadi: { name: 'Zawadi Mwangi', first: 'Zawadi', handle: 'zawadi.m', country: 'Kenya', city: 'Nairobi', photo: `${base}/p11.webp` },
  grace: { name: 'Grace Uwase', first: 'Grace', handle: 'grace.u', country: 'Rwanda', city: 'Kigali', photo: `${base}/p12.webp`, tall: `${base}/p12-tall.webp` },
}

export const SCENES = {
  friends: `${base}/s1.webp`, // amis qui rient dans la rue
  crew: `${base}/s2.webp`, // amis qui sautent
  savanna: `${base}/s3.webp`, // coucher de soleil sur la savane
  photographer: `${base}/s4.webp`, // photographe en ville
  concert: `${base}/s5.webp`, // concert
  capeTown: `${base}/s6.webp`, // vue aérienne du Cap
  sahara: `${base}/s7.webp`, // dunes du Sahara
  city: `${base}/s8.webp`, // portrait en ville
}

/** Ordre utilisé pour les rangées d'avatars. */
export const CROWD = ['aminata', 'kwame', 'amara', 'moussa', 'serge', 'yohannes', 'thandiwe', 'didier', 'awa', 'jeanpierre', 'zawadi', 'grace'].map((k) => PEOPLE[k])
