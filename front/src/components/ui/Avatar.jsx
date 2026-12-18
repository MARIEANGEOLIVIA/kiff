/** Avatar photo avec anneau de story et pastille « en ligne » optionnels. */
export default function Avatar({ person, size = 'h-8 w-8', ring = false, online = false, className = '' }) {
  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      <img
        src={person.photo}
        alt={person.name}
        loading="lazy"
        decoding="async"
        className={`block rounded-full object-cover ${size} ${ring ? 'ring-2 ring-primary ring-offset-2 ring-offset-phone-screen' : ''}`}
      />
      {online && <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-400" />}
    </span>
  )
}

/** Pile d'avatars qui se chevauchent. */
export function AvatarStack({ people, size = 'h-8 w-8', className = '' }) {
  return (
    <span className={`flex -space-x-2 ${className}`}>
      {people.map((p) => (
        <img
          key={p.handle}
          src={p.photo}
          alt={p.name}
          loading="lazy"
          decoding="async"
          className={`rounded-full border-2 border-bg object-cover ${size}`}
        />
      ))}
    </span>
  )
}
