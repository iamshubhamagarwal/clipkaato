import Cutter from './components/Cutter'
import ThemeToggle from './components/ThemeToggle'

export default function App() {
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      {/* Soft brand glow behind the header (decorative) */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-80 max-w-3xl rounded-full bg-gradient-to-r from-red-500/20 via-pink-500/20 to-purple-500/20 blur-3xl dark:from-red-600/15 dark:via-pink-600/15 dark:to-purple-600/15" />
      <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4">
        <header className="flex items-center justify-between py-5">
          <a href="/" className="flex items-center gap-2.5" aria-label="ClipKaato home">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-red-600 via-pink-600 to-purple-600 text-white shadow-lg shadow-pink-600/25">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l15 8-15 8z" /></svg>
            </span>
            <h1 className="text-xl font-extrabold tracking-tight">ClipKaato</h1>
          </a>
          <ThemeToggle />
        </header>
        <main className="flex-1"><Cutter /></main>
        <footer className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
          Your video is processed on your device and is never uploaded. Only cut videos you own or have permission to use.
        </footer>
      </div>
    </div>
  )
}
