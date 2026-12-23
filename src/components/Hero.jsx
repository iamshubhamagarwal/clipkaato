import { useRef } from 'react'

const FEATURES = [
  ['Many clips at once', 'Mark up to 20 parts and export them together.'],
  ['Exact or quick', 'Cut on the exact frame, or in seconds.'],
  ['MP4 or MP3', 'Keep the video, or save just the sound.'],
  ['Private', 'Your video never leaves your device.'],
]

const ACCEPT = 'video/*,.mkv,.avi,.mov,.m4v,.webm,.ts,.mts,.flv,.wmv,.3gp'

export default function Hero({ onFile, opening }) {
  const input = useRef(null)
  return (
    <section className="pt-2 pb-2 text-center">
      <h2 className="mx-auto max-w-xl text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
        Cut clips from{' '}
        <span className="bg-gradient-to-r from-red-500 via-pink-500 to-purple-500 bg-clip-text text-transparent">your own video</span>
      </h2>
      <p className="mx-auto mt-3 max-w-md text-zinc-500 dark:text-zinc-400">Free, no sign-up, nothing to install.</p>

      <button type="button" onClick={() => input.current.click()} disabled={opening}
        className="mt-6 grid w-full place-items-center gap-3 rounded-2xl border-2 border-dashed border-zinc-300 bg-white/60 px-4 py-12 transition hover:border-rose-500 hover:bg-rose-500/5 focus-visible:border-rose-500 dark:border-zinc-700 dark:bg-zinc-900/40">
        <span className="rounded-xl bg-gradient-to-r from-rose-600 to-pink-600 px-6 py-3 font-semibold text-white shadow-lg shadow-rose-600/25">
          {opening ? 'Opening…' : 'Choose a video'}
        </span>
        <span className="text-sm text-zinc-500 dark:text-zinc-400">
          <span className="pointer-coarse:hidden">or drop it anywhere on this page · </span>MP4, MOV, WebM, MKV, AVI
        </span>
      </button>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" aria-label="Choose a video"
        onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f) }} />

      <ul className="mt-6 grid grid-cols-2 gap-3 text-left sm:grid-cols-4">
        {FEATURES.map(([title, text]) => (
          <li key={title} className="rounded-2xl border border-zinc-200 bg-white/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{text}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
