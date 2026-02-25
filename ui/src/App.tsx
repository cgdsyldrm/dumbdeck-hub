import { useCallback } from 'react'
import { Loader2, WifiOff, Wifi } from 'lucide-react'
import { useSocket } from './hooks/useSocket'
import { ButtonTile } from './components/ButtonTile'

export default function App() {
  const { config, status, triggerKey } = useSocket('button_ui')

  const handleTrigger = useCallback((id: string) => {
    triggerKey(id)
  }, [triggerKey])

  const buttons = config ? Object.entries(config.buttons) : []

  return (
    <div className="min-h-screen flex flex-col bg-surface">

      {/* Main */}
      <main className="flex-1 p-4 overflow-auto">
        {status === 'connecting' && (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-white/30">
            <Loader2 size={40} className="animate-spin text-accent/50" />
            <p className="text-sm">Connecting to hub…</p>
          </div>
        )}

        {status === 'disconnected' && (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="w-16 h-16 rounded-full bg-danger/10 border border-danger/30 flex items-center justify-center">
              <WifiOff size={28} className="text-danger/70" />
            </div>
            <div className="text-center">
              <p className="text-white/60 font-medium">Hub Disconnected</p>
              <p className="text-white/30 text-sm mt-1">Reconnecting automatically…</p>
            </div>
          </div>
        )}

        {status === 'connected' && buttons.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full gap-3 text-white/30">
            <Wifi size={40} className="text-accent/30" />
            <p className="text-sm">No buttons configured yet.</p>
          </div>
        )}

        {status === 'connected' && buttons.length > 0 && (
          <div className="grid gap-3 grid-cols-3 sm:grid-cols-4">
            {buttons.map(([id, btn]) => (
              <ButtonTile
                key={id}
                id={id}
                label={btn.label}
                keyCombo={btn.key}
                description={btn.description}
                icon={btn.icon}
                onTrigger={handleTrigger}
              />
            ))}
          </div>
        )}
      </main>

    </div>
  )
}
