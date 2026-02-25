import { useCallback } from 'react'
import { Loader2, WifiOff } from 'lucide-react'
import { useSocket } from './hooks/useSocket'
import { ButtonTile } from './components/ButtonTile'

const DEFAULT_COLS = 4
const DEFAULT_ROWS = 3

export default function App() {
  const { config, status, triggerKey } = useSocket('button_ui')

  const handleTrigger = useCallback((id: string) => {
    triggerKey(id)
  }, [triggerKey])

  const cols = config?.grid?.cols ?? DEFAULT_COLS
  const rows = config?.grid?.rows ?? DEFAULT_ROWS
  const gap = config?.grid?.gap ?? 8
  const totalCells = cols * rows

  // Build ordered button list from config (preserves insertion order)
  const buttonEntries = config ? Object.entries(config.buttons) : []

  return (
    <div className="dark min-h-screen flex flex-col bg-background text-foreground">
      {/* Main */}
      <main className="flex-1 p-3 overflow-auto flex flex-col">
        {status === 'connecting' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 text-muted-foreground">
            <Loader2 size={36} className="animate-spin text-primary/50" />
            <p className="text-sm">Connecting to hub…</p>
          </div>
        )}

        {status === 'disconnected' && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4">
            <div className="w-14 h-14 rounded-full bg-destructive/10 border border-destructive/30 flex items-center justify-center">
              <WifiOff size={24} className="text-destructive/70" />
            </div>
            <div className="text-center">
              <p className="text-sm font-medium">Hub Disconnected</p>
              <p className="text-xs text-muted-foreground mt-1">Reconnecting automatically…</p>
            </div>
          </div>
        )}

        {status === 'connected' && (
          <div
            className="grid"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: `${gap}px` }}
          >
            {Array.from({ length: totalCells }).map((_, cellIndex) => {
              const entry = buttonEntries[cellIndex]
              if (entry) {
                const [id, btn] = entry
                return (
                  <ButtonTile
                    key={id}
                    id={id}
                    label={btn.label}
                    keyCombo={btn.key}
                    description={btn.description}
                    icon={btn.icon}
                    onTrigger={handleTrigger}
                  />
                )
              }
              return (
                <div
                  key={`empty-${cellIndex}`}
                  className="aspect-square rounded-2xl border-2 border-dashed border-border opacity-40"
                />
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
