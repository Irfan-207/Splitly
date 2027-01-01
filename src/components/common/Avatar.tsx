import type { Person } from '../../types'

export function Avatar({ person, size = 40 }: { person: Person; size?: number }) {
  return (
    <div className="avatar" style={{ width: size, height: size, background: person.color }}>
      {person.avatarUrl ? <img src={person.avatarUrl} alt={person.name} /> : person.initials}
    </div>
  )
}
