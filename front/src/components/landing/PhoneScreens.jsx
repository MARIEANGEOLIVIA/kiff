import {
  Bell, Bookmark, Heart, MessageCircle, Mic, MoreVertical, Music2, PhoneOff, Plus, Search, Send, Video,
} from 'lucide-react'
import Avatar, { AvatarStack } from '../ui/Avatar'
import { PEOPLE, SCENES } from '../../lib/people'

/* Écrans de démonstration du téléphone. Photos Unsplash, noms fictifs. */

function Photo({ src, className = '' }) {
  return <img src={src} alt="" loading="lazy" decoding="async" className={`absolute inset-0 h-full w-full object-cover ${className}`} />
}

export function FeedScreen() {
  const { aminata, kwame, amara, yohannes, grace, moussa } = PEOPLE
  return (
    <div className="flex h-full flex-col gap-3 overflow-hidden bg-phone-screen p-3 pt-7 text-fg [&>*]:shrink-0">
      <div className="flex items-center justify-between">
        <span className="font-display text-base font-bold">Kiff</span>
        <div className="flex gap-2 text-muted">
          <Search size={16} />
          <Bell size={16} />
        </div>
      </div>
      <div className="no-scrollbar flex gap-2.5 overflow-hidden">
        <div className="flex flex-col items-center gap-1">
          <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-dashed border-primary text-primary">
            <Plus size={14} />
          </span>
          <span className="text-[8px] text-muted">Vous</span>
        </div>
        {[kwame, amara, yohannes, grace].map((p) => (
          <div key={p.handle} className="flex flex-col items-center gap-1">
            <Avatar person={p} size="h-11 w-11" ring />
            <span className="text-[8px] text-muted">{p.first}</span>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-line bg-card p-2.5 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <Avatar person={aminata} />
          <div className="flex-1 leading-tight">
            <p className="text-[10px] font-semibold">{aminata.name}</p>
            <p className="text-[8px] text-muted">À l'instant</p>
          </div>
          <MoreVertical size={12} className="text-muted" />
        </div>
        <div className="relative h-36 overflow-hidden rounded-xl">
          <Photo src={SCENES.friends} />
        </div>
        <div className="mt-2 flex items-center gap-3 text-fg">
          <Heart size={14} className="fill-primary text-primary" />
          <MessageCircle size={14} />
          <Send size={14} />
          <Bookmark size={14} className="ml-auto" />
        </div>
        <div className="mt-1.5 flex items-center gap-1.5">
          <AvatarStack people={[kwame, amara, moussa]} size="h-4 w-4" className="!-space-x-1.5" />
          <span className="text-[8px] text-muted">Aimé par {kwame.first} et 1 248 autres</span>
        </div>
      </div>
      <div className="rounded-2xl border border-line bg-card p-2.5 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <Avatar person={amara} />
          <div className="flex-1 leading-tight">
            <p className="text-[10px] font-semibold">{amara.name}</p>
            <p className="text-[8px] text-muted">Il y a 20 min</p>
          </div>
          <MoreVertical size={12} className="text-muted" />
        </div>
        <p className="mb-2 text-[9px]">Shooting du jour à Lagos 📸</p>
        <div className="relative h-28 overflow-hidden rounded-xl">
          <Photo src={SCENES.photographer} />
        </div>
      </div>
    </div>
  )
}

export function StoryScreen() {
  const { grace } = PEOPLE
  return (
    <div className="relative h-full overflow-hidden bg-luna-400">
      <Photo src={grace.tall} />
      <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/55" />
      <div className="absolute inset-x-3 top-3 flex gap-1">
        {[0, 1, 2].map((i) => (
          <span key={i} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/35">
            {i === 0 && <span className="block h-full origin-left bg-white" style={{ animation: 'story-progress 5s linear infinite' }} />}
          </span>
        ))}
      </div>
      <div className="absolute inset-x-3 top-6 flex items-center gap-2 text-white">
        <Avatar person={grace} size="h-7 w-7" />
        <span className="text-[10px] font-semibold">{grace.first}</span>
        <span className="text-[8px] opacity-75">2 h</span>
      </div>
      <p className="absolute inset-x-5 bottom-16 rounded-xl bg-white/90 px-3 py-2 text-center font-display text-sm font-bold leading-tight text-luna-400">
        Kigali by night ✨
      </p>
      <div className="absolute inset-x-3 bottom-4 flex items-center gap-2">
        <span className="flex-1 rounded-full border border-white/60 px-3 py-1.5 text-[9px] text-white/90">Répondre…</span>
        <Heart size={16} className="text-white" />
        <Send size={16} className="text-white" />
      </div>
    </div>
  )
}

export function LoopScreen() {
  const { yohannes } = PEOPLE
  return (
    <div className="relative h-full overflow-hidden bg-luna-400">
      <Photo src={SCENES.concert} className="scale-110 animate-[float-y_6s_ease-in-out_infinite]" />
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/70" />
      <div className="absolute right-2.5 bottom-20 flex flex-col items-center gap-3.5 text-white">
        <Avatar person={yohannes} size="h-8 w-8" className="mb-1 rounded-full ring-2 ring-white" />
        {[
          [Heart, '12,8 M'],
          [MessageCircle, '234,6 k'],
          [Send, '18 k'],
          [Bookmark, '96 k'],
        ].map(([Icon, n]) => (
          <div key={n} className="flex flex-col items-center gap-0.5">
            <Icon size={18} />
            <span className="text-[8px] font-semibold">{n}</span>
          </div>
        ))}
      </div>
      <div className="absolute left-3 right-14 bottom-12 text-white">
        <p className="text-[10px] font-semibold">@{yohannes.handle}</p>
        <p className="text-[9px] opacity-85">Quelle soirée 🔥 #concert #loop</p>
        <p className="mt-1 flex items-center gap-1 text-[8px] opacity-75">
          <Music2 size={10} /> Son original
        </p>
      </div>
      <div className="absolute inset-x-3 bottom-3 rounded-full bg-white/15 px-3 py-1.5 text-[9px] text-white/80 backdrop-blur">
        Commenter…
      </div>
    </div>
  )
}

export function CallScreen() {
  const { aminata, didier } = PEOPLE
  return (
    <div className="relative h-full overflow-hidden bg-luna-400">
      <Photo src={aminata.tall} />
      <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/60" />
      <div className="absolute right-3 top-3 h-24 w-16 overflow-hidden rounded-xl border-2 border-white/80 shadow-lg">
        <Photo src={didier.tall} />
      </div>
      <div className="absolute left-3 top-4 text-white">
        <p className="text-xs font-semibold">{aminata.first}</p>
        <p className="text-[9px] opacity-80">04:12</p>
      </div>
      <div className="no-scrollbar absolute inset-x-0 bottom-20 flex justify-center gap-2 text-[8px] text-white">
        {['Naturel', 'Vintage', 'Doux', 'Néon'].map((f, i) => (
          <span key={f} className={`rounded-full px-2 py-1 ${i === 1 ? 'bg-white text-luna-400' : 'bg-white/20 backdrop-blur'}`}>
            {f}
          </span>
        ))}
      </div>
      <div className="absolute inset-x-0 bottom-5 flex justify-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white backdrop-blur"><Mic size={16} /></span>
        <span className="grid h-10 w-10 place-items-center rounded-full bg-red-500 text-white"><PhoneOff size={16} /></span>
        <span className="grid h-10 w-10 place-items-center rounded-full bg-white/20 text-white backdrop-blur"><Video size={16} /></span>
      </div>
    </div>
  )
}

export function PhoneFrame({ children, className = '' }) {
  return (
    <div className={`relative aspect-[9/19] w-[250px] rounded-[2.6rem] bg-phone-frame p-2.5 shadow-[0_40px_80px_-30px_var(--glow)] ${className}`}>
      <div className="absolute left-1/2 top-3.5 z-10 h-4 w-20 -translate-x-1/2 rounded-full bg-phone-frame" />
      <div className="relative h-full overflow-hidden rounded-[2.1rem]">{children}</div>
    </div>
  )
}
