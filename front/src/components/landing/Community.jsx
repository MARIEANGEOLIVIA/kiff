import { Heart } from 'lucide-react'
import RevealText from './RevealText'
import { CROWD, SCENES } from '../../lib/people'

/** Rangées de photos qui défilent en sens opposé : montre les gens derrière l'app. */
const ROW_A = [
  { src: SCENES.friends, person: CROWD[0], caption: 'Fou rire à Accra' },
  { src: CROWD[1].photo, person: CROWD[1], caption: 'Nouveau job à Accra !' },
  { src: SCENES.concert, person: CROWD[5], caption: 'Concert à Addis-Abeba' },
  { src: CROWD[8].photo, person: CROWD[8], caption: 'Portrait du jour 📷' },
  { src: SCENES.crew, person: CROWD[4], caption: 'Sortie entre amis' },
  { src: CROWD[2].photo, person: CROWD[2], caption: 'Nouvelle coupe ✨' },
]
const ROW_B = [
  { src: CROWD[7].photo, person: CROWD[7], caption: 'Jour de match à Abidjan ⚽' },
  { src: SCENES.savanna, person: CROWD[3], caption: 'Coucher de soleil sur la savane' },
  { src: CROWD[11].photo, person: CROWD[11], caption: 'Balade à Kigali' },
  { src: SCENES.photographer, person: CROWD[6], caption: 'Shooting photo 📸' },
  { src: CROWD[9].photo, person: CROWD[9], caption: 'Fou rire à Kinshasa' },
  { src: SCENES.capeTown, person: CROWD[10], caption: 'Vue sur Le Cap' },
]

function Card({ src, person, caption }) {
  return (
    <figure className="group relative h-72 w-56 shrink-0 overflow-hidden rounded-[var(--radius-xl2)] shadow-xl shadow-black/10">
      <img src={src} alt={caption} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
      <figcaption className="absolute inset-x-3 bottom-3 flex items-center gap-2 text-white">
        <img src={person.photo} alt="" className="h-8 w-8 rounded-full border-2 border-white object-cover" />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-semibold">{person.first}</span>
          <span className="block truncate text-xs opacity-85">{caption}</span>
        </span>
        <Heart size={16} className="fill-white transition group-hover:scale-125" />
      </figcaption>
    </figure>
  )
}

function Row({ items, reverse = false, duration = 50 }) {
  // Contenu doublé pour une boucle sans couture (translateX -50 %).
  return (
    <div className="flex overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
      <div
        className="flex w-max gap-5 pr-5 will-change-transform hover:[animation-play-state:paused]"
        style={{ animation: `marquee ${duration}s linear infinite`, animationDirection: reverse ? 'reverse' : 'normal' }}
      >
        {[...items, ...items].map((item, i) => (
          <Card key={`${item.caption}-${i}`} {...item} />
        ))}
      </div>
    </div>
  )
}

export default function Community() {
  return (
    <section id="communaute" data-tone="bg" className="overflow-hidden py-28">
      <div className="mx-auto mb-14 max-w-6xl px-5 text-center">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-primary">La communauté</p>
        <RevealText text="Ici, on partage la vie comme elle vient, entre gens qu’on aime." className="font-display text-4xl font-bold text-fg sm:text-5xl" />
      </div>
      <div className="space-y-5">
        <Row items={ROW_A} duration={55} />
        <Row items={ROW_B} duration={60} reverse />
      </div>
    </section>
  )
}
