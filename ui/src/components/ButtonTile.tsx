import { useState, useCallback } from 'react'
import {
  Terminal, Music, Volume2, VolumeX, Volume1, Camera, Lock,
  Zap, Keyboard, Play, Pause, SkipForward, SkipBack, Mic,
  type LucideIcon,
} from 'lucide-react'

const ICON_MAP: Record<string, LucideIcon> = {
  terminal: Terminal,
  music: Music,
  volume2: Volume2,
  volumex: VolumeX,
  volume1: Volume1,
  camera: Camera,
  lock: Lock,
  zap: Zap,
  keyboard: Keyboard,
  play: Play,
  pause: Pause,
  skipforward: SkipForward,
  skipback: SkipBack,
  mic: Mic,
}

function guessIcon(label: string, key: string): LucideIcon {
  const s = (label + key).toLowerCase()
  if (s.includes('terminal') || s.includes('cmd')) return Terminal
  if (s.includes('next') || s.includes('next_track')) return SkipForward
  if (s.includes('prev') || s.includes('prev_track')) return SkipBack
  if (s.includes('play') || s.includes('pause') || s.includes('media')) return Play
  if (s.includes('volumeup') || s.includes('volume up') || s.includes('volume_up')) return Volume2
  if (s.includes('volumedown') || s.includes('volume down') || s.includes('volume_down')) return Volume1
  if (s.includes('mute') || s.includes('volumemute')) return VolumeX
  if (s.includes('screenshot') || s.includes('screen') || s.includes('printscreen')) return Camera
  if (s.includes('lock')) return Lock
  if (s.includes('mic')) return Mic
  return Zap
}

interface Props {
  id: string
  label: string
  keyCombo: string
  description?: string
  icon?: string
  onTrigger: (id: string) => void
}

export function ButtonTile({ id, label, keyCombo, description, icon, onTrigger }: Props) {
  const [pressed, setPressed] = useState(false)
  const [triggered, setTriggered] = useState(false)

  const isEmpty = !keyCombo
  const IconComponent = icon
    ? (ICON_MAP[icon.toLowerCase()] ?? Zap)
    : isEmpty
      ? Zap
      : guessIcon(label, keyCombo)

  const handlePress = useCallback(() => {
    if (isEmpty) return
    setPressed(true)
    setTriggered(true)
    onTrigger(id)
    setTimeout(() => setPressed(false), 120)
    setTimeout(() => setTriggered(false), 600)
  }, [id, isEmpty, onTrigger])

  return (
    <button
      onClick={handlePress}
      disabled={isEmpty}
      title={description}
      aria-label={label}
      className={[
        'group relative flex flex-col items-center justify-center gap-2',
        'w-full aspect-square rounded-2xl border-2 select-none outline-none',
        'transition-all duration-150',
        isEmpty
          ? 'border-dashed border-border opacity-40 cursor-not-allowed'
          : pressed
            ? 'border-primary bg-primary/10 scale-[0.93]'
            : triggered
              ? 'border-primary/70 bg-primary/5'
              : 'border-border bg-card hover:border-primary/50 hover:bg-primary/5 active:scale-[0.93] cursor-pointer',
      ].join(' ')}
    >
      {/* Press glow overlay */}
      {!isEmpty && (
        <div
          className={[
            'absolute inset-0 rounded-2xl bg-primary/10 pointer-events-none transition-opacity duration-150',
            pressed ? 'opacity-100' : 'opacity-0',
          ].join(' ')}
        />
      )}

      {/* Icon */}
      <div
        className={[
          'w-11 h-11 flex items-center justify-center rounded-xl transition-all duration-150',
          isEmpty
            ? 'bg-muted/30'
            : pressed
              ? 'bg-primary/30 scale-110'
              : 'bg-primary/10 group-hover:bg-primary/20',
        ].join(' ')}
      >
        <IconComponent
          size={24}
          className={[
            'transition-colors duration-150',
            isEmpty
              ? 'text-muted-foreground/40'
              : triggered
                ? 'text-primary'
                : 'text-primary/80 group-hover:text-primary',
          ].join(' ')}
        />
      </div>

      {/* Label */}
      <span
        className={[
          'text-sm font-semibold text-center leading-tight px-2 line-clamp-2',
          isEmpty ? 'text-muted-foreground/40' : 'text-foreground',
        ].join(' ')}
      >
        {label || 'Unnamed'}
      </span>

      {/* Key combo */}
      <span className="text-[10px] text-muted-foreground font-mono truncate max-w-full px-2">
        {isEmpty ? 'No key' : keyCombo}
      </span>

      {/* Triggered ping ring */}
      {triggered && (
        <div className="absolute inset-0 rounded-2xl border-2 border-primary opacity-0 animate-ping pointer-events-none" />
      )}
    </button>
  )
}
