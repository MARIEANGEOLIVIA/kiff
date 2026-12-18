import { motion } from 'motion/react'
import { Heart, Play } from 'lucide-react'
import RevealText from './RevealText'
import Avatar from '../ui/Avatar'
import { PEOPLE, SCENES } from '../../lib/people'

/*
 * Photos animées (Ken Burns) en attendant les vraies vidéos de démo (5 à 10 s).
 * À remplacer par <video muted autoPlay loop playsInline poster=…> (MP4 + WebM)
 * déclenchées par IntersectionObserver.
 */
const CLIPS = [
  { title: 'Publier en 3 secondes', photo: SCENES.photographer, author: PEOPLE.thandiwe, likes: '48 k' },
  { title: 'Une story, un sourire', photo: SCENES.city, author: PEOPLE.amara, likes: '112 k' },
  { title: 'Les loops du soir', photo: SCENES.savanna, author: PEOPLE.didier, likes: '1,2 M' },
]

function Clip({ title, photo, author, likes, index }) {
  return (
    <motion.figure
      initial={{ opacity: 0, y: 60, rotate: index === 1 ? 0 : index === 0 ? -4 : 4 }}
      whileInView={{ opacity: 1, y: index === 1 ? -24 : 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ delay: index * 0.12, duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -12, rotate: 0 }}
      className="relative aspect-[9/16] overflow-hidden rounded-[1.75rem] shadow-2xl shadow-black/20"
    >
      {/* Effet « Ken Burns » : zoom et glissement lents, comme une vidéo. */}
      <motion.img
        src={photo}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover"
        animate={{ scale: [1.05, 1.22, 1.05], x: ['0%', index % 2 ? '-4%' : '4%', '0%'] }}
        transition={{ duration: 14 + index * 3, repeat: Infinity, ease: 'easeInOut' }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/70" />
      <span className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/25 py-1 pl-1 pr-3 text-xs font-medium text-white backdrop-blur">
        <Avatar person={author} size="h-7 w-7" />@{author.handle}
      </span>
      <span className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full bg-white/25 text-white backdrop-blur">
        <Play size={14} className="fill-white" />
      </span>
      <figcaption className="absolute inset-x-4 bottom-4 flex items-end justify-between text-white">
        <span className="font-display text-lg font-semibold leading-tight">{title}</span>
        <span className="flex flex-col items-center text-xs">
          <Heart size={18} className="fill-white" />
          {likes}
        </span>
      </figcaption>
    </motion.figure>
  )
}

export default function ShortVideos() {
  return (
    <section data-tone="bg-2" className="px-5 py-28">
      <div className="mx-auto max-w-6xl text-center">
        <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-primary">En vidéo</p>
        <RevealText text="Voyez-le en mouvement." className="font-display text-4xl font-bold text-fg sm:text-5xl" />
        <div className="mx-auto mt-16 grid max-w-4xl grid-cols-1 gap-6 sm:grid-cols-3">
          {CLIPS.map((c, i) => (
            <Clip key={c.title} {...c} index={i} />
          ))}
        </div>
      </div>
    </section>
  )
}
