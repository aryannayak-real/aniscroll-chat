import type { CSSProperties } from 'react'
import { avatarHue, initials } from '../lib/utils'

interface AvatarProps {
  id: string
  name: string
  size?: number
}

export function Avatar({ id, name, size = 38 }: AvatarProps) {
  const hue = avatarHue(id)
  const style = {
    '--avatar-hue': hue,
    width: size,
    height: size,
    fontSize: Math.max(11, Math.round(size * 0.34)),
  } as CSSProperties

  return (
    <span className="avatar" style={style} aria-hidden="true">
      {initials(name)}
    </span>
  )
}
