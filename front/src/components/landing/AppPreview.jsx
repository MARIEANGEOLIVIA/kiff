import { motion, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import {
  Bell, Bookmark, CalendarDays, Hash, Heart, Home, Image, MessageCircle, Paperclip, Plus, Search, Send, Users, Video,
} from 'lucide-react'
import Avatar from '../ui/Avatar'
import { PEOPLE, SCENES } from '../../lib/people'

function Pic({ src, className = '' }) {
  // Toujours en absolu : le parent (relative) fixe la taille, l'image ne peut pas le déformer.
  return <img src={src} alt="" loading="lazy" decoding="async" className={`absolute inset-0 h-full w-full object-cover ${className}`} />
}

/** Aperçu desktop 3 colonnes de l'application, pour juger le modèle de couleurs « en situation ». */
export default function AppPreview() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'center center'] })
  const rotateX = useTransform(scrollYProgress, [0, 1], [24, 0])
  const scale = useTransform(scrollYProgress, [0, 1], [0.86, 1])
  const y = useTransform(scrollYProgress, [0, 1], [80, 0])
  const { zawadi, yohannes, kwame, amara, aminata, awa, moussa, serge } = PEOPLE
  const stories = [
    { person: awa, photo: SCENES.capeTown },
    { person: moussa, photo: SCENES.sahara },
    { person: serge, photo: SCENES.crew },
  ]

  return (
    <section data-tone="bg-2" className="px-5 py-28">
      <div className="mx-auto max-w-6xl">
        <div className="text-center">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.2em] text-primary">Sur ordinateur</p>
          <h2 className="font-display text-4xl font-bold text-fg sm:text-5xl">Une interface claire et aérée.</h2>
        </div>

        <div ref={ref} className="mt-14 [perspective:1400px]">
          <motion.div
            style={{ rotateX, scale, y }}
            className="origin-top overflow-hidden rounded-[1.75rem] border border-line bg-bg shadow-2xl shadow-black/20"
            aria-hidden="true"
          >
            {/* En-tête */}
            <div className="flex items-center gap-4 border-b border-line px-5 py-3">
              <span className="font-display font-bold text-fg">Kiff</span>
              <div className="flex flex-1 items-center gap-2 rounded-xl bg-surface px-3 py-2 text-xs text-muted">
                <Search size={14} /> Rechercher
              </div>
              <Bell size={16} className="text-muted" />
              <Bookmark size={16} className="text-muted" />
              <Avatar person={zawadi} size="h-7 w-7" />
            </div>

            <div className="grid grid-cols-12 gap-4 p-4 text-fg">
              {/* Gauche */}
              <aside className="col-span-3 hidden space-y-3 md:block">
                <div className="overflow-hidden rounded-2xl border border-line bg-card text-center">
                  <div className="relative h-14">
                    <Pic src={SCENES.savanna} />
                  </div>
                  <div className="relative -mt-7 px-4 pb-4">
                    <Avatar person={zawadi} size="h-14 w-14" className="rounded-full ring-4 ring-card" />
                    <p className="mt-1 text-sm font-semibold">{zawadi.name}</p>
                    <p className="text-[11px] text-muted">@{zawadi.handle}</p>
                    <div className="mt-3 grid grid-cols-3 text-[11px]">
                      {[['2,3 k', 'Abonnés'], ['235', 'Abonnements'], ['80', 'Posts']].map(([n, l]) => (
                        <div key={l}>
                          <p className="font-bold">{n}</p>
                          <p className="text-muted">{l}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                <nav className="space-y-1 rounded-2xl border border-line bg-card p-2 text-xs">
                  {[[Home, 'Fil', true], [Users, 'Amis'], [CalendarDays, 'Événements'], [Video, 'Vidéos'], [Image, 'Photos']].map(([I, l, on]) => (
                    <div key={l} className={`flex items-center gap-2.5 rounded-xl px-3 py-2 ${on ? 'bg-primary text-on-primary' : 'text-muted'}`}>
                      <I size={14} /> {l}
                    </div>
                  ))}
                </nav>
              </aside>

              {/* Centre */}
              <main className="col-span-12 space-y-3 md:col-span-6">
                <div className="flex gap-2.5">
                  <div className="relative h-24 w-16 shrink-0 overflow-hidden rounded-xl">
                    <Pic src={zawadi.photo} />
                    <span className="absolute bottom-2 left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full border-2 border-white bg-primary text-on-primary">
                      <Plus size={12} />
                    </span>
                  </div>
                  {stories.map(({ person, photo }) => (
                    <div key={person.handle} className="relative h-24 w-16 shrink-0 overflow-hidden rounded-xl">
                      <Pic src={photo} />
                      <span className="absolute left-1.5 top-1.5 rounded-full ring-2 ring-primary">
                        <Avatar person={person} size="h-6 w-6" />
                      </span>
                      <span className="absolute inset-x-1 bottom-1 truncate text-[9px] font-semibold text-white drop-shadow">{person.first}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-2xl border border-line bg-card p-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar person={zawadi} />
                    <span className="flex-1 rounded-xl bg-surface px-3 py-2 text-xs text-muted">Quoi de neuf, {zawadi.first} ?</span>
                  </div>
                  <div className="mt-3 flex items-center gap-3 text-[11px] text-muted">
                    <span className="flex items-center gap-1"><Image size={13} /> Image</span>
                    <span className="flex items-center gap-1"><Paperclip size={13} /> Fichier</span>
                    <span className="flex items-center gap-1"><Hash size={13} /> Hashtag</span>
                    <span className="ml-auto rounded-lg bg-primary px-3 py-1.5 font-semibold text-on-primary">Publier</span>
                  </div>
                </div>
                <div className="rounded-2xl border border-line bg-card p-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar person={yohannes} />
                    <div className="leading-tight">
                      <p className="text-xs font-semibold">{yohannes.name}</p>
                      <p className="text-[10px] text-muted">Il y a 12 min</p>
                    </div>
                  </div>
                  <p className="mt-2 text-xs">Road trip entre amis, du Cap au Sahara 🌍</p>
                  <div className="mt-2 grid h-40 grid-cols-2 grid-rows-2 gap-1.5">
                    <div className="relative row-span-2 overflow-hidden rounded-xl">
                      <Pic src={SCENES.friends} />
                    </div>
                    <div className="relative overflow-hidden rounded-xl"><Pic src={SCENES.capeTown} /></div>
                    <div className="relative overflow-hidden rounded-xl"><Pic src={SCENES.savanna} /></div>
                  </div>
                  <div className="mt-2 flex gap-4 text-[11px] text-muted">
                    <span className="flex items-center gap-1"><Heart size={13} className="fill-primary text-primary" /> 1,2 k</span>
                    <span className="flex items-center gap-1"><MessageCircle size={13} /> 84</span>
                    <span className="flex items-center gap-1"><Send size={13} /> 12</span>
                  </div>
                </div>
              </main>

              {/* Droite */}
              <aside className="col-span-3 hidden space-y-3 md:block">
                <div className="rounded-2xl border border-line bg-card p-3">
                  <p className="text-sm font-semibold">Messages</p>
                  <div className="mt-2 flex gap-1 text-[10px]">
                    {['Principal', 'Général', 'Demandes'].map((t, i) => (
                      <span key={t} className={`rounded-lg px-2 py-1 ${i === 0 ? 'bg-primary text-on-primary' : 'bg-surface text-muted'}`}>{t}</span>
                    ))}
                  </div>
                  {[kwame, amara, aminata].map((p, i) => (
                    <div key={p.handle} className="mt-2.5 flex items-center gap-2">
                      <Avatar person={p} size="h-7 w-7" online={i < 2} />
                      <div className="leading-tight">
                        <p className="text-[11px] font-semibold">{p.first}</p>
                        <p className="text-[10px] text-muted">{i === 0 ? 'en train d’écrire…' : 'Ça marche !'}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="relative overflow-hidden rounded-2xl text-white">
                  <Pic src={SCENES.concert} />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
                  <div className="relative p-3 pt-14">
                    <p className="text-[10px] opacity-80">Événement</p>
                    <p className="text-sm font-semibold">Concert du vendredi</p>
                    <p className="text-[10px] opacity-80">Ven. 19 déc. · 48 participants</p>
                  </div>
                </div>
              </aside>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
